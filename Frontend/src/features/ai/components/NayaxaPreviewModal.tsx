import React, { useEffect, useRef, useState } from 'react';
import { X, Download, FileText, AlertCircle, Loader2, Send, Sparkles, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { renderAsync } from 'docx-preview';
import * as XLSX from 'xlsx';
import { getFileExtension, resolveFileUrl } from '@/src/utils/fileViewer';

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

  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const docxContainerRef = useRef<HTMLDivElement | null>(null);

  const ext = getFileExtension(fileName, fileUrl);
  const isPdf = ext === 'pdf';
  const isDocx = ext === 'docx' || ext === 'doc';
  const isExcel = ext === 'xlsx' || ext === 'xls' || ext === 'csv';
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);

  const resolvedUrl = resolveFileUrl(fileUrl);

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
  }, [isOpen, resolvedUrl, isPdf, isImage, isDocx, isExcel]);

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
    a.download = fileName || `dokumen.${ext || 'bin'}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSubmitFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = feedbackText.trim();
    if (!trimmed || !onSendFeedback) return;
    onSendFeedback(trimmed);
    setFeedbackText('');
    onClose();
  };

  const zoomPercent = Math.round(zoomScale * 100);

  return (
    <div className="fixed inset-0 z-[2600] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5">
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
        }
      `}</style>

      <div className="bg-white w-full max-w-6xl h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-indigo-100 text-indigo-600 shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-800 truncate max-w-[220px] sm:max-w-[360px]">
                {fileName || 'Pratinjau Dokumen'}
              </h3>
              <p className="text-[11px] text-slate-500 uppercase font-medium">
                Mode Pratinjau 2 Panel {ext ? `• ${ext}` : ''} • Ctrl + Scroll untuk Zoom
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs"
            >
              <Download size={14} />
              Unduh
            </button>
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
            {loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 z-10 gap-2 text-slate-600">
                <Loader2 size={28} className="animate-spin text-indigo-600" />
                <span className="text-xs font-semibold">Memuat pratinjau dokumen...</span>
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
              <div className="flex justify-center min-h-full">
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
          <div className="w-full md:w-80 lg:w-96 border-t md:border-t-0 md:border-l border-slate-200 bg-white flex flex-col shrink-0">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
              <Sparkles size={15} className="text-indigo-600" />
              <span className="text-xs font-bold text-slate-800">Revisi & Catatan ke Nayaxa</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-600 leading-relaxed">
                Periksa hasil pratinjau di panel kiri. Gunakan <strong>Ctrl + Scroll</strong> (atau tombol zoom di atas) untuk memperbesar/memperkecil kertas.
              </div>

              {!readOnly && onSendFeedback && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Aksi Cepat</p>
                  <div className="flex flex-col gap-1.5">
                    {QUICK_FEEDBACK_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFeedbackText(preset)}
                        className="text-left text-[11px] px-3 py-2 rounded-xl border border-indigo-100 bg-indigo-50/50 text-indigo-700 hover:bg-indigo-100/70 transition-colors font-medium"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {!readOnly && onSendFeedback && (
              <form onSubmit={handleSubmitFeedback} className="p-3 border-t border-slate-200 bg-slate-50/60 space-y-2">
                <textarea
                  rows={3}
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  placeholder="Tulis instruksi revisi untuk dokumen ini..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 resize-none"
                />
                <button
                  type="submit"
                  disabled={!feedbackText.trim()}
                  className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <Send size={13} />
                  Kirim Revisi ke Nayaxa
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
