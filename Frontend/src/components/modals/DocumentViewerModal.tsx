import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Download, ExternalLink, Loader2, FileText, AlertCircle, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { renderAsync } from 'docx-preview';
import JSZip from 'jszip';
import { getFileExtension, openFileInNewTab, resolveFileUrl } from '@/src/utils/fileViewer';

/**
 * Fix 2 bug bawaan docx-preview:
 * 1. Indentasi tabel Word OOXML disimpan pada <w:tblInd w:w="..."/>, sedangkan parseIndentation() hanya membaca w:left / w:start.
 * 2. Gambar bertipe <wp:anchor> dengan wrapSquare/wrapTight atau posOffset tanpa <wp:align> oleh docx-preview dipaksa float:left / text-align:left.
 */
const patchDocxLayout = async (arrayBuffer: ArrayBuffer): Promise<ArrayBuffer> => {
    try {
        const zip = await JSZip.loadAsync(arrayBuffer);
        const xmlPaths = Object.keys(zip.files).filter(
            (p) => p === 'word/document.xml' || p === 'word/styles.xml' || /^word\/(?:header|footer)\d*\.xml$/.test(p)
        );
        let modified = false;
        for (const path of xmlPaths) {
            const file = zip.file(path);
            if (!file) continue;
            let xml = await file.async('string');

            // 1. Patch <w:tblInd w:w="..."/> -> tambahkan w:left="..."
            let patched = xml.replace(/<w:tblInd\b([^>]*?)\/>/g, (full, attrs) => {
                if (/\bw:(?:left|start)\s*=/.test(attrs)) return full;
                const wMatch = attrs.match(/\bw:w\s*=\s*"(-?\d+)"/);
                if (!wMatch) return full;
                const val = Number(wMatch[1]);
                if (!val) return full;
                modified = true;
                return `<w:tblInd${attrs} w:left="${val}"/>`;
            });

            // 2. Patch <wp:anchor> yang posisinya di tengah (align=center atau posOffset signifikan) agar tidak dipaksa ke kiri oleh docx-preview
            patched = patched.replace(/<w:p\b[\s\S]*?<\/w:p>/g, (pXml) => {
                if (!pXml.includes('<wp:anchor')) return pXml;
                const isCenteredPara = /<w:jc\b[^>]*\bw:val\s*=\s*"center"/.test(pXml);
                return pXml.replace(/<wp:anchor\b[\s\S]*?<\/wp:anchor>/g, (anchorXml) => {
                    if (/<wp:wrapNone\b/.test(anchorXml)) return anchorXml;
                    const hasAlignCenter = /<wp:positionH\b[\s\S]*?<wp:align>\s*center\s*<\/wp:align>[\s\S]*?<\/wp:positionH>/.test(anchorXml);
                    const hasExplicitAlign = /<wp:positionH\b[\s\S]*?<wp:align>/.test(anchorXml);
                    const posHMatch = anchorXml.match(/<wp:positionH\b[\s\S]*?<wp:posOffset>(-?\d+)<\/wp:posOffset>[\s\S]*?<\/wp:positionH>/);
                    const posOffsetEmu = posHMatch ? Number(posHMatch[1]) : 0;

                    const shouldCenter = hasAlignCenter || (!hasExplicitAlign && (isCenteredPara || posOffsetEmu >= 250000));
                    if (!shouldCenter) return anchorXml;

                    let next = anchorXml;
                    // Pastikan wrapType adalah wrapTopAndBottom agar docx-preview merender display:block + text-align:center + width:100%
                    if (/<wp:wrap(?:Square|Tight|Through)\b[^>]*\/>/.test(next)) {
                        next = next.replace(/<wp:wrap(?:Square|Tight|Through)\b[^>]*\/>/, '<wp:wrapTopAndBottom/>');
                    } else if (/<wp:wrap(?:Square|Tight|Through)\b[\s\S]*?<\/wp:wrap(?:Square|Tight|Through)>/.test(next)) {
                        next = next.replace(/<wp:wrap(?:Square|Tight|Through)\b[\s\S]*?<\/wp:wrap(?:Square|Tight|Through)>/, '<wp:wrapTopAndBottom/>');
                    }
                    if (!hasExplicitAlign && /<wp:positionH\b/.test(next)) {
                        next = next.replace(/(<wp:positionH\b[^>]*>)/, '$1<wp:align>center</wp:align>');
                    }
                    if (next !== anchorXml) modified = true;
                    return next;
                });
            });

            if (patched !== xml) {
                zip.file(path, patched);
            }
        }
        return modified ? await zip.generateAsync({ type: 'arraybuffer' }) : arrayBuffer;
    } catch {
        return arrayBuffer;
    }
};

interface DocumentViewerModalProps {
    isOpen: boolean;
    onClose: () => void;
    fileUrl?: string | null; // For existing files (URL)
    fileName: string | null;
    fileObject?: File | null; // For newly uploaded files (File object)
    onSendFeedback?: (feedback: string) => void;
    readOnly?: boolean;
    disableDownload?: boolean;
    kegiatanId?: number | null;
    dokumenId?: number | null;
    onDocumentUpdated?: () => void;
    zIndex?: number;
}

const IN_APP_WORD_EXTS = new Set(['docx']);
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.5;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

const getFitZoom = () => {
    if (typeof window === 'undefined') return 1;
    if (window.innerWidth >= 768) return 1;
    return clampZoom((window.innerWidth - 24) / 820);
};

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
    isOpen,
    onClose,
    fileUrl,
    fileName,
    fileObject,
    disableDownload = false,
    zIndex = 9999,
}) => {
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    const docxContainerRef = useRef<HTMLDivElement>(null);
    const bodyScrollRef = useRef<HTMLDivElement>(null);
    const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [blobDownloadUrl, setBlobDownloadUrl] = useState<string | null>(null);
    const [zoom, setZoom] = useState<number>(1);
    const zoomRef = useRef(zoom);
    zoomRef.current = zoom;

    const ext = getFileExtension(fileName, fileUrl, fileObject);
    const isInAppWord = IN_APP_WORD_EXTS.has(ext);

    useEffect(() => {
        if (!isOpen) return;
        if (!fileUrl && !fileObject) {
            onCloseRef.current();
            return;
        }
        // Excel (.xlsx/.xls), PDF, gambar, dan format lainnya tetap buka di tab baru / Office Viewer
        if (!isInAppWord) {
            openFileInNewTab(fileUrl, fileName, fileObject);
            onCloseRef.current();
        }
    }, [isOpen, fileUrl, fileName, fileObject, isInAppWord]);

    useEffect(() => {
        if (!isOpen || !isInAppWord) return;
        let cancelled = false;
        let createdBlobUrl: string | null = null;

        // Auto-fit lebar halaman A4 sesuai lebar layar HP
        setZoom(getFitZoom());

        const loadDocument = async () => {
            setLoading(true);
            setError(null);
            setBlobDownloadUrl(null);
            if (docxContainerRef.current) {
                docxContainerRef.current.innerHTML = '';
            }

            try {
                let arrayBuffer: ArrayBuffer;
                if (fileObject) {
                    arrayBuffer = await fileObject.arrayBuffer();
                    createdBlobUrl = URL.createObjectURL(fileObject);
                } else {
                    const resolved = resolveFileUrl(fileUrl, null);
                    if (!resolved) throw new Error('URL dokumen tidak valid.');

                    const token = sessionStorage.getItem('token') || localStorage.getItem('token');
                    const isCrossOrSigned = resolved.startsWith('blob:') || resolved.startsWith('data:');
                    const res = await fetch(resolved, {
                        headers: !isCrossOrSigned && token ? { Authorization: `Bearer ${token}` } : undefined,
                    });
                    if (!res.ok) {
                        throw new Error(`Gagal memuat dokumen (HTTP ${res.status}).`);
                    }
                    const contentType = res.headers.get('content-type') || '';
                    if (contentType.includes('text/html')) {
                        throw new Error('Dokumen tidak ditemukan atau membutuhkan akses login.');
                    }
                    const blob = await res.blob();
                    createdBlobUrl = URL.createObjectURL(blob);
                    arrayBuffer = await blob.arrayBuffer();
                }

                if (cancelled) return;
                setBlobDownloadUrl(createdBlobUrl);

                const patchedBuffer = await patchDocxLayout(arrayBuffer);
                if (cancelled) return;

                requestAnimationFrame(async () => {
                    if (cancelled || !docxContainerRef.current) return;
                    try {
                        await renderAsync(patchedBuffer, docxContainerRef.current, undefined, {
                            className: 'docx',
                            inWrapper: true,
                            ignoreWidth: false,
                            ignoreHeight: false,
                            ignoreFonts: false,
                            breakPages: true,
                            renderHeaders: true,
                            renderFooters: true,
                            renderFootnotes: true,
                            renderEndnotes: true,
                        });
                    } catch (renderErr: any) {
                        if (!cancelled) {
                            setError(renderErr?.message || 'Gagal merender isi dokumen Word.');
                        }
                    } finally {
                        if (!cancelled) setLoading(false);
                    }
                });
            } catch (err: any) {
                if (!cancelled) {
                    setError(err?.message || 'Gagal membuka dokumen.');
                    setLoading(false);
                }
            }
        };

        loadDocument();

        return () => {
            cancelled = true;
            if (createdBlobUrl) {
                URL.revokeObjectURL(createdBlobUrl);
            }
        };
    }, [isOpen, isInAppWord, fileUrl, fileObject]);

    // Ctrl + Scroll (Desktop) & 2-Finger Pinch-to-Zoom (PWA / Mobile)
    useEffect(() => {
        const el = bodyScrollRef.current;
        if (!isOpen || !isInAppWord || !el) return;

        const handleWheel = (e: WheelEvent) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.1 : -0.1;
                setZoom((prev) => clampZoom(prev + delta));
            }
        };

        const getTouchDist = (t1: Touch, t2: Touch) =>
            Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

        const handleTouchStart = (e: TouchEvent) => {
            if (e.touches.length === 2) {
                pinchRef.current = {
                    startDist: getTouchDist(e.touches[0], e.touches[1]),
                    startZoom: zoomRef.current,
                };
            }
        };

        const handleTouchMove = (e: TouchEvent) => {
            if (e.touches.length === 2 && pinchRef.current) {
                e.preventDefault();
                const currentDist = getTouchDist(e.touches[0], e.touches[1]);
                if (pinchRef.current.startDist > 0) {
                    const ratio = currentDist / pinchRef.current.startDist;
                    setZoom(clampZoom(pinchRef.current.startZoom * ratio));
                }
            }
        };

        const handleTouchEnd = (e: TouchEvent) => {
            if (e.touches.length < 2) {
                pinchRef.current = null;
            }
        };

        el.addEventListener('wheel', handleWheel, { passive: false });
        el.addEventListener('touchstart', handleTouchStart, { passive: true });
        el.addEventListener('touchmove', handleTouchMove, { passive: false });
        el.addEventListener('touchend', handleTouchEnd, { passive: true });
        el.addEventListener('touchcancel', handleTouchEnd, { passive: true });

        return () => {
            el.removeEventListener('wheel', handleWheel);
            el.removeEventListener('touchstart', handleTouchStart);
            el.removeEventListener('touchmove', handleTouchMove);
            el.removeEventListener('touchend', handleTouchEnd);
            el.removeEventListener('touchcancel', handleTouchEnd);
        };
    }, [isOpen, isInAppWord]);

    if (!isOpen || !isInAppWord) return null;

    const handleDownload = () => {
        if (disableDownload || !blobDownloadUrl) return;
        const a = document.createElement('a');
        a.href = blobDownloadUrl;
        a.download = fileName || 'dokumen.docx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const resetZoomValue = getFitZoom();

    return createPortal(
        <div
            style={{ zIndex }}
            className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
            onClick={onClose}
        >
            <div
                className="bg-white w-full h-full sm:h-[92vh] sm:max-w-5xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0 pwa-safe-top">
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="p-1.5 rounded-lg shrink-0 bg-blue-100 text-blue-600">
                            <FileText size={16} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-xs sm:text-sm font-extrabold text-slate-800 truncate">
                                {fileName || 'Pratinjau Dokumen Word'}
                            </h3>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                Pratinjau Word • {Math.round(zoom * 100)}%
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                        {/* Zoom Controls */}
                        <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5">
                            <button
                                type="button"
                                onClick={() => setZoom((z) => clampZoom(z - 0.15))}
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                                title="Perkecil (Ctrl + Scroll / Cubit ke dalam)"
                            >
                                <ZoomOut size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setZoom(resetZoomValue)}
                                className="px-1.5 text-[10px] font-extrabold text-slate-700 hover:text-blue-600 cursor-pointer tabular-nums"
                                title="Reset Zoom"
                            >
                                {Math.round(zoom * 100)}%
                            </button>
                            <button
                                type="button"
                                onClick={() => setZoom((z) => clampZoom(z + 0.15))}
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                                title="Perbesar (Ctrl + Scroll / Cubit ke luar)"
                            >
                                <ZoomIn size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setZoom(1)}
                                className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                                title="Ukuran Asli 100%"
                            >
                                <RotateCcw size={13} />
                            </button>
                        </div>

                        {!disableDownload && blobDownloadUrl && (
                            <button
                                type="button"
                                onClick={handleDownload}
                                className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                                title="Unduh Dokumen"
                            >
                                <Download size={14} />
                                <span className="hidden sm:inline">Unduh</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => openFileInNewTab(fileUrl, fileName, fileObject)}
                            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Buka di Office Viewer (Tab Baru)"
                        >
                            <ExternalLink size={14} />
                            <span className="hidden sm:inline">Tab Baru</span>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Tutup"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div
                    ref={bodyScrollRef}
                    style={{ touchAction: 'pan-x pan-y' }}
                    className="flex-1 overflow-auto bg-[#e8eaed] p-2 sm:p-5 relative"
                >
                    <style>{`
                        .samp-docx-host .docx-wrapper {
                            background: transparent !important;
                            padding: 12px 4px 24px !important;
                            display: flex !important;
                            flex-direction: column !important;
                            align-items: center !important;
                            gap: 16px !important;
                        }
                        .samp-docx-host .docx-wrapper > section.docx {
                            background: #ffffff !important;
                            color: #0f172a !important;
                            box-shadow: 0 2px 14px rgba(15, 23, 42, 0.12), 0 0 0 1px rgba(15, 23, 42, 0.06) !important;
                            border-radius: 2px !important;
                            margin: 0 auto !important;
                        }
                        .samp-docx-host .docx img {
                            display: inline-block !important;
                            vertical-align: baseline !important;
                            max-width: 100%;
                            height: auto;
                        }
                        .samp-docx-host .docx svg {
                            display: inline-block !important;
                        }
                    `}</style>
                    {loading && (
                        <div className="flex flex-col items-center justify-center py-20 gap-2 text-slate-500">
                            <Loader2 size={28} className="animate-spin text-blue-600" />
                            <span className="text-xs font-bold">Memuat pratinjau Word...</span>
                        </div>
                    )}

                    {error && (
                        <div className="max-w-md mx-auto my-12 bg-white rounded-2xl border border-rose-200 p-5 text-center space-y-3 shadow-xs">
                            <AlertCircle size={28} className="text-rose-500 mx-auto" />
                            <div className="text-xs font-bold text-slate-700">{error}</div>
                            {!disableDownload && (
                                <button
                                    type="button"
                                    onClick={() => openFileInNewTab(fileUrl, fileName, fileObject)}
                                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                                >
                                    Coba Buka di Tab Baru
                                </button>
                            )}
                        </div>
                    )}

                    <div
                        ref={docxContainerRef}
                        style={{ zoom }}
                        className={`samp-docx-host mx-auto ${loading || error ? 'hidden' : 'block'}`}
                    />
                </div>
            </div>
        </div>,
        document.body
    );
};
