import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useEditor, EditorContent } from '@tiptap/react';
import { Node } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import { api } from '../../services/api';
import {
    X, Save, Loader2, FileText, History, Download,
    AlertCircle, CheckCircle2, Calendar, User, Clock, ArrowLeft,
    Bold, Italic, Underline as UnderlineIcon, Strikethrough,
    List, ListOrdered, AlignLeft, AlignCenter, AlignRight, AlignJustify,
    Undo2, Redo2, Table as TableIcon, Columns, Rows, Trash2, Merge, Split,
    Highlighter, Palette, ZoomIn, ZoomOut, SeparatorHorizontal, ImagePlus
} from 'lucide-react';

const PageBreak = Node.create({
    name: 'pageBreak',
    group: 'block',
    atom: true,
    parseHTML() {
        return [
            { tag: 'div[data-page-break]' },
            { tag: 'hr[data-page-break]' },
        ];
    },
    renderHTML() {
        return [
            'div',
            {
                'data-page-break': 'true',
                class: 'tiptap-page-break',
                style: 'page-break-after: always; break-after: page;',
            },
        ];
    },
});

interface NotulensiEditorModalProps {
    isOpen: boolean;
    onClose: () => void;
    kegiatanId: number;
    dokumenId: number;
    fileName?: string;
    onSaved?: (newPath: string, newVersi: number) => void;
}

interface VersionItem {
    id: number;
    versi: number;
    nama_file: string;
    path: string;
    ukuran: number;
    catatan_revisi: string;
    created_at: string;
    creator_name?: string;
}

export const NotulensiEditorModal: React.FC<NotulensiEditorModalProps> = ({
    isOpen,
    onClose,
    kegiatanId,
    dokumenId,
    fileName,
    onSaved
}) => {
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [htmlContent, setHtmlContent] = useState('');
    const [catatanRevisi, setCatatanRevisi] = useState('');
    const [versions, setVersions] = useState<VersionItem[]>([]);
    const [currentVersion, setCurrentVersion] = useState<number>(1);
    const [activeTab, setActiveTab] = useState<'editor' | 'history'>('editor');
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [, setSelectionTick] = useState(0);
    const [zoom, setZoom] = useState<number>(100);
    const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
    const [paperSize, setPaperSize] = useState<'a4' | 'f4' | 'custom'>('a4');
    const [customWidthCm, setCustomWidthCm] = useState<number>(21.0);
    const [customHeightCm, setCustomHeightCm] = useState<number>(29.7);
    const [marginsCm, setMarginsCm] = useState<{ top: number; right: number; bottom: number; left: number }>({
        top: 2.54,
        right: 2.54,
        bottom: 2.54,
        left: 2.54,
    });
    const [headerText, setHeaderText] = useState<string>('');
    const [footerText, setFooterText] = useState<string>('');
    const [showMarginInputs, setShowMarginInputs] = useState<boolean>(false);

    const baseWidthCm = paperSize === 'a4' ? 21.0 : paperSize === 'f4' ? 21.5 : (Number(customWidthCm) > 0 ? customWidthCm : 21.0);
    const baseHeightCm = paperSize === 'a4' ? 29.7 : paperSize === 'f4' ? 33.0 : (Number(customHeightCm) > 0 ? customHeightCm : 29.7);
    const sheetWidthCm = orientation === 'landscape' ? baseHeightCm : baseWidthCm;
    const sheetHeightCm = orientation === 'landscape' ? baseWidthCm : baseHeightCm;
    const sheetRef = useRef<HTMLDivElement>(null);
    const modalContainerRef = useRef<HTMLDivElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const [pageCount, setPageCount] = useState(1);

    useEffect(() => {
        if (!isOpen) return;
        const container = modalContainerRef.current;
        if (!container) return;
        const handleWheel = (e: WheelEvent) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                setZoom((prev) =>
                    e.deltaY < 0
                        ? Math.min(150, prev + 10)
                        : Math.max(50, prev - 10)
                );
            }
        };
        container.addEventListener('wheel', handleWheel, { passive: false });
        return () => container.removeEventListener('wheel', handleWheel);
    }, [isOpen]);

    useEffect(() => {
        const el = sheetRef.current;
        if (!el) return;
        const updatePages = () => {
            const pageHeightPx = (sheetHeightCm * 96) / 2.54;
            if (pageHeightPx > 0) {
                const count = Math.max(1, Math.ceil(el.scrollHeight / pageHeightPx));
                setPageCount(count);
            }
        };
        updatePages();
        const observer = new ResizeObserver(updatePages);
        observer.observe(el);
        return () => observer.disconnect();
    }, [sheetHeightCm, sheetWidthCm, htmlContent, loading, activeTab]);

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                heading: { levels: [1, 2, 3] },
            }),
            Underline,
            TextStyle,
            Color,
            Highlight.configure({ multicolor: true }),
            Image.configure({
                allowBase64: true,
                inline: false,
            }),
            PageBreak,
            TextAlign.configure({
                types: ['heading', 'paragraph'],
            }),
            Table.configure({
                resizable: true,
                HTMLAttributes: {
                    class: 'tiptap-table',
                },
            }),
            TableRow,
            TableHeader,
            TableCell,
        ],
        content: htmlContent || '<p></p>',
        onUpdate: ({ editor: ed }) => {
            setHtmlContent(ed.getHTML());
        },
        onSelectionUpdate: () => {
            setSelectionTick((t) => t + 1);
        },
        editorProps: {
            attributes: {
                class: 'tiptap-prose focus:outline-none min-h-[500px]',
            },
        },
    });

    useEffect(() => {
        if (isOpen && kegiatanId && dokumenId) {
            loadWordContent();
        } else {
            setHtmlContent('');
            setCatatanRevisi('');
            setError(null);
            setSuccessMessage(null);
            setActiveTab('editor');
            if (editor) {
                editor.commands.setContent('<p></p>');
            }
        }
    }, [isOpen, kegiatanId, dokumenId]);

    useEffect(() => {
        if (editor && htmlContent && !loading) {
            const currentEditorHtml = editor.getHTML();
            if (currentEditorHtml !== htmlContent && currentEditorHtml === '<p></p>') {
                editor.commands.setContent(htmlContent);
            }
        }
    }, [editor, htmlContent, loading]);

    const loadWordContent = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.kegiatanManajemen.getWordContent(kegiatanId, dokumenId);
            if (res.success && res.data) {
                const loadedHtml = res.data.html || '<p></p>';
                setHtmlContent(loadedHtml);
                if (editor) {
                    editor.commands.setContent(loadedHtml);
                }
                if (res.data.pageSettings) {
                    const ps = res.data.pageSettings;
                    if (ps.orientation === 'landscape' || ps.orientation === 'portrait') {
                        setOrientation(ps.orientation);
                    }
                    if (ps.paperSize === 'a4' || ps.paperSize === 'f4' || ps.paperSize === 'custom') {
                        setPaperSize(ps.paperSize);
                    }
                    if (ps.widthCm) setCustomWidthCm(ps.widthCm);
                    if (ps.heightCm) setCustomHeightCm(ps.heightCm);
                    if (ps.marginsCm) {
                        const normalizeMargin = (val: any) => {
                            const num = Number(val);
                            if (!Number.isFinite(num) || num <= 0) return 2.54;
                            return Math.max(1.2, num);
                        };
                        setMarginsCm({
                            top: normalizeMargin(ps.marginsCm.top),
                            right: normalizeMargin(ps.marginsCm.right),
                            bottom: normalizeMargin(ps.marginsCm.bottom),
                            left: normalizeMargin(ps.marginsCm.left),
                        });
                    }
                    setHeaderText(ps.headerText || '');
                    setFooterText(ps.footerText || '');
                }
                const vers = res.data.versions || [];
                setVersions(vers);
                if (vers.length > 0) {
                    setCurrentVersion(vers[0].versi);
                } else {
                    setCurrentVersion(1);
                }
            } else {
                setError(res.message || 'Gagal memuat konten dokumen Word.');
            }
        } catch (err: any) {
            console.error('Failed to load Word document content:', err);
            setError(err.message || 'Terjadi kesalahan saat memuat isi dokumen Word.');
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        const latestHtml = editor ? editor.getHTML() : htmlContent;
        if (!latestHtml.trim()) {
            setError('Konten dokumen tidak boleh kosong.');
            return;
        }

        setSaving(true);
        setError(null);
        try {
            const res = await api.kegiatanManajemen.saveWordContent(kegiatanId, dokumenId, {
                htmlContent: latestHtml,
                catatan_revisi: catatanRevisi.trim() || undefined,
                orientation,
                widthCm: baseWidthCm,
                heightCm: baseHeightCm,
                marginsCm,
            });

            if (res.success) {
                setSuccessMessage(res.message || 'Dokumen berhasil disimpan.');
                const newVersi = res.data?.versi || currentVersion + 1;
                setCurrentVersion(newVersi);
                setCatatanRevisi('');

                const histRes = await api.kegiatanManajemen.getWordHistory(kegiatanId, dokumenId);
                if (histRes.success && histRes.data) {
                    setVersions(histRes.data);
                }

                if (onSaved) {
                    onSaved(res.data.path, newVersi);
                }

                setTimeout(() => {
                    setSuccessMessage(null);
                }, 3500);
            } else {
                setError(res.message || 'Gagal menyimpan perubahan.');
            }
        } catch (err: any) {
            console.error('Failed to save Word document:', err);
            setError(err.message || 'Terjadi kesalahan saat menyimpan perubahan dokumen Word.');
        } finally {
            setSaving(false);
        }
    };

    const formatDate = (dateStr: string) => {
        if (!dateStr) return '-';
        const d = new Date(dateStr);
        return d.toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatBytes = (bytes: number) => {
        if (!bytes || bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    };

    if (!isOpen) return null;

    const isInTable = editor?.isActive('table') ?? false;

    const ToolbarBtn = ({
        active = false,
        disabled = false,
        onClick,
        title,
        children,
    }: {
        active?: boolean;
        disabled?: boolean;
        onClick: () => void;
        title: string;
        children: React.ReactNode;
    }) => (
        <button
            type="button"
            disabled={disabled}
            onClick={onClick}
            title={title}
            className={`p-1.5 rounded-lg transition-colors flex items-center justify-center ${
                active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
            } disabled:opacity-35 disabled:pointer-events-none`}
        >
            {children}
        </button>
    );

    return createPortal(
        <div
            ref={modalContainerRef}
            className="fixed inset-0 z-[100040] flex flex-col bg-slate-900/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
            {/* Top Navigation Bar */}
            <div className="h-16 px-6 bg-white border-b border-slate-200 flex items-center justify-between shrink-0 shadow-sm">
                <div className="flex items-center gap-3">
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-slate-100 rounded-xl text-slate-500 transition-colors"
                        title="Tutup Editor"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 border border-blue-100 shadow-sm">
                        <FileText size={20} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-sm font-bold text-slate-800 line-clamp-1 max-w-md">
                                {fileName || 'Edit Notulensi Rapat'}
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black tracking-wider bg-blue-100 text-blue-700 border border-blue-200 uppercase">
                                Versi {currentVersion}
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                            Editor TipTap (mendukung tabel &amp; merge cell) &amp; pencatatan audit log
                        </p>
                    </div>
                </div>

                {/* Tab Controls & Actions */}
                <div className="flex items-center gap-3">
                    <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600">
                        <button
                            onClick={() => setActiveTab('editor')}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                                activeTab === 'editor'
                                    ? 'bg-white text-blue-600 shadow-xs font-bold'
                                    : 'hover:text-slate-900'
                            }`}
                        >
                            <FileText size={14} />
                            Editor Dokumen
                        </button>
                        <button
                            onClick={() => setActiveTab('history')}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                                activeTab === 'history'
                                    ? 'bg-white text-blue-600 shadow-xs font-bold'
                                    : 'hover:text-slate-900'
                            }`}
                        >
                            <History size={14} />
                            Riwayat Versi ({versions.length})
                        </button>
                    </div>

                    <button
                        onClick={handleSave}
                        disabled={saving || loading}
                        className="flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50"
                    >
                        {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                        {saving ? 'Menyimpan...' : 'Simpan Revisi'}
                    </button>

                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                        title="Tutup"
                    >
                        <X size={20} />
                    </button>
                </div>
            </div>

            {/* Notification Banner */}
            {successMessage && (
                <div className="bg-emerald-500 text-white text-xs font-medium px-6 py-2.5 flex items-center justify-between shadow-sm animate-in slide-in-from-top duration-200">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 size={16} />
                        <span>{successMessage}</span>
                    </div>
                    <button onClick={() => setSuccessMessage(null)} className="hover:opacity-80">
                        <X size={14} />
                    </button>
                </div>
            )}

            {error && (
                <div className="bg-rose-500 text-white text-xs font-medium px-6 py-2.5 flex items-center justify-between shadow-sm animate-in slide-in-from-top duration-200">
                    <div className="flex items-center gap-2">
                        <AlertCircle size={16} />
                        <span>{error}</span>
                    </div>
                    <button onClick={() => setError(null)} className="hover:opacity-80">
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Main Content Area */}
            <div className="flex-1 overflow-hidden bg-slate-100 flex flex-col items-center justify-center p-4 md:p-6">
                {loading ? (
                    <div className="flex flex-col items-center gap-3 text-slate-500">
                        <Loader2 size={36} className="animate-spin text-blue-600" />
                        <span className="text-sm font-semibold">Memuat &amp; mengonversi dokumen Word...</span>
                    </div>
                ) : activeTab === 'editor' ? (
                    <div className="w-full max-w-6xl h-full flex flex-col gap-3">
                        {/* Revision Note & Margin Bar */}
                        <div className="bg-white px-4 py-2.5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center gap-3 shrink-0">
                            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
                                Catatan Revisi:
                            </span>
                            <input
                                type="text"
                                value={catatanRevisi}
                                onChange={(e) => setCatatanRevisi(e.target.value)}
                                placeholder="Tuliskan ringkasan perubahan (misal: 'Penambahan hasil koordinasi poin 3')..."
                                className="flex-1 min-w-[200px] text-xs text-slate-800 placeholder-slate-400 bg-transparent border-none focus:outline-none"
                            />
                            <button
                                type="button"
                                onClick={() => setShowMarginInputs((v) => !v)}
                                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors ${
                                    showMarginInputs
                                        ? 'bg-blue-50 border-blue-200 text-blue-700'
                                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                                title="Atur Margin Halaman (cm)"
                            >
                                Margin: {marginsCm.top}/{marginsCm.right}/{marginsCm.bottom}/{marginsCm.left} cm
                            </button>
                            {showMarginInputs && (
                                <div className="w-full flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                                    <span className="font-bold text-slate-700">Margin (cm):</span>
                                    {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                                        <label key={side} className="flex items-center gap-1">
                                            <span className="capitalize">{side === 'top' ? 'Atas' : side === 'right' ? 'Kanan' : side === 'bottom' ? 'Bawah' : 'Kiri'}:</span>
                                            <input
                                                type="number"
                                                min={0}
                                                max={10}
                                                step={0.1}
                                                value={marginsCm[side]}
                                                onChange={(e) =>
                                                    setMarginsCm((prev) => ({
                                                        ...prev,
                                                        [side]: parseFloat(e.target.value) || 0,
                                                    }))
                                                }
                                                className="w-14 px-1.5 py-0.5 border border-slate-200 rounded-md text-center font-semibold text-slate-700"
                                            />
                                        </label>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Document Sheet Canvas */}
                        <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
                            {/* TipTap Toolbar */}
                            {editor && (
                                <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-1 shrink-0">
                                    <ToolbarBtn
                                        onClick={() => editor.chain().focus().undo().run()}
                                        disabled={!editor.can().undo()}
                                        title="Undo"
                                    >
                                        <Undo2 size={15} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        onClick={() => editor.chain().focus().redo().run()}
                                        disabled={!editor.can().redo()}
                                        title="Redo"
                                    >
                                        <Redo2 size={15} />
                                    </ToolbarBtn>

                                    <div className="w-px h-5 bg-slate-200 mx-1" />

                                    <select
                                        value={
                                            editor.isActive('heading', { level: 1 })
                                                ? '1'
                                                : editor.isActive('heading', { level: 2 })
                                                  ? '2'
                                                  : editor.isActive('heading', { level: 3 })
                                                    ? '3'
                                                    : '0'
                                        }
                                        onChange={(e) => {
                                            const val = Number(e.target.value);
                                            if (val === 0) {
                                                editor.chain().focus().setParagraph().run();
                                            } else {
                                                editor.chain().focus().toggleHeading({ level: val as 1 | 2 | 3 }).run();
                                            }
                                        }}
                                        className="text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                    >
                                        <option value="0">Paragraf</option>
                                        <option value="1">Heading 1</option>
                                        <option value="2">Heading 2</option>
                                        <option value="3">Heading 3</option>
                                    </select>

                                    <div className="w-px h-5 bg-slate-200 mx-1" />

                                    <ToolbarBtn
                                        active={editor.isActive('bold')}
                                        onClick={() => editor.chain().focus().toggleBold().run()}
                                        title="Tebal (Bold)"
                                    >
                                        <Bold size={15} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        active={editor.isActive('italic')}
                                        onClick={() => editor.chain().focus().toggleItalic().run()}
                                        title="Miring (Italic)"
                                    >
                                        <Italic size={15} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        active={editor.isActive('underline')}
                                        onClick={() => editor.chain().focus().toggleUnderline().run()}
                                        title="Garis Bawah (Underline)"
                                    >
                                        <UnderlineIcon size={15} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        active={editor.isActive('strike')}
                                        onClick={() => editor.chain().focus().toggleStrike().run()}
                                        title="Coret (Strikethrough)"
                                    >
                                        <Strikethrough size={15} />
                                    </ToolbarBtn>

                                    <div className="w-px h-5 bg-slate-200 mx-1" />

                                    <label className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200/70 cursor-pointer flex items-center gap-1" title="Warna Teks">
                                        <Palette size={15} />
                                        <input
                                            type="color"
                                            value={editor.getAttributes('textStyle').color || '#1e293b'}
                                            onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
                                            className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                                        />
                                    </label>
                                    <ToolbarBtn
                                        active={editor.isActive('highlight')}
                                        onClick={() => editor.chain().focus().toggleHighlight({ color: '#fef08a' }).run()}
                                        title="Stabilo (Highlight)"
                                    >
                                        <Highlighter size={15} />
                                    </ToolbarBtn>

                                    <div className="w-px h-5 bg-slate-200 mx-1" />

                                    <ToolbarBtn
                                        active={editor.isActive('bulletList')}
                                        onClick={() => editor.chain().focus().toggleBulletList().run()}
                                        title="Daftar Poin"
                                    >
                                        <List size={15} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        active={editor.isActive('orderedList')}
                                        onClick={() => editor.chain().focus().toggleOrderedList().run()}
                                        title="Daftar Bernomor"
                                    >
                                        <ListOrdered size={15} />
                                    </ToolbarBtn>

                                    <div className="w-px h-5 bg-slate-200 mx-1" />

                                    <ToolbarBtn
                                        active={editor.isActive({ textAlign: 'left' })}
                                        onClick={() => editor.chain().focus().setTextAlign('left').run()}
                                        title="Rata Kiri"
                                    >
                                        <AlignLeft size={15} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        active={editor.isActive({ textAlign: 'center' })}
                                        onClick={() => editor.chain().focus().setTextAlign('center').run()}
                                        title="Rata Tengah"
                                    >
                                        <AlignCenter size={15} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        active={editor.isActive({ textAlign: 'right' })}
                                        onClick={() => editor.chain().focus().setTextAlign('right').run()}
                                        title="Rata Kanan"
                                    >
                                        <AlignRight size={15} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        active={editor.isActive({ textAlign: 'justify' })}
                                        onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                                        title="Rata Kiri-Kanan"
                                    >
                                        <AlignJustify size={15} />
                                    </ToolbarBtn>

                                    <div className="w-px h-5 bg-slate-200 mx-1" />

                                    <ToolbarBtn
                                        onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                                        title="Sisipkan Tabel 3x3"
                                    >
                                        <TableIcon size={15} />
                                    </ToolbarBtn>
                                    {isInTable && (
                                        <>
                                            <ToolbarBtn
                                                onClick={() => editor.chain().focus().addColumnAfter().run()}
                                                title="Tambah Kolom"
                                            >
                                                <Columns size={15} />
                                            </ToolbarBtn>
                                            <ToolbarBtn
                                                onClick={() => editor.chain().focus().addRowAfter().run()}
                                                title="Tambah Baris"
                                            >
                                                <Rows size={15} />
                                            </ToolbarBtn>
                                            <ToolbarBtn
                                                onClick={() => editor.chain().focus().mergeCells().run()}
                                                disabled={!editor.can().mergeCells()}
                                                title="Gabung Sel (Merge Cells)"
                                            >
                                                <Merge size={15} />
                                            </ToolbarBtn>
                                            <ToolbarBtn
                                                onClick={() => editor.chain().focus().splitCell().run()}
                                                disabled={!editor.can().splitCell()}
                                                title="Pisah Sel (Split Cell)"
                                            >
                                                <Split size={15} />
                                            </ToolbarBtn>
                                            <ToolbarBtn
                                                onClick={() => editor.chain().focus().deleteRow().run()}
                                                title="Hapus Baris"
                                            >
                                                <span className="text-[10px] font-bold text-rose-600 px-1">-Baris</span>
                                            </ToolbarBtn>
                                            <ToolbarBtn
                                                onClick={() => editor.chain().focus().deleteColumn().run()}
                                                title="Hapus Kolom"
                                            >
                                                <span className="text-[10px] font-bold text-rose-600 px-1">-Kolom</span>
                                            </ToolbarBtn>
                                            <ToolbarBtn
                                                onClick={() => editor.chain().focus().deleteTable().run()}
                                                title="Hapus Tabel"
                                            >
                                                <Trash2 size={15} className="text-rose-600" />
                                            </ToolbarBtn>
                                        </>
                                    )}

                                    <div className="w-px h-5 bg-slate-200 mx-1" />

                                    {/* Zoom Controls */}
                                    <div className="flex items-center bg-white border border-slate-200 rounded-lg px-1 py-0.5 gap-0.5">
                                        <ToolbarBtn
                                            onClick={() => setZoom((z) => Math.max(50, z - 10))}
                                            disabled={zoom <= 50}
                                            title="Perkecil (Zoom Out)"
                                        >
                                            <ZoomOut size={14} />
                                        </ToolbarBtn>
                                        <button
                                            type="button"
                                            onClick={() => setZoom(100)}
                                            className="px-1.5 text-[11px] font-bold text-slate-700 hover:text-blue-600 min-w-[42px] text-center"
                                            title="Reset Zoom 100%"
                                        >
                                            {zoom}%
                                        </button>
                                        <ToolbarBtn
                                            onClick={() => setZoom((z) => Math.min(150, z + 10))}
                                            disabled={zoom >= 150}
                                            title="Perbesar (Zoom In)"
                                        >
                                            <ZoomIn size={14} />
                                        </ToolbarBtn>
                                    </div>

                                    {/* Orientation Toggle */}
                                    <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5 text-[11px] font-semibold">
                                        <button
                                            type="button"
                                            onClick={() => setOrientation('portrait')}
                                            className={`px-2 py-1 rounded-md transition-colors ${
                                                orientation === 'portrait'
                                                    ? 'bg-blue-600 text-white'
                                                    : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                            title="Orientasi Berdiri (Portrait)"
                                        >
                                            Portrait
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setOrientation('landscape')}
                                            className={`px-2 py-1 rounded-md transition-colors ${
                                                orientation === 'landscape'
                                                    ? 'bg-blue-600 text-white'
                                                    : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                            title="Orientasi Melebar (Landscape)"
                                        >
                                            Landscape
                                        </button>
                                    </div>

                                    {/* Paper Size Selector (cm) */}
                                    <div className="flex items-center gap-1.5">
                                        <select
                                            value={paperSize}
                                            onChange={(e) => {
                                                const val = e.target.value as 'a4' | 'f4' | 'custom';
                                                setPaperSize(val);
                                                if (val === 'a4') {
                                                    setCustomWidthCm(21.0);
                                                    setCustomHeightCm(29.7);
                                                } else if (val === 'f4') {
                                                    setCustomWidthCm(21.5);
                                                    setCustomHeightCm(33.0);
                                                }
                                            }}
                                            className="text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                            title="Ukuran Kertas"
                                        >
                                            <option value="a4">A4 (21 × 29.7 cm)</option>
                                            <option value="f4">F4 (21.5 × 33 cm)</option>
                                            <option value="custom">Custom (cm)</option>
                                        </select>

                                        {paperSize === 'custom' && (
                                            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-0.5 text-[11px]">
                                                <input
                                                    type="number"
                                                    min={5}
                                                    max={100}
                                                    step={0.1}
                                                    value={customWidthCm}
                                                    onChange={(e) => setCustomWidthCm(parseFloat(e.target.value) || 21)}
                                                    className="w-12 text-center font-semibold text-slate-700 focus:outline-none"
                                                    title="Lebar (cm)"
                                                />
                                                <span className="text-slate-400">×</span>
                                                <input
                                                    type="number"
                                                    min={5}
                                                    max={100}
                                                    step={0.1}
                                                    value={customHeightCm}
                                                    onChange={(e) => setCustomHeightCm(parseFloat(e.target.value) || 29.7)}
                                                    className="w-12 text-center font-semibold text-slate-700 focus:outline-none"
                                                    title="Tinggi (cm)"
                                                />
                                                <span className="text-slate-400 font-semibold">cm</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="w-px h-5 bg-slate-200 mx-1" />

                                    <ToolbarBtn
                                        onClick={() => editor.chain().focus().insertContent({ type: 'pageBreak' }).run()}
                                        title="Sisipkan Batas Halaman (Page Break)"
                                    >
                                        <SeparatorHorizontal size={15} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        onClick={() => imageInputRef.current?.click()}
                                        title="Sisipkan Gambar"
                                    >
                                        <ImagePlus size={15} />
                                    </ToolbarBtn>
                                    <input
                                        ref={imageInputRef}
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (!file || !editor) return;
                                            const reader = new FileReader();
                                            reader.onload = () => {
                                                if (typeof reader.result === 'string') {
                                                    editor.chain().focus().setImage({ src: reader.result }).run();
                                                }
                                            };
                                            reader.readAsDataURL(file);
                                            e.target.value = '';
                                        }}
                                    />
                                </div>
                            )}

                            <style>{`
                                .tiptap-editor-scroll {
                                    font-family: 'Times New Roman', Times, serif;
                                    font-size: 11pt;
                                    line-height: 1.55;
                                    color: #1e293b;
                                }
                                .tiptap-prose p {
                                    margin-bottom: 0.65em;
                                }
                                .tiptap-prose h1 { font-size: 1.6em; font-weight: 700; margin: 0.8em 0 0.4em; }
                                .tiptap-prose h2 { font-size: 1.35em; font-weight: 700; margin: 0.7em 0 0.35em; }
                                .tiptap-prose h3 { font-size: 1.15em; font-weight: 700; margin: 0.6em 0 0.3em; }
                                .tiptap-prose ul { list-style-type: disc; padding-left: 1.5rem; margin-bottom: 0.65em; }
                                .tiptap-prose ol { list-style-type: decimal; padding-left: 1.5rem; margin-bottom: 0.65em; }
                                .tiptap-prose table {
                                    border-collapse: collapse;
                                    width: 100%;
                                    margin: 1em 0;
                                    table-layout: auto;
                                }
                                .tiptap-prose td,
                                .tiptap-prose th {
                                    border: 1px solid #cbd5e1;
                                    padding: 6px 10px;
                                    min-width: 72px;
                                    vertical-align: top;
                                    position: relative;
                                    word-break: normal;
                                    overflow-wrap: break-word;
                                }
                                .tiptap-prose th {
                                    background-color: #f1f5f9;
                                    font-weight: 700;
                                    text-align: left;
                                }
                                .tiptap-prose .selectedCell:after {
                                    z-index: 2;
                                    position: absolute;
                                    content: "";
                                    left: 0; right: 0; top: 0; bottom: 0;
                                    background: rgba(59, 130, 246, 0.14);
                                    pointer-events: none;
                                }
                                .tiptap-prose img {
                                    max-width: 100%;
                                    height: auto;
                                    display: block;
                                    margin: 0.5rem 0;
                                    border-radius: 4px;
                                }
                                .tiptap-page-break {
                                    margin: 1.5rem -2cm;
                                    height: 24px;
                                    background: #e2e8f0;
                                    border-top: 1px dashed #94a3b8;
                                    border-bottom: 1px dashed #94a3b8;
                                    position: relative;
                                    display: flex;
                                    align-items: center;
                                    justify-content: center;
                                    user-select: none;
                                }
                                .tiptap-page-break::after {
                                    content: "Batas Halaman (Page Break)";
                                    font-family: system-ui, sans-serif;
                                    font-size: 10px;
                                    font-weight: 700;
                                    color: #64748b;
                                    background: #f1f5f9;
                                    padding: 1px 10px;
                                    border-radius: 9999px;
                                    border: 1px solid #cbd5e1;
                                }
                                .tiptap-prose .column-resize-handle {
                                    position: absolute;
                                    right: -2px;
                                    top: 0;
                                    bottom: -2px;
                                    width: 4px;
                                    background-color: #3b82f6;
                                    pointer-events: none;
                                }
                            `}</style>

                            <div className="tiptap-editor-scroll flex-1 overflow-auto bg-slate-200/70 p-4 sm:p-8">
                                <div
                                    ref={sheetRef}
                                    className="bg-white border border-slate-300 shadow-md mx-auto transition-all duration-200 relative flex flex-col justify-between"
                                    style={{
                                        width: `${sheetWidthCm}cm`,
                                        minHeight: `${sheetHeightCm}cm`,
                                        padding: `${marginsCm.top}cm ${marginsCm.right}cm ${marginsCm.bottom}cm ${marginsCm.left}cm`,
                                        zoom: zoom / 100,
                                    }}
                                >
                                    {headerText && (
                                        <div className="mb-4 pb-2 border-b border-dashed border-slate-200 text-[10pt] text-slate-400 whitespace-pre-line font-sans">
                                            {headerText}
                                        </div>
                                    )}
                                    {/* Automatic Visual Page Guides */}
                                    {pageCount > 1 &&
                                        Array.from({ length: pageCount - 1 }).map((_, idx) => (
                                            <div
                                                key={idx}
                                                className="pointer-events-none absolute left-0 right-0 flex items-center justify-center"
                                                style={{
                                                    top: `${(idx + 1) * sheetHeightCm}cm`,
                                                    height: '18px',
                                                    transform: 'translateY(-50%)',
                                                    background: 'rgba(226, 232, 240, 0.85)',
                                                    borderTop: '1px dashed #94a3b8',
                                                    borderBottom: '1px dashed #94a3b8',
                                                    zIndex: 5,
                                                }}
                                            >
                                                <span className="font-sans text-[9px] font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-300">
                                                    Halaman {idx + 2}
                                                </span>
                                            </div>
                                        ))}
                                    <div className="flex-1">
                                        <EditorContent editor={editor} />
                                    </div>
                                    {footerText && (
                                        <div className="mt-6 pt-2 border-t border-dashed border-slate-200 text-[10pt] text-slate-400 whitespace-pre-line font-sans">
                                            {footerText}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    /* Version History Tab */
                    <div className="w-full max-w-4xl h-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 overflow-y-auto flex flex-col">
                        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
                            <div>
                                <h3 className="text-base font-bold text-slate-800">
                                    Riwayat Versi Dokumen
                                </h3>
                                <p className="text-xs text-slate-400">
                                    Daftar seluruh perubahan dan versi berkas notulensi yang tercatat di sistem
                                </p>
                            </div>
                            <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                Total: {versions.length} Versi
                            </span>
                        </div>

                        {versions.length === 0 ? (
                            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 py-12">
                                <History size={40} className="mb-2 opacity-40" />
                                <p className="text-xs font-semibold">Belum ada riwayat revisi yang tercatat.</p>
                                <p className="text-[11px] text-slate-400 mt-1">
                                    Versi awal akan dibuat otomatis saat Anda menyimpan revisi pertama.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {versions.map((ver, idx) => (
                                    <div
                                        key={ver.id}
                                        className={`p-4 rounded-xl border transition-all ${
                                            idx === 0
                                                ? 'border-blue-200 bg-blue-50/40 shadow-xs'
                                                : 'border-slate-200 bg-white hover:border-slate-300'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-4">
                                            <div className="flex items-start gap-3">
                                                <div className={`w-9 h-9 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${
                                                    idx === 0
                                                        ? 'bg-blue-600 text-white'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}>
                                                    v{ver.versi}
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-bold text-slate-800">
                                                            {ver.catatan_revisi || 'Pembaruan dokumen'}
                                                        </span>
                                                        {idx === 0 && (
                                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-700 uppercase">
                                                                Versi Aktif
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-[11px] text-slate-500">
                                                        <span className="flex items-center gap-1">
                                                            <User size={12} className="text-slate-400" />
                                                            {ver.creator_name || 'System'}
                                                        </span>
                                                        <span className="flex items-center gap-1">
                                                            <Calendar size={12} className="text-slate-400" />
                                                            {formatDate(ver.created_at)}
                                                        </span>
                                                        <span className="flex items-center gap-1">
                                                            <Clock size={12} className="text-slate-400" />
                                                            {formatBytes(ver.ukuran)}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            {ver.path && (
                                                <a
                                                    href={ver.path}
                                                    download={ver.nama_file || `Notulensi_v${ver.versi}.docx`}
                                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors"
                                                    title="Unduh Berkas Versi Ini"
                                                >
                                                    <Download size={13} />
                                                    Unduh
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
};
