import React, { useEffect, useRef, useState } from 'react';
import { X, Download, FileText, AlertCircle, Loader2, Send, Sparkles, ZoomIn, ZoomOut, RotateCcw, Pencil, Save, Check } from 'lucide-react';
import { renderAsync } from 'docx-preview';
import * as XLSX from 'xlsx';
import { getFileExtension, resolveFileUrl } from '@/src/utils/fileViewer';
import { api } from '@/src/services/api';

interface NayaxaPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileUrl: string | null;
  fileName: string | null;
  readOnly?: boolean;
  onSendFeedback?: (feedback: string) => void;
}

const QUICK_FEEDBACK_PRESETS = [
  'Rapikan tata bahasa dan format tabel dokumen ini.',
  'Ringkas poin-poin utama dan rekomendasinya.',
  'Lengkapi analisis data dengan kesimpulan yang lebih tajam.',
];

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.1;

/** Mengonversi DOM hasil render docx-preview yang sudah diedit menjadi Markdown bersih untuk regenerate DOCX. */
const docxDomToMarkdown = (root: HTMLElement): string => {
  const serializeInline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') return '\n';

    const inner = Array.from(el.childNodes).map(serializeInline).join('');
    if (!inner) return '';

    const fw = (el.style?.fontWeight || '').toLowerCase();
    const isBold = tag === 'strong' || tag === 'b' || fw === 'bold' || Number(fw) >= 600;
    const isItalic = tag === 'em' || tag === 'i' || (el.style?.fontStyle || '').toLowerCase() === 'italic';

    if (isBold && inner.trim()) {
      const lead = inner.match(/^\s*/)?.[0] || '';
      const trail = inner.match(/\s*$/)?.[0] || '';
      const core = inner.trim().replace(/^\*\*|\*\*$/g, '');
      return `${lead}**${core}**${trail}`;
    }
    if (isItalic && inner.trim()) {
      const lead = inner.match(/^\s*/)?.[0] || '';
      const trail = inner.match(/\s*$/)?.[0] || '';
      const core = inner.trim().replace(/^\*|\*$/g, '');
      return `${lead}*${core}*${trail}`;
    }
    return inner;
  };

  const cleanInlineMd = (text: string): string =>
    text
      .replace(/\u00A0/g, ' ')
      .replace(/\*\*\s*\*\*/g, '')
      .replace(/\*\s*\*/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();

  const blocks: string[] = [];

  const serializeTable = (tableEl: HTMLElement) => {
    const rows = Array.from(tableEl.querySelectorAll('tr'))
      .map((tr) =>
        Array.from(tr.children)
          .filter((c) => c.tagName === 'TH' || c.tagName === 'TD')
          .map((cell) => cleanInlineMd(serializeInline(cell)).replace(/\|/g, '\\|'))
      )
      .filter((r) => r.length > 0 && r.some((c) => c.length > 0));

    if (rows.length === 0) return;
    const colCount = Math.max(...rows.map((r) => r.length));
    const norm = rows.map((r) => [...r, ...Array(Math.max(0, colCount - r.length)).fill('')]);
    const lines = [
      `| ${norm[0].join(' | ')} |`,
      `| ${Array(colCount).fill('---').join(' | ')} |`,
      ...norm.slice(1).map((r) => `| ${r.join(' | ')} |`),
    ];
    blocks.push(lines.join('\n'));
  };

  const walkBlock = (el: HTMLElement) => {
    const tag = el.tagName.toLowerCase();

    if (tag === 'style' || tag === 'script') return;
    if (tag === 'table') {
      serializeTable(el);
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === 'li')
        .map((li, idx) => {
          const txt = cleanInlineMd(serializeInline(li));
          return txt ? (tag === 'ol' ? `${idx + 1}. ${txt}` : `- ${txt}`) : '';
        })
        .filter(Boolean);
      if (items.length > 0) blocks.push(items.join('\n'));
      return;
    }

    // Wrapper containers rendered by docx-preview (section, article, div, header, footer, main)
    if (['section', 'article', 'div', 'header', 'footer', 'main'].includes(tag)) {
      const hasBlockChildren = Array.from(el.children).some((c) =>
        ['section', 'article', 'div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'ul', 'ol'].includes(
          c.tagName.toLowerCase()
        )
      );
      if (hasBlockChildren) {
        Array.from(el.children).forEach((child) => walkBlock(child as HTMLElement));
        return;
      }
    }

    // Paragraph or Heading
    const rawBlock = cleanInlineMd(serializeInline(el));
    if (!rawBlock) return;

    // Jika paragraf memiliki <br> (multi-baris), pecah per baris agar tidak menyatu berantakan
    const subLines = rawBlock.split('\n').map((l) => l.trim()).filter(Boolean);
    if (subLines.length > 1) {
      subLines.forEach((sl) => {
        blocks.push(sl.replace(/^\*\*(\d+\.)\*\*\s+/, '$1 '));
      });
      return;
    }

    const rawText = rawBlock.replace(/^\*\*(\d+\.)\*\*\s+/, '$1 ');
    const cls = (el.className || '').toString().toLowerCase();
    const fontSizePt = parseFloat(el.style?.fontSize || '0');
    const stripped = rawText.replace(/^\*\*|\*\*$/g, '').trim();

    if (tag === 'h1' || cls.includes('heading1') || cls.includes('title')) {
      blocks.push(`# ${stripped}`);
    } else if (tag === 'h2' || cls.includes('heading2')) {
      blocks.push(`## ${stripped}`);
    } else if (tag === 'h3' || cls.includes('heading3')) {
      blocks.push(`### ${stripped}`);
    } else if (tag === 'h4' || cls.includes('heading4')) {
      blocks.push(`#### ${stripped}`);
    } else if (fontSizePt >= 16 && rawText.startsWith('**') && rawText.endsWith('**')) {
      blocks.push(`# ${stripped}`);
    } else if (fontSizePt >= 13.5 && rawText.startsWith('**') && rawText.endsWith('**')) {
      blocks.push(`## ${stripped}`);
    } else {
      blocks.push(rawText);
    }
  };

  const pages = Array.from(root.querySelectorAll('section.docx-preview-body'));
  const containers = pages.length > 0 ? pages : [root];
  containers.forEach((c) => walkBlock(c as HTMLElement));

  // Gabungkan blok berurutan: item list bernomor/bullet digabung dengan \n (bukan \n\n) agar tidak muncul baris kosong di antara nomor
  const isListBlock = (b: string) => /^([-*]\s|\d+\.\s)/.test(b.trim());
  let result = '';
  for (let i = 0; i < blocks.length; i++) {
    if (i === 0) {
      result = blocks[i];
    } else {
      const sep = isListBlock(blocks[i - 1]) && isListBlock(blocks[i]) ? '\n' : '\n\n';
      result += sep + blocks[i];
    }
  }
  return result.trim();
};

export const NayaxaPreviewModal: React.FC<NayaxaPreviewModalProps> = ({
  isOpen,
  onClose,
  fileUrl,
  fileName,
  readOnly = false,
  onSendFeedback,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [excelSheets, setExcelSheets] = useState<{ name: string; rows: any[][] }[]>([]);
  const [activeSheet, setActiveSheet] = useState(0);
  const [feedbackText, setFeedbackText] = useState('');
  const [zoomScale, setZoomScale] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const [activeUrl, setActiveUrl] = useState<string | null>(fileUrl);
  const [activeFileName, setActiveFileName] = useState<string | null>(fileName);
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isRevising, setIsRevising] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const docxContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveUrl(fileUrl);
    setActiveFileName(fileName);
    setIsEditing(false);
    setSaveNotice(null);
  }, [fileUrl, fileName, isOpen]);

  const ext = getFileExtension(activeFileName, activeUrl);
  const isPdf = ext === 'pdf';
  const isDocx = ext === 'docx' || ext === 'doc';
  const isExcel = ext === 'xlsx' || ext === 'xls' || ext === 'csv';
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);

  const resolvedUrl = resolveFileUrl(activeUrl);

  const clampZoom = (val: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(val * 100) / 100));

  useEffect(() => {
    if (!isOpen || !resolvedUrl) return;
    let cancelled = false;
    let createdBlobUrl: string | null = null;

    const loadPreview = async () => {
      setLoading(true);
      setError(null);
      setBlobUrl(null);
      setExcelSheets([]);
      setActiveSheet(0);
      setZoomScale(1);
      setFitScale(1);
      if (docxContainerRef.current) {
        docxContainerRef.current.innerHTML = '';
      }

      try {
        const res = await fetch(resolvedUrl);
        if (!res.ok) {
          throw new Error(`Gagal memuat file (HTTP ${res.status})`);
        }
        const buffer = await res.arrayBuffer();
        if (cancelled) return;

        if (isPdf) {
          const pdfBlob = new Blob([buffer], { type: 'application/pdf' });
          createdBlobUrl = URL.createObjectURL(pdfBlob);
          setBlobUrl(createdBlobUrl);
        } else if (isImage) {
          const imgBlob = new Blob([buffer]);
          createdBlobUrl = URL.createObjectURL(imgBlob);
          setBlobUrl(createdBlobUrl);
        } else if (isDocx) {
          if (docxContainerRef.current) {
            await renderAsync(buffer, docxContainerRef.current, undefined, {
              className: 'docx-preview-body',
              inWrapper: true,
              ignoreWidth: false,
              ignoreHeight: false,
            });
            // Auto-fit lebar halaman DOCX agar tidak melebihi batas view panel pratinjau
            requestAnimationFrame(() => {
              const viewportW = previewViewportRef.current?.clientWidth || 700;
              const pageEl = docxContainerRef.current?.querySelector('section.docx-preview-body') as HTMLElement | null;
              const naturalW = pageEl?.offsetWidth || 794;
              if (naturalW > viewportW - 36) {
                const autoScale = clampZoom((viewportW - 36) / naturalW);
                setFitScale(autoScale);
                setZoomScale(autoScale);
              }
            });
          }
        } else if (isExcel) {
          const wb = XLSX.read(buffer, { type: 'array' });
          const sheets = wb.SheetNames.map((name) => {
            const ws = wb.Sheets[name];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as any[][];
            return { name, rows };
          });
          setExcelSheets(sheets);
        } else {
          const genericBlob = new Blob([buffer]);
          createdBlobUrl = URL.createObjectURL(genericBlob);
          setBlobUrl(createdBlobUrl);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Gagal menampilkan pratinjau dokumen.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadPreview();

    return () => {
      cancelled = true;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [isOpen, resolvedUrl, isPdf, isImage, isDocx, isExcel, reloadTick]);

  // Sinkronkan mode contentEditable pada kertas DOCX saat tombol Edit diaktifkan/dimatikan
  useEffect(() => {
    if (!docxContainerRef.current) return;
    const pages = docxContainerRef.current.querySelectorAll('section.docx-preview-body');
    pages.forEach((page) => {
      const el = page as HTMLElement;
      el.contentEditable = isEditing ? 'true' : 'false';
      el.spellcheck = false;
    });
  }, [isEditing, loading, activeUrl, reloadTick]);

  // Ctrl + Scroll di area modal preview untuk Zoom In / Out kertas tanpa zoom seluruh halaman browser
  useEffect(() => {
    const el = previewViewportRef.current;
    if (!isOpen || !el) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
        setZoomScale((prev) => clampZoom(prev + delta));
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDownload = () => {
    const href = blobUrl || resolvedUrl;
    if (!href) return;
    const a = document.createElement('a');
    a.href = href;
    a.download = activeFileName || `dokumen.${ext || 'bin'}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSaveEditedDocx = async () => {
    if (!docxContainerRef.current || isSavingEdit) return;
    const editedMarkdown = docxDomToMarkdown(docxContainerRef.current);
    if (!editedMarkdown) {
      setError('Konten dokumen tidak boleh kosong.');
      return;
    }
    setIsSavingEdit(true);
    setSaveNotice(null);
    try {
      const res = await api.nayaxa.saveEditedDocx(editedMarkdown, activeFileName || 'Dokumen_Nayaxa');
      if (res?.success && res.download_url) {
        setIsEditing(false);
        setActiveUrl(res.download_url);
        setActiveFileName(res.filename || activeFileName);
        setSaveNotice('Hasil editan tersimpan! Klik Unduh untuk mengambil versi terbaru.');
      } else {
        setSaveNotice(res?.message || 'Gagal menyimpan perubahan dokumen.');
      }
    } catch (err: any) {
      setSaveNotice(err?.message || 'Gagal menyimpan perubahan dokumen.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setReloadTick((t) => t + 1);
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = feedbackText.trim();
    if (!trimmed) return;

    // Untuk Word hasil generasi Nayaxa, revisi langsung di dalam modal tanpa menutup modal
    if (isDocx && !readOnly && docxContainerRef.current) {
      if (isRevising || isSavingEdit) return;
      const currentMarkdown = docxDomToMarkdown(docxContainerRef.current);
      if (!currentMarkdown) return;

      setIsRevising(true);
      setIsEditing(false);
      setSaveNotice(null);
      try {
        const res = await api.nayaxa.reviseDocx(currentMarkdown, trimmed, activeFileName || 'Dokumen_Nayaxa');
        if (res?.success && res.download_url) {
          setActiveUrl(res.download_url);
          setActiveFileName(res.filename || activeFileName);
          setFeedbackText('');
          setSaveNotice('Revisi berhasil diterapkan! Pratinjau & tombol Unduh sudah memakai versi terbaru.');
        } else {
          setSaveNotice(res?.message || 'Gagal merevisi dokumen.');
        }
      } catch (err: any) {
        setSaveNotice(err?.message || 'Nayaxa sedang sibuk, coba beberapa saat lagi.');
      } finally {
        setIsRevising(false);
      }
      return;
    }

    if (!onSendFeedback) return;
    onSendFeedback(trimmed);
    setFeedbackText('');
    onClose();
  };

  const zoomPercent = Math.round(zoomScale * 100);

  return (
    <div className="fixed inset-0 z-[2600] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-1 sm:p-2.5">
      <style>{`
        .nayaxa-docx-host .docx-wrapper {
          background: transparent !important;
          padding: 4px !important;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .nayaxa-docx-host section.docx-preview-body {
          margin: 0 auto 14px auto !important;
          box-shadow: 0 2px 12px rgba(15, 23, 42, 0.1) !important;
          border-radius: 6px;
          transition: outline 0.15s ease;
        }
        .nayaxa-docx-host section.docx-preview-body[contenteditable="true"] {
          outline: 2px dashed #4f46e5 !important;
          cursor: text;
        }
      `}</style>

      <div className="bg-white w-[97vw] max-w-[1600px] h-[94vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="flex-1 min-w-0 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-indigo-100 text-indigo-600 shrink-0">
                <FileText size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-800 truncate max-w-[200px] sm:max-w-[320px]">
                  {activeFileName || 'Pratinjau Dokumen'}
                </h3>
                <p className="text-[11px] text-slate-500 uppercase font-medium">
                  Mode Pratinjau 2 Panel {ext ? `• ${ext}` : ''} • Ctrl + Scroll untuk Zoom
                </p>
              </div>
            </div>

            {isDocx && !readOnly && !loading && !error && (
              <div className="flex items-center gap-1.5 shrink-0">
                {isEditing ? (
                  <>
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      disabled={isSavingEdit}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 transition-colors disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEditedDocx}
                      disabled={isSavingEdit}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors shadow-xs disabled:opacity-50"
                    >
                      {isSavingEdit ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                      {isSavingEdit ? 'Menyimpan...' : 'Simpan Edit'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setSaveNotice(null); setIsEditing(true); }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors shadow-xs"
                    title="Edit langsung isi dokumen Word ini"
                  >
                    <Pencil size={13} />
                    Edit
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0 md:w-80 lg:w-[400px] xl:w-[420px]">

            {/* Kontrol Zoom + Indikator Persen Dinamis */}
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => setZoomScale((prev) => clampZoom(prev - ZOOM_STEP))}
                disabled={zoomScale <= MIN_ZOOM}
                title="Zoom Out"
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40 transition-colors"
              >
                <ZoomOut size={14} />
              </button>
              <button
                type="button"
                onClick={() => setZoomScale(fitScale)}
                title="Reset ke ukuran pas layar"
                className="px-2 py-1 text-[11px] font-bold font-mono text-slate-700 hover:text-indigo-600 min-w-[52px] text-center"
              >
                {zoomPercent}%
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((prev) => clampZoom(prev + ZOOM_STEP))}
                disabled={zoomScale >= MAX_ZOOM}
                title="Zoom In"
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40 transition-colors"
              >
                <ZoomIn size={14} />
              </button>
              {zoomScale !== fitScale && (
                <button
                  type="button"
                  onClick={() => setZoomScale(fitScale)}
                  title="Reset Zoom"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-colors"
                >
                  <RotateCcw size={12} />
                </button>
              )}
            </div>

            {!isEditing && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs"
              >
                <Download size={14} />
                Unduh
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors"
              title="Tutup pratinjau"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* 2-Panel Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Panel Kiri: Pratinjau Dokumen */}
          <div
            ref={previewViewportRef}
            className="flex-1 min-w-0 overflow-auto bg-slate-200/60 relative p-3 sm:p-4"
          >
            {(loading || isRevising) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 z-10 gap-2 text-slate-600">
                <Loader2 size={28} className="animate-spin text-indigo-600" />
                <span className="text-xs font-semibold">
                  {isRevising ? 'Nayaxa sedang merevisi dokumen sesuai instruksi...' : 'Memuat pratinjau dokumen...'}
                </span>
              </div>
            )}

            {error && !loading && (
              <div className="max-w-md mx-auto mt-12 p-5 bg-white rounded-2xl border border-red-200 text-center shadow-xs">
                <AlertCircle size={28} className="text-red-500 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-800 mb-1">Pratinjau Tidak Tersedia</p>
                <p className="text-xs text-slate-500 mb-4">{error}</p>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                >
                  <Download size={14} /> Unduh File Saja
                </button>
              </div>
            )}

            {!error && isPdf && blobUrl && (
              <div
                className="w-full h-full min-h-[65vh] origin-top-left"
                style={{ zoom: zoomScale }}
              >
                <iframe
                  src={blobUrl}
                  title={fileName || 'PDF Preview'}
                  className="w-full h-full min-h-[65vh] rounded-xl border border-slate-200 bg-white"
                />
              </div>
            )}

            {!error && isImage && blobUrl && (
              <div className="flex items-center justify-center min-h-full">
                <img
                  src={blobUrl}
                  alt={fileName || 'Preview'}
                  style={{ zoom: zoomScale }}
                  className="max-w-full rounded-xl shadow-md border border-slate-200 bg-white"
                />
              </div>
            )}

            {!error && isDocx && (
              <div className="flex flex-col items-center min-h-full">
                {(isEditing || saveNotice) && (
                  <div className={`mb-3 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border shadow-2xs ${
                    isEditing
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}>
                    {isEditing ? <Pencil size={13} /> : <Check size={14} />}
                    <span>
                      {isEditing
                        ? 'Mode Edit Aktif — Klik langsung teks atau sel tabel di kertas untuk mengubah, lalu klik Simpan Edit.'
                        : saveNotice}
                    </span>
                  </div>
                )}
                <div
                  ref={docxContainerRef}
                  style={{ zoom: zoomScale }}
                  className="nayaxa-docx-host"
                />
              </div>
            )}

            {!error && isExcel && excelSheets.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col h-full">
                {excelSheets.length > 1 && (
                  <div className="flex gap-1 px-3 py-2 bg-slate-50 border-b border-slate-200 overflow-x-auto">
                    {excelSheets.map((sh, sIdx) => (
                      <button
                        key={sh.name}
                        type="button"
                        onClick={() => setActiveSheet(sIdx)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                          activeSheet === sIdx
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {sh.name}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex-1 overflow-auto p-3">
                  <table style={{ zoom: zoomScale }} className="w-full border-collapse text-xs">
                    <tbody>
                      {(excelSheets[activeSheet]?.rows || []).map((row, rIdx) => (
                        <tr key={rIdx} className={rIdx === 0 ? 'bg-indigo-50 font-bold text-indigo-900' : rIdx % 2 === 0 ? 'bg-slate-50/60' : 'bg-white'}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="border border-slate-200 px-2.5 py-1.5 whitespace-pre-wrap">
                              {String(cell ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Panel Kanan: Catatan & Instruksi Revisi ke Nayaxa */}
          <div className="w-full md:w-80 lg:w-[400px] xl:w-[420px] border-t md:border-t-0 md:border-l border-slate-200 bg-white flex flex-col shrink-0">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
              <Sparkles size={16} className="text-indigo-600" />
              <span className="text-sm font-bold text-slate-800">Revisi & Catatan ke Nayaxa</span>
            </div>

            {!readOnly && onSendFeedback && (
              <form onSubmit={handleSubmitFeedback} className="p-4 border-b border-slate-200 bg-slate-50/60 space-y-2.5">
                <textarea
                  rows={6}
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (feedbackText.trim() && !isRevising && !isSavingEdit) {
                        handleSubmitFeedback(e as unknown as React.FormEvent);
                      }
                    }
                  }}
                  placeholder="Tulis instruksi revisi untuk dokumen ini... (Enter untuk kirim, Shift+Enter baris baru)"
                  className="w-full min-h-[140px] rounded-xl border border-slate-300 bg-white p-3 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 resize-y shadow-2xs"
                />
                <button
                  type="submit"
                  disabled={!feedbackText.trim() || isRevising || isSavingEdit}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-40 shadow-xs"
                >
                  {isRevising ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  {isRevising ? 'Merevisi Dokumen...' : 'Kirim Revisi ke Nayaxa'}
                </button>
              </form>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {!readOnly && onSendFeedback && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Aksi Cepat</p>
                  <div className="flex flex-col gap-1.5">
                    {QUICK_FEEDBACK_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFeedbackText(preset)}
                        className="text-left text-sm leading-snug px-3.5 py-2.5 rounded-xl border border-indigo-100 bg-indigo-50/50 text-indigo-700 hover:bg-indigo-100/70 transition-colors font-medium"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600 leading-relaxed">
                Periksa hasil pratinjau di panel kiri. Gunakan <strong>Ctrl + Scroll</strong> (atau tombol zoom di atas) untuk memperbesar/memperkecil kertas.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
