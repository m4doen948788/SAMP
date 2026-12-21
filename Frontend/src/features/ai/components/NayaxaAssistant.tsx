import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { api, NAYAXA_API_URL } from '@/src/services/api';
import { Bot, X, Send, LineChart, AlertTriangle, Users, Award, ChevronUp, ChevronDown, FileText, FileSpreadsheet, Image, FileArchive, Plus, Trash2, Mic, MicOff, Pin, PinOff, Zap, Search, MoreVertical, Sparkles, Copy, Check, CheckCircle, Info, Paperclip, RefreshCw, CheckSquare, Square, MessageSquare, Globe, ExternalLink } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '@/src/contexts/AuthContext';
import NayaxaChart from './NayaxaChart';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Mermaid from './Mermaid';
import { NayaxaPreviewModal } from './NayaxaPreviewModal';

/** Animasi 4 titik bergerak untuk indikator task yang sedang dikerjakan. */
const FourDotsLoader = ({ className = 'text-slate-700 shrink-0' }: { className?: string }) => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
    <motion.circle cx="5.2" cy="5.2" r="1.75" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0 }} />
    <motion.circle cx="10.8" cy="5.2" r="1.75" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0.3 }} />
    <motion.circle cx="10.8" cy="10.8" r="1.75" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0.6 }} />
    <motion.circle cx="5.2" cy="10.8" r="1.75" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0.9 }} />
  </svg>
);

// --- CUSTOM NAYAXA LOGO ICON (Monogram N + Mini AI Bot Orb) ---
const NayaxaLogoIcon = ({
  size = 24,
  eyeColor = '#4F46E5',
  className = '',
}: {
  size?: number;
  eyeColor?: string;
  className?: string;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Monogram N */}
    <path
      d="M5.5 26.5V10.5C5.5 9.4 6.4 8.5 7.5 8.5C8.2 8.5 8.85 8.85 9.22 9.44L17.78 22.76C18.15 23.35 18.8 23.7 19.5 23.7C20.6 23.7 21.5 22.8 21.5 21.7V16.8"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Antena & Kepala Bot Mini di kanan atas N */}
    <line x1="23.5" y1="5.2" x2="23.5" y2="3.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="23.5" cy="2.6" r="1.1" fill="currentColor" />
    <rect x="17" y="5.2" width="13" height="9.4" rx="4.7" fill="currentColor" />
    {/* Mata Bot */}
    <circle cx="21.1" cy="9.9" r="1.25" fill={eyeColor} />
    <circle cx="25.9" cy="9.9" r="1.25" fill={eyeColor} />
  </svg>
);

/** Ikon kepala robot mini dari logo Nayaxa untuk indikator menulis jawaban. */
const NayaxaRobotHeadIcon = ({
  size = 15,
  eyeColor = '#ffffff',
  className = '',
}: {
  size?: number;
  eyeColor?: string;
  className?: string;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="15.5 0.5 16 15.5"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <line x1="23.5" y1="5.2" x2="23.5" y2="3.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="23.5" cy="2.6" r="1.1" fill="currentColor" />
    <rect x="17" y="5.2" width="13" height="9.4" rx="4.7" fill="currentColor" />
    <circle cx="21.1" cy="9.9" r="1.25" fill={eyeColor} />
    <circle cx="25.9" cy="9.9" r="1.25" fill={eyeColor} />
  </svg>
);

// --- SUB-COMPONENTS (MEMOIZED FOR PERFORMANCE) ---

const TableWithCopy = ({ children, onCopy }: { children: React.ReactNode, onCopy: (msg: string) => void }) => {
  const [copied, setCopied] = useState(false);
  const [exportedExcel, setExportedExcel] = useState(false);
  const tableRef = useRef<HTMLTableElement>(null);

  const handleExportExcel = async () => {
    if (!tableRef.current) return;
    try {
      const xlsxMod: any = await import('xlsx-js-style');
      const XLSX = xlsxMod.default || xlsxMod;

      const rowElements = Array.from(tableRef.current.querySelectorAll('tr'));
      if (rowElements.length === 0) return;

      const aoa: (string | number)[][] = [];
      const isHeaderRow: boolean[] = [];

      rowElements.forEach((row, rIdx) => {
        const thCells = Array.from(row.querySelectorAll('th'));
        const allCells = Array.from(row.querySelectorAll('th, td'));
        const hasTh = thCells.length > 0 && (rIdx === 0 || thCells.length === allCells.length);
        isHeaderRow.push(hasTh);

        const rowData = allCells.map((cell) => {
          const raw = (cell.textContent || '').replace(/\s+/g, ' ').trim();
          if (!hasTh && /^-?\d+(\.\d+)?$/.test(raw) && !/^0\d+/.test(raw)) {
            const num = Number(raw);
            if (Number.isFinite(num)) return num;
          }
          return raw;
        });
        aoa.push(rowData);
      });

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const colCount = Math.max(...aoa.map((r) => r.length), 1);

      const borderThin = {
        top: { style: 'thin', color: { rgb: 'CBD5E1' } },
        bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
        left: { style: 'thin', color: { rgb: 'CBD5E1' } },
        right: { style: 'thin', color: { rgb: 'CBD5E1' } },
      };

      const colWidths = Array.from({ length: colCount }, () => 12);

      aoa.forEach((row, rIdx) => {
        const header = isHeaderRow[rIdx];
        row.forEach((val, cIdx) => {
          const str = String(val ?? '');
          colWidths[cIdx] = Math.min(46, Math.max(colWidths[cIdx], str.length + 4));

          const cellAddress = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
          if (!ws[cellAddress]) ws[cellAddress] = { t: typeof val === 'number' ? 'n' : 's', v: val };

          const isNum = typeof val === 'number';
          ws[cellAddress].s = header
            ? {
                font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
                fill: { fgColor: { rgb: '1E3A5F' } },
                alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
                border: borderThin,
              }
            : {
                font: { name: 'Calibri', sz: 11, color: { rgb: '0F172A' } },
                fill: { fgColor: { rgb: rIdx % 2 === 1 ? 'FFFFFF' : 'F8FAFC' } },
                alignment: { horizontal: isNum ? 'right' : 'left', vertical: 'center', wrapText: true },
                border: borderThin,
              };
        });
      });

      ws['!cols'] = colWidths.map((wch) => ({ wch }));
      ws['!rows'] = aoa.map((row, rIdx) => {
        if (isHeaderRow[rIdx]) return { hpt: 28 };
        const maxLines = row.reduce((max: number, val, cIdx) => {
          const len = String(val ?? '').length;
          const w = Math.max(10, (colWidths[cIdx] || 14) - 2);
          return Math.max(max, Math.ceil(len / w));
        }, 1);
        return { hpt: Math.max(22, Math.min(120, Number(maxLines) * 16 + 8)) };
      });

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Data Tabel');
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      XLSX.writeFile(wb, `Tabel_Nayaxa_${stamp}.xlsx`);

      setExportedExcel(true);
      onCopy('Tabel berhasil diekspor ke Excel!');
      setTimeout(() => setExportedExcel(false), 2000);
    } catch (err) {
      console.error('Excel export error:', err);
      onCopy('Gagal mengekspor tabel ke Excel');
    }
  };

  const handleCopy = () => {
    if (!tableRef.current) return;
    
    // Get headers and rows
    const rows = Array.from(tableRef.current.querySelectorAll('tr'));
    
    // Create text/plain version (TSV)
    const plainText = rows.map(row => {
      const cells = Array.from(row.querySelectorAll('th, td'));
      return cells.map(cell => cell.textContent?.trim() || '').join('\t');
    }).join('\n');

    // Create text/html version for rich copy (retaining table structure)
    // We create a clean table for the clipboard with explicit styles for Word/Excel compatibility
    const htmlTable = `
      <style>
        table { border-collapse: collapse; width: 100%; border: 1px solid #e2e8f0; }
        th { background-color: #f1f5f9; font-weight: bold; border: 1px solid #e2e8f0; padding: 8px; text-align: left; }
        td { border: 1px solid #e2e8f0; padding: 8px; }
      </style>
      <table>
        ${tableRef.current.innerHTML}
      </table>
    `;

    try {
      const blobHtml = new Blob([htmlTable], { type: 'text/html' });
      const blobText = new Blob([plainText], { type: 'text/plain' });
      
      const data = [new ClipboardItem({ 
        'text/html': blobHtml, 
        'text/plain': blobText 
      })];
      
      navigator.clipboard.write(data).then(() => {
        setCopied(true);
        onCopy('Tabel disalin dengan properti lengkap!');
        setTimeout(() => setCopied(false), 2000);
      });
    } catch (err) {
      // Fallback for browsers that don't support ClipboardItem (rare now) or non-secure contexts
      navigator.clipboard.writeText(plainText);
      setCopied(true);
      onCopy('Tabel disalin (teks saja)');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="relative group/table my-4 border border-slate-200 rounded-xl overflow-hidden bg-white/70 backdrop-blur-md shadow-sm">
      <div className="absolute right-2 top-2 z-10 flex items-center gap-1.5">
        <button
          onClick={handleExportExcel}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200 hover:bg-emerald-100 transition-all font-bold text-[10px] shadow-sm active:scale-95"
          title="Unduh tabel ini sebagai file Excel (.xlsx)"
        >
          {exportedExcel ? <Check size={12} className="text-emerald-600" /> : <FileSpreadsheet size={12} />}
          {exportedExcel ? 'Diunduh' : 'Excel'}
        </button>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200 hover:bg-indigo-100 transition-all font-bold text-[10px] shadow-sm active:scale-95"
          title="Salin tabel ini"
        >
          {copied ? <Check size={12} className="text-green-600" /> : <Copy size={12} />}
          {copied ? 'Tersalin' : 'Salin'}
        </button>
      </div>
      <div className="overflow-x-auto p-1 pt-12">
        <table ref={tableRef} className="w-full text-[14px] border-collapse">
          {children}
        </table>
      </div>
    </div>
  );
};

const NayaxaMarkdownRenderer = React.memo(({ text, onCopy, onPreview }: { text: string, onCopy: (msg: string) => void, onPreview: (url: string, name: string, readOnly?: boolean) => void }) => {
  if (!text) return null;
    const safeText = typeof text === 'string' ? text : String(text || '');
    return (
      <div className="nayaxa-markdown">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            a({ node, children, ...props }: any) {
              try {
                const linkUrl = props.href || '';
                let finalUrl = linkUrl;

                // --- UNIVERSAL PATH ALIGNMENT (v4.5.5) ---
                const backendUrl = NAYAXA_API_URL.replace(/\/+$/, '');
                const nayaxaOrigin = (() => {
                    try {
                        return new URL(backendUrl, window.location.origin).origin;
                    } catch {
                        return window.location.origin;
                    }
                })();

                // Case 1: Relative Path (e.g. /export/file.docx, /uploads/file.pdf, /api/nayaxa/export/file.docx)
                if (finalUrl.startsWith('/api/nayaxa/')) {
                    finalUrl = `${nayaxaOrigin}${finalUrl}`;
                } else if (finalUrl.startsWith('/api/') || finalUrl.startsWith('/uploads/') || finalUrl.startsWith('/outputs/') || finalUrl.startsWith('/export/')) {
                    finalUrl = `${backendUrl}${finalUrl}`;
                }
                
                // Case 2: Absolute Path (check if it's an internal resource)
                else if (finalUrl.startsWith('http')) {
                    try {
                        const urlObj = new URL(finalUrl);
                        if (urlObj.pathname.includes('/uploads/') || urlObj.pathname.includes('/outputs/') || urlObj.pathname.includes('/export/')) {
                            const cleanPath = urlObj.pathname.replace(/^\/api\/nayaxa/, '');
                            finalUrl = `${backendUrl}${cleanPath}${urlObj.search}`;
                        }
                    } catch (e) {
                        console.error('URL Parsing Error:', e);
                    }
                }
                
                // Final Check: Fallback for localhost/127.0.0.1 string replacements
                if (finalUrl.includes('localhost') || finalUrl.includes('127.0.0.1')) {
                    finalUrl = finalUrl.replace(/https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/, backendUrl);
                }

                // Determine if it's a doc for preview
                const isDoc = /\.(pdf|docx|pptx|png|jpg|jpeg|webp|xlsx|xls)$/i.test(finalUrl);
                const isDownload = finalUrl.includes('/uploads/exports/') || finalUrl.includes('/export/') || finalUrl.includes('/outputs/') || finalUrl.includes('/uploads/dashboard/');
                const isExport = finalUrl.includes('/uploads/exports/') || finalUrl.includes('/outputs/') || finalUrl.includes('/export/') || finalUrl.includes('/uploads/dashboard/');
                
                const extension = finalUrl.split('.').pop()?.toLowerCase() || '';
                let fileColorClass = 'bg-indigo-50 border-indigo-200 text-blue-600 hover:bg-indigo-100'; // Default
                
                if (isDownload) {
                  if (extension === 'pdf') fileColorClass = 'bg-red-50 border-red-200 text-red-600 hover:bg-red-100';
                  else if (extension === 'xlsx' || extension === 'xls' || extension === 'csv') fileColorClass = 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100';
                  else if (extension === 'pptx') fileColorClass = 'bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100';
                  else if (extension === 'docx' || extension === 'doc') fileColorClass = 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100';
                }

                // Ekstrak teks label dari Markdown children secara aman
                const extractLinkText = (nodes: any): string => {
                  if (!nodes) return '';
                  if (typeof nodes === 'string' || typeof nodes === 'number') return String(nodes);
                  if (Array.isArray(nodes)) return nodes.map(extractLinkText).join('');
                  if (nodes.props && nodes.props.children) return extractLinkText(nodes.props.children);
                  return '';
                };
                const rawLabel = extractLinkText(children).trim();

                // Jika link eksternal web (bukan file unduhan/dokumen internal), tampilkan sebagai pill sumber yang rapi
                if (!isDownload && !isDoc && finalUrl.startsWith('http')) {
                  let domainLabel = '';
                  try {
                    domainLabel = new URL(finalUrl).hostname.replace(/^www\./, '');
                  } catch {
                    domainLabel = finalUrl;
                  }
                  const isDotOnly = !rawLabel || rawLabel === '●' || rawLabel === '•' || rawLabel === '.';
                  const displayLabel = isDotOnly ? (props.title || domainLabel) : rawLabel;

                  return (
                    <a
                      {...props}
                      href={finalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={props.title || finalUrl}
                      className="inline-flex items-center gap-1.5 my-1 mr-1.5 px-2.5 py-1 rounded-full border border-indigo-200/80 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100 hover:border-indigo-300 transition-all text-xs font-medium no-underline shadow-2xs max-w-[260px]"
                    >
                      <Globe size={12} className="text-indigo-500 shrink-0" />
                      <span className="truncate">{displayLabel}</span>
                      <ExternalLink size={10} className="text-indigo-400 shrink-0 opacity-75" />
                    </a>
                  );
                }

                return (
                  <a 
                    {...props}
                    href={finalUrl}
                    target="_blank" 
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (isDoc) {
                        e.preventDefault();
                        const urlFileName = finalUrl.split('/').pop()?.split('?')[0] || '';
                        let previewName = rawLabel || urlFileName;

                        const hasExt = /\.[a-z0-9]+$/i.test(previewName);
                        if (!hasExt) {
                          const ext = urlFileName.split('.').pop();
                          if (ext && ext !== urlFileName) {
                            previewName = `${previewName}.${ext}`;
                          }
                        }
                        previewName = previewName.replace(/^\d{10,}-/, '');
                        onPreview(finalUrl, previewName, !isExport);
                      }
                    }}
                    className={`inline-flex items-center gap-2 my-2 p-3 px-4 rounded-xl border transition-all max-w-full break-all shadow-sm no-underline font-bold ${
                      isDownload ? fileColorClass : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {isDownload ? <FileArchive size={16} className="shrink-0" /> : <FileText size={16} className="shrink-0 text-indigo-500" />}
                    <span className="truncate max-w-[160px] sm:max-w-[320px]">{children}</span>
                  </a>
                );
              } catch (e) { return <a {...props}>{children}</a>; }
            },
            code({ node, inline, className, children, ...props }: any) {
              try {
                const match = /language-(\w+)/.exec(className || '');
                const lang = match ? match[1] : '';
                const value = String(children).replace(/\n$/, '');
                if (!inline && lang === 'mermaid') {
                  return (
                    <React.Suspense fallback={<div className="p-4 bg-slate-50 rounded-lg animate-pulse">Memuat diagram...</div>}>
                      <Mermaid chart={value} onCopy={() => onCopy('Bagan Mermaid berhasil disalin!')} />
                    </React.Suspense>
                  );
                }
                return <code className={className} {...props}>{children}</code>;
              } catch (e) { return <code className={className} {...props}>{children}</code>; }
            },
            table({ children }) {
              return <TableWithCopy onCopy={onCopy}>{children}</TableWithCopy>;
            }
          }}
        >
          {safeText}
        </ReactMarkdown>
      </div>
    );
});

const STATIC_ACTION_LABELS: Record<string, string> = {
  'Buatkan Ringkasan+Notulen': 'Ringkasan+Notulen',
  'Buatkan Ringkasan+Notulen+Word': 'Ringkasan+Notulen+Word',
  'notulen+word': 'Notulen+Word',
};

const resolveActionLabel = (actionVal: string, widgetPrompts: any[] = []): string => {
  const val = (actionVal || '').trim();
  if (!val) return '';
  const match = widgetPrompts.find((wp: any) => (wp?.prompt || '').trim() === val || (wp?.label || '').trim() === val);
  if (match?.label) return String(match.label).trim();
  if (STATIC_ACTION_LABELS[val]) return STATIC_ACTION_LABELS[val];
  return val;
};

const MessageItem = React.memo(({ msg, idx, isLocationEnabled, handleEnableGPS, setMessages, onCopy, handleSend, onPreview, isExportMode, isChecked, onCheckToggle, aiName = 'Nayaxa', widgetPrompts = [] }: any) => {
  const [convertingFmt, setConvertingFmt] = useState<'word' | 'pdf' | null>(null);
  const [copiedAnswer, setCopiedAnswer] = useState(false);
  const topSentinelRef = useRef<HTMLDivElement | null>(null);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const [isTopVisible, setIsTopVisible] = useState(true);
  const [isBottomVisible, setIsBottomVisible] = useState(true);

  const isAssistantMsg = msg?.role === 'assistant' || msg?.role === 'model';

  useEffect(() => {
    if (!msg || !isAssistantMsg || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === topSentinelRef.current) {
            setIsTopVisible(entry.isIntersecting);
          } else if (entry.target === bottomSentinelRef.current) {
            setIsBottomVisible(entry.isIntersecting);
          }
        }
      },
      { threshold: 0.1 }
    );
    if (topSentinelRef.current) observer.observe(topSentinelRef.current);
    if (bottomSentinelRef.current) observer.observe(bottomSentinelRef.current);
    return () => observer.disconnect();
  }, [msg]);

  if (!msg) return null;

  const handleConvertAnswer = async (fmt: 'word' | 'pdf') => {
    if (convertingFmt || !cleanText) return;
    setConvertingFmt(fmt);
    try {
      const res = await api.nayaxa.exportSelected([cleanText], `Jawaban_${aiName}`, fmt);
      if (res?.success && res.download_url) {
        const finalUrl = res.download_url.startsWith('http')
          ? res.download_url
          : `${NAYAXA_API_URL}${res.download_url}`;
        const link = document.createElement('a');
        link.href = finalUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.download = res.filename || `Jawaban_${aiName}.${fmt === 'pdf' ? 'pdf' : 'docx'}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        onCopy?.(`Berhasil dikonversi ke ${fmt === 'pdf' ? 'PDF' : 'Word'}!`);
      } else {
        onCopy?.(res?.error || `Gagal mengonversi ke ${fmt === 'pdf' ? 'PDF' : 'Word'}`);
      }
    } catch {
      onCopy?.(`Gagal mengonversi ke ${fmt === 'pdf' ? 'PDF' : 'Word'}`);
    } finally {
      setConvertingFmt(null);
    }
  };

  const markdownToWordHtml = (md: string): string => {
    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const formatInline = (s: string) => {
      let out = escapeHtml(s)
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
        .replace(/`([^`]+)`/g, '$1');
      out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return out;
    };

    const lines = md
      .replace(/\[NAYAXA_CHART\][\s\S]*?\[\/NAYAXA_CHART\]/g, '\n[Grafik]\n')
      .split(/\r?\n/);

    const htmlParts: string[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i].trim();
      if (!line || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
        i++;
        continue;
      }

      // Tabel Markdown
      if (line.startsWith('|')) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          tableLines.push(lines[i].trim());
          i++;
        }
        const rows = tableLines
          .map((r) => r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()))
          .filter((cells) => !cells.every((c) => /^:?-{2,}:?$/.test(c)));

        if (rows.length > 0) {
          htmlParts.push('<table style="border-collapse:collapse;width:100%;margin:8px 0;font-family:Arial,sans-serif;font-size:11pt;color:#000000;">');
          rows.forEach((cells, rIdx) => {
            const tag = rIdx === 0 ? 'th' : 'td';
            const align = rIdx === 0 ? 'center' : 'left';
            const weight = rIdx === 0 ? 'bold' : 'normal';
            htmlParts.push('<tr>');
            cells.forEach((cell) => {
              htmlParts.push(
                `<${tag} style="border:1px solid #000000;padding:6px 8px;text-align:${align};font-weight:${weight};vertical-align:top;color:#000000;">${formatInline(cell)}</${tag}>`
              );
            });
            htmlParts.push('</tr>');
          });
          htmlParts.push('</table>');
        }
        continue;
      }

      // Bullet list
      if (/^[-*•]\s+/.test(line)) {
        htmlParts.push('<ul style="margin:4px 0 8px 20px;padding:0;font-family:Arial,sans-serif;font-size:11pt;color:#000000;">');
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          const item = lines[i].trim().replace(/^[-*•]\s+/, '');
          htmlParts.push(`<li style="margin:2px 0;">${formatInline(item)}</li>`);
          i++;
        }
        htmlParts.push('</ul>');
        continue;
      }

      // Numbered list
      if (/^\d+\.\s+/.test(line)) {
        htmlParts.push('<ol style="margin:4px 0 8px 20px;padding:0;font-family:Arial,sans-serif;font-size:11pt;color:#000000;">');
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          const item = lines[i].trim().replace(/^\d+\.\s+/, '');
          htmlParts.push(`<li style="margin:2px 0;">${formatInline(item)}</li>`);
          i++;
        }
        htmlParts.push('</ol>');
        continue;
      }

      // Headings
      if (line.startsWith('# ')) {
        htmlParts.push(`<h1 style="font-family:Arial,sans-serif;font-size:14pt;font-weight:bold;color:#000000;margin:10px 0 6px 0;">${formatInline(line.slice(2))}</h1>`);
      } else if (line.startsWith('## ')) {
        htmlParts.push(`<h2 style="font-family:Arial,sans-serif;font-size:13pt;font-weight:bold;color:#000000;margin:10px 0 6px 0;">${formatInline(line.slice(3))}</h2>`);
      } else if (/^#{3,4}\s+/.test(line)) {
        htmlParts.push(`<h3 style="font-family:Arial,sans-serif;font-size:11.5pt;font-weight:bold;color:#000000;margin:8px 0 4px 0;">${formatInline(line.replace(/^#{3,4}\s+/, ''))}</h3>`);
      } else {
        htmlParts.push(`<p style="font-family:Arial,sans-serif;font-size:11pt;line-height:1.5;color:#000000;margin:0 0 6px 0;">${formatInline(line)}</p>`);
      }
      i++;
    }

    return `<div style="font-family:Arial,sans-serif;font-size:11pt;color:#000000;">${htmlParts.join('')}</div>`;
  };

  const handleCopyAnswer = async () => {
    if (!cleanText) return;
    const plainClean = cleanText
      .replace(/\[NAYAXA_CHART\][\s\S]*?\[\/NAYAXA_CHART\]/g, '[Grafik]')
      .replace(/^(-{3,}|\*{3,}|_{3,})$/gm, '')
      .replace(/^#{1,4}\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
      .trim();
    const htmlContent = markdownToWordHtml(cleanText);
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([htmlContent], { type: 'text/html' }),
            'text/plain': new Blob([plainClean], { type: 'text/plain' }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(plainClean);
      }
      setCopiedAnswer(true);
      onCopy?.('Jawaban berhasil disalin (siap paste rapi ke Word)!');
      setTimeout(() => setCopiedAnswer(false), 2000);
    } catch {
      try {
        await navigator.clipboard.writeText(plainClean);
        setCopiedAnswer(true);
        onCopy?.('Jawaban disalin!');
        setTimeout(() => setCopiedAnswer(false), 2000);
      } catch {
        onCopy?.('Gagal menyalin jawaban');
      }
    }
  };

  // Defensive check: ensure text is a string
  const rawText = typeof msg.text === 'string' 
    ? msg.text 
    : (typeof msg.text === 'object' && msg.text !== null ? (msg.text.text || JSON.stringify(msg.text)) : String(msg.text || ''));
    
  const hasPdfAction = rawText.includes('[ACTION:NAVIGATE_LAPORAN_PDF]');
  const hasProposalAction = rawText.includes('[PROPOSAL_ACTION:kerjakan]');
  
  const fileActionMatches = Array.from(rawText.matchAll(/\[FILE:\s*([\s\S]*?)\s*->\s*ACTION:\s*([\s\S]*?)\]/gi));
  let cleanText = rawText
    .replace(/\[FILE:[\s\S]*?ACTION:[\s\S]*?\]/gi, '')
    .replace('[ACTION:NAVIGATE_LAPORAN_PDF]', '')
    .replace('[PROPOSAL_ACTION:kerjakan]', '')
    .replace('[ACTION:REQUEST_LOCATION]', '')
    .trim();

  if (msg.role === 'user' && !cleanText) {
    if (fileActionMatches.length > 0) {
      const uniqueLabels = Array.from(new Set(fileActionMatches.map(m => resolveActionLabel(m[2] || '', widgetPrompts)).filter(Boolean)));
      cleanText = uniqueLabels.join(', ') || '*(Mengirimkan lampiran)*';
    } else {
      cleanText = '*(Mengirimkan lampiran)*';
    }
  }

  const showConvertBar = isAssistantMsg && !isExportMode && cleanText.length > 0 && !cleanText.startsWith('Error:') && !cleanText.includes('sedang sibuk, silakan coba');

  const renderConvertButtons = (pos: 'top' | 'bottom') => (
    <div className={`${pos === 'top' ? 'mb-2.5 pb-2 border-b' : 'mt-2.5 pt-2 border-t'} border-slate-100 flex items-center justify-end gap-1.5`}>
      <button
        type="button"
        onClick={handleCopyAnswer}
        title="Salin jawaban ini"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-slate-50 text-slate-600 border border-slate-200/80 hover:bg-slate-100 transition-colors"
      >
        {copiedAnswer ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
        {copiedAnswer ? 'Tersalin' : 'Copy'}
      </button>
      <button
        type="button"
        onClick={() => handleConvertAnswer('word')}
        disabled={convertingFmt !== null}
        title="Convert jawaban ini menjadi file Word (.docx)"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-blue-50/80 text-blue-700 border border-blue-200/70 hover:bg-blue-100 transition-colors disabled:opacity-50"
      >
        {convertingFmt === 'word' ? <RefreshCw size={11} className="animate-spin" /> : <FileText size={11} />}
        Word
      </button>
      <button
        type="button"
        onClick={() => handleConvertAnswer('pdf')}
        disabled={convertingFmt !== null}
        title="Convert jawaban ini menjadi file PDF (.pdf)"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-red-50/80 text-red-600 border border-red-200/70 hover:bg-red-100 transition-colors disabled:opacity-50"
      >
        {convertingFmt === 'pdf' ? <RefreshCw size={11} className="animate-spin" /> : <FileArchive size={11} />}
        PDF
      </button>
    </div>
  );

  return (
    <motion.div 
      key={idx} 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} w-full`}
    >
      <div className={`max-w-[90%] rounded-2xl p-4 px-5 text-[16px] relative ${
        msg.role === 'user' 
          ? 'bg-indigo-600 text-white rounded-tr-sm shadow-md shadow-indigo-200' 
          : 'bg-white text-black border border-slate-100 shadow-sm rounded-tl-sm'
      }`}>
        {isExportMode && (
          <button 
            type="button" 
            onClick={(e) => {
              e.stopPropagation();
              onCheckToggle(idx);
            }}
            className={`absolute -top-2 -right-2 p-1.5 rounded-xl transition-all shadow-lg z-20 ${
              isChecked 
                ? 'bg-indigo-600 text-white border-2 border-white scale-110' 
                : 'bg-white text-slate-400 border border-slate-200 hover:text-indigo-600 hover:scale-105'
            }`}
            title="Pilih pesan untuk diekspor"
          >
            {isChecked ? <CheckSquare size={18} className="stroke-[3px]" /> : <Square size={18} />}
          </button>
        )}
        <div ref={topSentinelRef} className="h-px w-full pointer-events-none" />
        {showConvertBar && renderConvertButtons('top')}
        {/* Historical Thoughts */}
        {msg.role === 'assistant' && msg.thought && (
            <div className="mb-4 border-b border-slate-100 pb-3">
                <details className="group">
                    <summary className="list-none cursor-pointer flex items-center gap-2 text-[11px] font-bold text-slate-400 hover:text-indigo-600 transition-colors">
                        <span className="p-1 bg-slate-50 rounded-full group-open:rotate-180 transition-transform">
                            <ChevronDown size={10} />
                        </span>
                        Thought {msg.thinkTime ? `for ${msg.thinkTime} seconds` : 'process'}
                    </summary>
                    <div className="mt-3 space-y-2.5 pl-4 border-l-2 border-slate-100">
                        <div className="text-[11px] text-slate-400 italic bg-slate-50/50 p-2.5 rounded-xl border border-slate-100/50 leading-relaxed">
                            {msg.thought}
                        </div>
                    </div>
                </details>
            </div>
        )}
        {msg.files && msg.files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {msg.files.map((file: any, fidx: number) => (
              <div key={fidx} className={file.type?.startsWith('image/') ? 'w-20 h-20 shrink-0' : 'min-w-[120px] max-w-[180px] flex-1'}>
                {file.type?.startsWith('image/') ? (
                  <img src={file.url!} alt="Attachment" className="w-full h-full object-cover rounded-lg border shadow-sm" />
                ) : (
                  <div className={`border p-2 rounded-lg flex items-center gap-2 h-full overflow-hidden ${
                    file.name?.toLowerCase().endsWith('.pdf') ? 'bg-red-50 border-red-100 text-red-600' :
                    file.name?.toLowerCase().endsWith('.xlsx') || file.name?.toLowerCase().endsWith('.xls') || file.name?.toLowerCase().endsWith('.csv') ? 'bg-emerald-50 border-emerald-100 text-emerald-600' :
                    file.name?.toLowerCase().endsWith('.pptx') ? 'bg-orange-50 border-orange-100 text-orange-600' :
                    file.name?.toLowerCase().endsWith('.docx') || file.name?.toLowerCase().endsWith('.doc') ? 'bg-blue-50 border-blue-100 text-blue-600' :
                    'bg-slate-50 border-slate-200 text-slate-600'
                  }`}>
                    <FileArchive size={14} className="shrink-0" />
                    <span className="text-[9px] font-bold truncate flex-1">{file.name}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="whitespace-pre-wrap leading-relaxed break-words overflow-hidden">
          {(() => {
            const CHART_REGEX = /\[NAYAXA_CHART\](.*?)\[\/NAYAXA_CHART\]/gs;
            const parts = [];
            let lastIndex = 0;
            let match;

            while ((match = CHART_REGEX.exec(cleanText)) !== null) {
              if (match.index > lastIndex) {
                parts.push(<NayaxaMarkdownRenderer key={`text-${lastIndex}`} text={cleanText.substring(lastIndex, match.index)} onCopy={onCopy} onPreview={onPreview} />);
              }
              try {
                let rawSpec = match[1].trim();
                if (rawSpec.startsWith('```')) rawSpec = rawSpec.replace(/^```(json)?\n?/, '').replace(/\n?```$/, '').trim();
                let chartSpec;
                try { chartSpec = JSON.parse(atob(rawSpec)); } catch { chartSpec = JSON.parse(rawSpec); }
                parts.push(<NayaxaChart key={`chart-${match.index}`} spec={chartSpec} />);
              } catch (e) {
                parts.push(<span key={`error-${match.index}`} className="text-red-500 text-xs">[Kesalahan Grafik]</span>);
              }
              lastIndex = CHART_REGEX.lastIndex;
            }

            if (lastIndex < cleanText.length) {
              parts.push(<NayaxaMarkdownRenderer key={`text-${lastIndex}`} text={cleanText.substring(lastIndex)} onCopy={onCopy} onPreview={onPreview} />);
            }

            return parts.length > 0 ? parts : <NayaxaMarkdownRenderer text={cleanText} onCopy={onCopy} onPreview={onPreview} />;
          })()}
        </div>

        {msg.role === 'assistant' && hasPdfAction && (
          <button onClick={() => window.location.href = '/?page=kegiatan-per-orang'} className="mt-3 flex items-center justify-center w-full py-2 gap-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-xl transition-colors border border-indigo-200/60 transition-all active:scale-95">
            <FileText size={16} /> Halaman Cetak PDF Laporan
          </button>
        )}

        {msg.role === 'assistant' && msg.text?.includes('[ACTION:REQUEST_LOCATION]') && !isLocationEnabled && (
          <div className="mt-4 p-4 bg-indigo-50 border border-indigo-200 rounded-2xl flex flex-col gap-3">
            <div className="flex items-center gap-2 text-indigo-700 font-bold text-xs"><Sparkles size={16} /> Aktifkan GPS Sementara?</div>
            <p className="text-[11px] text-slate-600 leading-normal">{aiName} ingin mengakses lokasi Anda untuk memberikan rekomendasi yang paling akurat di sekitar Anda. GPS akan aktif selama 5 menit.</p>
            <div className="flex gap-2">
              <button onClick={handleEnableGPS} className="flex-1 py-2 bg-indigo-600 text-white text-[11px] font-bold rounded-xl hover:bg-indigo-700 transition-colors shadow-sm">Izinkan (5 Menit)</button>
              <button onClick={() => setMessages((prev: any) => [...prev, { role: 'assistant', text: 'Baik, saya akan memberikan informasi umum saja tanpa data lokasi.' }])} className="flex-1 py-2 bg-white text-slate-500 text-[11px] font-bold rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors">Tidak</button>
            </div>
          </div>
        )}

        {showConvertBar && !(isTopVisible && isBottomVisible) && renderConvertButtons('bottom')}
        <div ref={bottomSentinelRef} className="h-px w-full pointer-events-none" />

        {msg.role === 'assistant' && hasProposalAction && (
          <div className="mt-4 p-3 bg-white border border-indigo-100 rounded-xl shadow-sm flex flex-col gap-3 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500"></div>
            <div className="pl-2">
              <div className="flex items-center gap-2 text-indigo-700 font-bold text-xs mb-1">
                <CheckCircle size={14} className="text-indigo-500" /> Konfirmasi Tindakan
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed mb-3">
                Apakah Anda mengizinkan {aiName} untuk mengeksekusi rencana modifikasi ini?
              </p>
              <div className="flex gap-2">
                <button 
                  onClick={() => handleSend(null, "kerjakan")} 
                  className="flex-1 py-1.5 bg-indigo-600 text-white text-[11px] font-bold rounded-lg hover:bg-indigo-700 transition-colors shadow-sm active:scale-95"
                >
                  Izinkan & Kerjakan
                </button>
                <button 
                  onClick={() => handleSend(null, "Tolak dan batalkan rencana ini.")} 
                  className="flex-1 py-1.5 bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold rounded-lg hover:bg-slate-200 transition-colors active:scale-95"
                >
                  Tolak
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
});

const parseSafeDate = (val: any) => {
  if (!val) return null;
  const d = new Date(typeof val === 'string' && /^\d+$/.test(val) ? Number(val) : val);
  return isNaN(d.getTime()) ? null : d;
};

// --- MAIN COMPONENT ---

interface NayaxaAssistantProps {
  mode?: 'nayaxa' | 'bapperida';
}

export default function NayaxaAssistant({ mode }: NayaxaAssistantProps = {}) {
  const { user } = useAuth();
  const isBapperida = user?.role === 'admin' || 
                      user?.role === 'bapperida' || 
                      user?.role === 'pimpinan' ||
                      user?.tipe_user_id === 1 ||
                      user?.instansi_nama?.toLowerCase().includes('badan perencanaan') || 
                      user?.instansi_singkatan?.toLowerCase() === 'bapperida';

  const isNayaxaSite = typeof window !== 'undefined' && window.location.hostname.includes('nayaxa.my.id');
  const activeMode = mode || 'nayaxa';
  const isNayaxa = true;
  const aiName = 'Nayaxa';
  const aiRole = isNayaxaSite ? 'Asisten AI Cerdas Anda' : 'Asisten AI Bapperida';

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [insights, setInsights] = useState<any>(null);
  const [summary, setSummary] = useState('');
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [messages, setMessages] = useState<any[]>([
    { 
      role: 'assistant', 
      text: `Halo **${user?.nama_lengkap || 'Bapak/Ibu'}**, saya **Nayaxa**, Asisten AI Bapperida yang siap membantu Anda dengan data, analisis, dan administrasi. Apa yang bisa saya bantu hari ini?`
    }
  ]);
  const [inputVal, setInputVal] = useState('');
  const inputValRef = useRef('');
  const [isTyping, setIsTyping] = useState(false);
  const isTypingRef = useRef(false);
  const [selectedFiles, setSelectedFiles] = useState<any[]>([]);
  const selectedFilesRef = useRef<any[]>([]);
const [isDragging, setIsDragging] = useState(false);
  const hasDraggedNayaxaBtnRef = useRef(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<{ url: string, name: string, readOnly?: boolean } | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedSessions, setSelectedSessions] = useState<Set<string>>(new Set());
  const [isExportMode, setIsExportMode] = useState(false);
  const [checkedMessages, setCheckedMessages] = useState<Set<number>>(new Set());
  const [exportingWord, setExportingWord] = useState(false);
  const [showExportList, setShowExportList] = useState(false);
  const abortFuncRef = useRef<(() => void) | null>(null);
  const [thinkingBrain, setThinkingBrain] = useState<string | null>(null);
  const [lastBrainUsed, setLastBrainUsed] = useState<string | null>(null);
  const [isLocationEnabled, setIsLocationEnabled] = useState(false);
  const [coords, setCoords] = useState<{ lat: number, lng: number } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [width, setWidth] = useState(() => Number(localStorage.getItem('nayaxa_width')) || 400);
  const [height, setHeight] = useState(() => Number(localStorage.getItem('nayaxa_height')) || 580);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [resizingDir, setResizingDir] = useState<'w' | 'n' | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const isAtBottomRef = useRef(true); // Ref copy to break Effect loops
  const isUserTypingRef = useRef(false); // Suppresses scroll button during typing
  const scrollDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isAwakening, setIsAwakening] = useState(false);
  const [currentSteps, setCurrentSteps] = useState<any[]>([]);
  const currentStepsRef = useRef<any[]>([]);
  const [thought, setThought] = useState('');
  const thoughtRef = useRef('');
  const [currentResponse, setCurrentResponse] = useState('');
  const [showThought, setShowThought] = useState(false);
  const [startTime, setStartTime] = useState<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const [thinkTime, setThinkTime] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const [widgetPrompts, setWidgetPrompts] = useState<{ label: string, prompt: string }[]>([]);

  useEffect(() => {
    api.pengaturan.getWidgetPrompts().then(res => {
      if (res && res.success) {
        setWidgetPrompts(res.data || []);
      }
    }).catch(err => console.error(err));
  }, []);

  // --- Mobile Keyboard & Viewport Sizing Hooks ---
  const [viewportHeight, setViewportHeight] = useState(typeof window !== 'undefined' ? window.innerHeight : 800);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      if (window.visualViewport) {
        setViewportHeight(window.visualViewport.height);
        // Calculate the difference between visual layout and physical layout (keyboard size)
        const offset = window.innerHeight - window.visualViewport.height;
        setKeyboardOffset(offset > 0 ? offset : 0);
      } else {
        setViewportHeight(window.innerHeight);
        setKeyboardOffset(0);
      }
    };

    window.visualViewport?.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('scroll', handleResize);
    window.addEventListener('resize', handleResize);

    // Initial check
    handleResize();

    return () => {
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('scroll', handleResize);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const showLocalToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  }, []);
  
  // --- Custom Pull-to-Dismiss Gesture for Quick Close ---
  const [pullOffset, setPullOffset] = useState(0);
  const touchStartYRef = useRef<number | null>(null);

  const handleTouchStartScroll = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    if (target.scrollTop === 0) {
      touchStartYRef.current = e.touches[0].clientY;
    }
  }, []);

  const handleTouchMoveScroll = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const currentY = e.touches[0].clientY;
    const diffY = currentY - touchStartYRef.current;
    if (diffY > 0) {
      const offset = Math.min(80, Math.pow(diffY, 0.85));
      setPullOffset(offset);
    }
  }, []);

  const handleTouchEndScroll = useCallback(() => {
    if (touchStartYRef.current !== null) {
      if (pullOffset >= 55) {
        setIsOpen(false);
        showLocalToast("Asisten ditutup.");
      }
      setPullOffset(0);
      touchStartYRef.current = null;
    }
  }, [pullOffset, showLocalToast]);


  // Timer for "Thought for X seconds"
  useEffect(() => {
    let interval: any;
    if (isTyping && startTime) {
      interval = setInterval(() => {
        setThinkTime(Math.round((Date.now() - startTime) / 1000));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTyping, startTime]);

  // Responsive: Cap width and height by current viewport
  useEffect(() => {
    const handleResize = () => {
      const maxW = window.innerWidth - 32;
      const maxH = window.innerHeight - 80;
      if (width > maxW) setWidth(Math.max(300, maxW));
      if (height > maxH) setHeight(Math.max(400, maxH));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [width, height]);



  const handlePreview = useCallback((url: string, name: string, readOnly: boolean = false) => {
    setPreviewFile({ url, name, readOnly });
  }, []);

  const sessionIdRef = useRef<string | null>(null);
  useEffect(() => { sessionIdRef.current = sessionId; }, [sessionId]);

  const activeRegionRef = useRef<string>('Kabupaten Bogor, Provinsi Jawa Barat');
  useEffect(() => {
    if (isNayaxaSite || !isOpen) return;
    api.wilayah.getActiveRegion().then((res: any) => {
      if (res?.success && res?.data?.kota_kabupaten_nama) {
        const prov = res.data.provinsi_nama ? `, Provinsi ${res.data.provinsi_nama}` : '';
        activeRegionRef.current = `${res.data.kota_kabupaten_nama}${prov}`;
      }
    }).catch(() => {});
  }, [isOpen, isNayaxaSite]);

  const fetchInsights = async () => {
    if (isNayaxaSite) return; // Completely decoupled from dashboard
    setLoadingInsights(true);
    try {
      const res = await api.nayaxa.getDashboardInsights({ instansi_id: user?.instansi_id, profil_id: user?.profil_pegawai_id });
      if (res.success) {
        setInsights(res.data.insights);
        const rawSummary = res.data.nayaxa_summary || '';
        setSummary(rawSummary);
      }
    } catch (err) { console.error(err); }
    finally { setLoadingInsights(false); }
  };

  const fetchProactiveInsight = useCallback(async () => {
    if (isNayaxaSite) return; // Completely decoupled from dashboard
    if (!sessionId && messages.length <= 1) { // Only for new/empty sessions
      setIsAwakening(true);
      try {
        const res = await api.nayaxa.getProactiveInsight({ 
          current_page: window.location.search || 'dashboard',
          instansi_id: user?.instansi_id 
        });
        
        if (res.success && res.insight) {
          const cleanInsight = res.insight;
          let finalText = cleanInsight;
          if (!cleanInsight.toLowerCase().startsWith('selamat') && !cleanInsight.toLowerCase().startsWith('halo')) {
            const greetingPrefix = `Halo **${user?.nama_lengkap || 'Bapak/Ibu'}**, saya **Nayaxa**.`;
            finalText = `${greetingPrefix} ${cleanInsight}`;
          }

          setMessages([
            { 
              role: 'assistant', 
              text: finalText,
              isProactive: true
            }
          ]);
        }
      } catch (err) { console.error('Proactive Error:', err); }
      finally { setIsAwakening(false); }
    }
  }, [sessionId, messages.length, user, isNayaxaSite]);

  const fetchSessions = useCallback(async () => {
    if (isNayaxaSite || !user?.id) return; // Decoupled on nayaxa.my.id
    try {
      const res = await api.nayaxa.getSessions(user.id);
      if (res.success) {
        const rawSessions = res.sessions || [];
        const validSessions = rawSessions.filter((s: any) => {
          if (s.is_pinned) return true;
          const d = parseSafeDate(s.last_msg);
          if (!d) return true;
          return (Date.now() - d.getTime()) <= 3 * 24 * 60 * 60 * 1000;
        });
        setSessions(validSessions);
      }
    } catch (err) { console.error(err); }
  }, [user, isNayaxaSite]);

  const loadSession = useCallback(async (sid: string) => {
    try {
      setLoadingInsights(true);
      const res = await api.nayaxa.getHistoryBySession(sid);
      if (res.success) {
        setMessages(res.history.map((h: any) => ({ 
          role: h.role === 'model' ? 'assistant' : h.role, 
          text: h.content, 
          brainUsed: h.brain_used, 
          created_at: h.created_at 
        })));
        setSessionId(sid);
        setShowHistory(false);
        setTimeout(() => inputRef.current?.focus(), 100);
      }
    } catch (err) { console.error(err); }
    finally { setLoadingInsights(false); }
  }, []);

  const startNewChat = useCallback(() => {
    setMessages([{ 
      role: 'assistant', 
      text: `Halo **${user?.nama_lengkap || 'Bapak/Ibu'}**, saya **Nayaxa**. Senang melihat Anda kembali. Ada yang ingin Anda diskusikan atau tanyakan?`
    }]);
    setSessionId(null);
    setShowHistory(false);
    fetchProactiveInsight(); // Try to get proactive greeting for new chat
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [fetchProactiveInsight, user?.nama_lengkap]);

  // Function to delete session
  const handleDeleteSession = useCallback(async (e: React.MouseEvent, sid: string) => {
    e.stopPropagation();
    if (!window.confirm("Apakah Anda yakin ingin menghapus obrolan ini?")) return;
    try {
      setLoadingInsights(true);
      const res = await api.nayaxa.deleteSession(sid);
      if (res.success) {
        showLocalToast("Obrolan berhasil dihapus.");
        if (sessionId === sid) {
          startNewChat();
        }
        fetchSessions();
      }
    } catch (err) {
      console.error(err);
      showLocalToast("Gagal menghapus obrolan.");
    } finally {
      setLoadingInsights(false);
    }
  }, [sessionId, startNewChat, fetchSessions, showLocalToast]);

  // Function to toggle pin session
  const handleTogglePinSession = useCallback(async (e: React.MouseEvent, sid: string, currentPinStatus: boolean) => {
    e.stopPropagation();
    if (!user?.id) return;
    try {
      setLoadingInsights(true);
      const res = await api.nayaxa.togglePinSession(sid, user.id, !currentPinStatus);
      if (res.success) {
        showLocalToast(!currentPinStatus ? "Obrolan di-pin." : "Obrolan di-unpin.");
        fetchSessions();
      } else {
        showLocalToast(res.message || "Gagal mengubah status pin.");
      }
    } catch (err) {
      console.error(err);
      showLocalToast("Gagal mengubah status pin.");
    } finally {
      setLoadingInsights(false);
    }
  }, [user, fetchSessions, showLocalToast]);

  // Function to toggle session selection (for batch delete)
  const handleToggleSelectSession = useCallback((sid: string) => {
    setSelectedSessions(prev => {
      const next = new Set(prev);
      if (next.has(sid)) {
        next.delete(sid);
      } else {
        next.add(sid);
      }
      return next;
    });
  }, []);

  // Function to toggle all session selection
  const handleToggleSelectAllSessions = useCallback(() => {
    setSelectedSessions(prev => {
      if (prev.size === sessions.length) {
        return new Set();
      } else {
        return new Set(sessions.map(s => s.session_id));
      }
    });
  }, [sessions]);

  // Function to delete selected sessions (batch)
  const handleDeleteSelectedSessions = useCallback(async () => {
    if (selectedSessions.size === 0) return;
    if (!window.confirm(`Apakah Anda yakin ingin menghapus ${selectedSessions.size} obrolan yang dipilih?`)) return;
    try {
      setLoadingInsights(true);
      const idsToDelete = Array.from(selectedSessions);
      const res = await api.nayaxa.deleteSessionsBatch(idsToDelete);
      if (res.success) {
        showLocalToast(`${idsToDelete.length} obrolan berhasil dihapus.`);
        if (sessionId && idsToDelete.includes(sessionId)) {
          startNewChat();
        }
        setSelectedSessions(new Set());
        setIsSelectionMode(false);
        fetchSessions();
      }
    } catch (err) {
      console.error(err);
      showLocalToast("Gagal menghapus obrolan terpilih.");
    } finally {
      setLoadingInsights(false);
    }
  }, [selectedSessions, sessionId, startNewChat, fetchSessions, showLocalToast]);

  const handleSend = useCallback(async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    // Use refs to read latest values without adding them as dependencies
    const text = overrideText ?? inputValRef.current;

    const currentFiles = selectedFilesRef.current;
    if ((!text.trim() && currentFiles.length === 0) || isTypingRef.current) return;

    const attachments = [...currentFiles];
    setInputVal('');
    inputValRef.current = '';
    setSelectedFiles([]);
    selectedFilesRef.current = [];
    if (fileInputRef.current) fileInputRef.current.value = '';
    // Combine file actions into instructions
    let fileInstructions = "";
    currentFiles.forEach(f => {
      if (f.action) {
        fileInstructions += `[FILE: ${f.name} -> ACTION: ${f.action}]\n`;
      }
    });

    const msg = fileInstructions ? `${fileInstructions}\n${text}` : text;
    const fallbackActionText = attachments.length > 0
      ? (Array.from(new Set(attachments.map(a => resolveActionLabel(a.action || widgetPrompts[0]?.prompt || 'Analisis', widgetPrompts)).filter(Boolean))).join(', ') || '*(Mengirimkan lampiran)*')
      : '';
    
    setMessages(prev => [...prev, { role: 'user', text: text.trim() ? text : fallbackActionText, files: attachments.map(a => ({ name: a.name, url: a.base64, type: a.mimeType })) }]);
    
    // Force scroll to bottom after user sends message
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      isAtBottomRef.current = true;
      setIsAtBottom(true);
    }, 100);

    setIsTyping(true);
    setCurrentSteps([]);
    currentStepsRef.current = [];
    setThought('');
    setCurrentResponse('');
    setStartTime(Date.now());
    setThinkTime(0);
    setShowThought(false);

    const chatData = {
      message: msg,
      files: attachments,
      base_url: import.meta.env.VITE_NAYAXA_API_URL 
        ? import.meta.env.VITE_NAYAXA_API_URL.split('/api/')[0]
        : ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
          ? `http://${window.location.hostname}:6001`
          : `${window.location.protocol}//${window.location.hostname}:6001`),
      session_id: sessionIdRef.current,
      user_id: isNayaxaSite ? 0 : (user?.id || 95),
      // Privacy: Send generic role label to external AI, NOT real user name
      user_name: isNayaxaSite ? 'Pengguna' : (user?.instansi_singkatan ? `Staf ${user.instansi_singkatan}` : 'Pengguna Bapperida'),
      profil_id: isNayaxaSite ? null : user?.profil_pegawai_id,
      instansi_id: isNayaxaSite ? null : user?.instansi_id,
      persona: activeMode,
      active_region: activeRegionRef.current
    };

    const stop = api.nayaxa.chatStream(chatData, (event, data) => {
      if (event === 'step') {
        const stepLabel = (data?.label || '').trim();
        if (stepLabel) {
          setCurrentSteps((prev) => {
            if (prev.some((s: any) => s.label === stepLabel)) return prev;
            const updated = prev.map((s: any) => ({ ...s, status: 'done' }));
            const next = [...updated, { icon: data.icon || '⚡', label: stepLabel, status: 'in_progress' }];
            currentStepsRef.current = next;
            return next;
          });
        }
      } else if (event === 'message') {
        const chunk = data.text || '';
        setCurrentResponse(prev => prev + chunk);
      } else if (event === 'thought') {
        thoughtRef.current += data.text || '';
        setThought(thoughtRef.current);
      } else if (event === 'done') {
        const finalThinkTime = Math.round((Date.now() - (startTimeRef.current || Date.now())) / 1000);
        const finalText = data.text || '';
        setMessages(prev => [...prev, { 
          role: 'assistant', 
          text: finalText, 
          brainUsed: data.brain_used,
          steps: [],
          thought: thoughtRef.current,
          thinkTime: finalThinkTime
        }]);
        if (data.session_id) setSessionId(data.session_id);
        setIsTyping(false);
        isTypingRef.current = false;
        setCurrentSteps([]);
    currentStepsRef.current = [];
        currentStepsRef.current = [];
        setCurrentResponse('');
        setThought('');
        thoughtRef.current = '';
        setStartTime(null);
        startTimeRef.current = null;
        abortFuncRef.current = null;
        fetchSessions();
      } else if (event === 'error') {
        let errorMsg = data.message || '';
        if (/gemini|deepseek|googlegenerativeai|openai|503|502|504|429|high demand|service unavailable|empty visible response|timeout/i.test(errorMsg)) {
          errorMsg = `${aiName} sedang sibuk, coba beberapa saat lagi.`;
        }
        setMessages(prev => [...prev, { role: 'assistant', text: (errorMsg.startsWith('BapAI') || errorMsg.startsWith('Bapperida AI') || errorMsg.startsWith('Nayaxa')) ? errorMsg : `Error: ${errorMsg}` }]);
        setIsTyping(false);
        isTypingRef.current = false;
        setCurrentSteps([]);
    currentStepsRef.current = [];
        currentStepsRef.current = [];
        setStartTime(null);
        startTimeRef.current = null;
        abortFuncRef.current = null;
      }
    });

    abortFuncRef.current = stop;

  }, [user, fetchSessions]);

  const handleStop = useCallback(() => {
    if (abortFuncRef.current) {
      abortFuncRef.current();
      abortFuncRef.current = null;
      setIsTyping(false);
      isTypingRef.current = false;
      
      // Memberitahu chat bahwa pesan dihentikan
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        text: "_Jawaban dihentikan oleh pengguna._",
      }]);
    }
  }, []);

  const handleDocumentFeedback = useCallback((feedback: string) => {
    if (!previewFile) return;
    
    // Hardened Tool Selection Logic
    const isPptx = previewFile.name?.toLowerCase().endsWith('.pptx');
    const toolInstruction = isPptx 
      ? "\nDOKUMEN INI ADALAH PRESENTASI (.pptx). ANDA WAJIB MENGGUNAKAN TOOL 'pembangkit_paparan_pptx' UNTUK MEMBERIKAN HASIL REVISI."
      : "\nDOKUMEN INI ADALAH TEKS (.docx/.pdf). ANDA WAJIB MENGGUNAKAN TOOL 'generate_document' UNTUK MEMBERIKAN HASIL REVISI.";

    const prompt = `[NAYAXA_EDITOR_FEEDBACK] 
Dokumen: ${previewFile.name}
Instruksi Perbaikan: ${feedback}
${toolInstruction}

Mohon perbaiki dokumen tersebut sesuai instruksi di atas dan berikan hasilnya dalam format yang sesuai.`;
    
    handleSend(undefined, prompt);
    setPreviewFile(null); 
    showLocalToast(`Instruksi perbaikan sedang diproses oleh ${aiName}...`);
  }, [previewFile, handleSend, showLocalToast, aiName]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    inputValRef.current = inputVal;
    if (inputRef.current) {
        inputRef.current.style.height = 'auto';
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`;
    }
    // Mark user is actively typing to suppress scroll button flickering
    isUserTypingRef.current = inputVal.trim().length > 0;
  }, [inputVal]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    const atBottom = scrollHeight - scrollTop - clientHeight < 50;
    
    // Update ref immediately (no re-render)
    isAtBottomRef.current = atBottom;
    
    // Don't update the UI button while user is actively typing (prevents flicker from textarea resize)
    if (isUserTypingRef.current) return;

    // Debounce the state update to avoid rapid button flickering during smooth scrolls
    if (scrollDebounceRef.current) clearTimeout(scrollDebounceRef.current);
    scrollDebounceRef.current = setTimeout(() => {
      if (atBottom !== isAtBottom) {
        setIsAtBottom(atBottom);
      }
    }, 150);
  }, [isAtBottom]);

  useEffect(() => {
    // Only auto-scroll when messages update or typing status changes, 
    // and ONLY if the Ref says we were already at the bottom.
    if (messagesEndRef.current && isAtBottomRef.current) {
      // Use 'auto' instead of 'smooth' for system to avoid scroll-event spam
      messagesEndRef.current.scrollIntoView({ behavior: 'auto' });
    }
  }, [messages, isTyping, currentResponse, thought, currentSteps]); 



  const handleEnableGPS = useCallback(() => {
    if (!navigator.geolocation) return alert('Browser tidak mendukung geolokasi');
    navigator.geolocation.getCurrentPosition((pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setIsLocationEnabled(true);
        handleSend(undefined, `[SISTEM: GPS DIAKTIFKAN] Koordinat: LAT ${pos.coords.latitude}, LNG ${pos.coords.longitude}`);
        showLocalToast(`Lokasi berhasil dibagikan ke ${aiName} (Aktif 5 menit)`);
    }, (err) => {
        console.error("GPS Error:", err);
        showLocalToast("Gagal mengakses lokasi. Pastikan izin GPS aktif.");
    });
  }, [handleSend, showLocalToast, aiName]);

  // GPS Timeout (5 Minutes)
  useEffect(() => {
    let timer: any;
    if (isLocationEnabled) {
      timer = setTimeout(() => {
        setIsLocationEnabled(false);
        setCoords(null);
        showLocalToast("Akses lokasi (GPS) telah berakhir otomatis.");
      }, 300000); // 5 minutes
    }
    return () => clearTimeout(timer);
  }, [isLocationEnabled, showLocalToast]);

  const handleFiles = useCallback((files: File[]) => {
    const promises = files.map(file => new Promise<any>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve({ base64: reader.result, mimeType: file.type, name: file.name, action: 'Analisis' });
      reader.readAsDataURL(file);
    }));
    Promise.all(promises).then(res => {
        selectedFilesRef.current = [...selectedFilesRef.current, ...res];
        setSelectedFiles([...selectedFilesRef.current]);
        if (fileInputRef.current) fileInputRef.current.value = '';
    });
  }, []);

  useEffect(() => {
    if (isOpen && !isMinimized && inputRef.current) {
        inputRef.current.focus();
    }
  }, [isOpen, isMinimized]);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
            const blob = items[i].getAsFile();
            if (blob) files.push(blob);
        }
    }

    if (files.length > 0) handleFiles(files);
  }, [handleFiles]);

  const removeFile = useCallback((index: number) => {
    selectedFilesRef.current = selectedFilesRef.current.filter((_, i) => i !== index);
    setSelectedFiles([...selectedFilesRef.current]);
  }, []);

  useEffect(() => {
    if (isOpen) { 
      fetchInsights(); 
      fetchSessions();
      if (!sessionId) fetchProactiveInsight(); 
    }
  }, [isOpen, fetchSessions, fetchProactiveInsight, sessionId]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizingDir) return;
      if (resizingDir === 'w') {
        const newWidth = Math.max(320, window.innerWidth - e.clientX - 24);
        setWidth(newWidth);
        localStorage.setItem('nayaxa_width', String(newWidth));
      } else if (resizingDir === 'n') {
        const newHeight = Math.max(400, window.innerHeight - e.clientY - 24);
        setHeight(newHeight);
        localStorage.setItem('nayaxa_height', String(newHeight));
      }
    };
    const onUp = () => setResizingDir(null);
    if (resizingDir) {
      document.body.style.userSelect = 'none';
      document.body.style.cursor = resizingDir === 'w' ? 'w-resize' : 'n-resize';
      window.getSelection()?.removeAllRanges();
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }
    return () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingDir]);

  useEffect(() => {
    const handleNayaxaAction = (e: any) => {
      const { type } = e.detail || {};
      if (type === 'collapse') {
        setIsMinimized(true);
      } else if (type === 'open') {
        setIsOpen(true);
        setIsMinimized(false);
      } else if (type === 'reset') {
        setWidth(400);
        setHeight(580);
        setIsMinimized(false);
        setIsOpen(false);
        localStorage.removeItem('nayaxa_width');
        localStorage.removeItem('nayaxa_height');
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      // Don't minimize if user is clicking on a preview/modal or other important UI
      if (containerRef.current && !containerRef.current.contains(e.target as Node) && isOpen && !isMinimized && !previewFile) {
        setIsMinimized(true);
      }
    };

    const handleClickInside = (e: MouseEvent) => {
      const isSelecting = window.getSelection()?.toString();
      // Don't auto-focus input if we are clicking on a dropdown (SELECT) or interactive button
      const target = e.target as HTMLElement;
      const isInteractive = target.tagName === 'SELECT' || target.tagName === 'OPTION' || target.closest('button');

      if (containerRef.current?.contains(e.target as Node) && !isSelecting && target !== inputRef.current && !isInteractive) {
         setTimeout(() => {
           if (isOpen && !isMinimized && inputRef.current) {
             inputRef.current.focus();
           }
         }, 50);
      }
    };

    window.addEventListener('nayaxa-action', handleNayaxaAction as any);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('mouseup', handleClickInside);
    
    return () => {
      window.removeEventListener('nayaxa-action', handleNayaxaAction as any);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('mouseup', handleClickInside);
    };
  }, [isOpen, isMinimized, previewFile]);

  if (!isBapperida) return null;

  return (
    <>
      <AnimatePresence>
        {!isOpen && (
          <motion.button 
            initial={{ scale: 0 }} 
            animate={{ scale: 1 }} 
            exit={{ scale: 0 }} 
            onClick={() => { if (!hasDraggedNayaxaBtnRef.current) setIsOpen(true); }} 
            title="Tanya Nayaxa - Asisten AI Bapperida"
            drag
            dragMomentum={false}
            dragElastic={0}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            whileDrag={{ scale: 1.08 }}
            onDragStart={() => { hasDraggedNayaxaBtnRef.current = true; }}
            onDragEnd={() => { setTimeout(() => { hasDraggedNayaxaBtnRef.current = false; }, 150); }}
            className="fixed bottom-24 right-4 sm:bottom-6 sm:right-6 z-[2500] w-14 h-14 sm:w-16 sm:h-16 bg-indigo-600 rounded-full shadow-2xl flex items-center justify-center text-white text-[16px] touch-none cursor-grab active:cursor-grabbing"
          >
            <NayaxaLogoIcon size={30} className="sm:w-8 sm:h-8" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <motion.div 
            ref={containerRef}
            initial={{ y: 100, opacity: 0 }} 
            animate={{ y: 0, opacity: 1 }} 
            exit={{ y: 100, opacity: 0 }} 
            className="fixed z-[2500] bg-white border border-slate-200 shadow-2xl rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col transition-all duration-300" 
            style={{ 
              right: window.innerWidth < 640 ? '0' : '24px',
              bottom: window.innerWidth < 640 ? '0' : '24px',
              left: window.innerWidth < 640 ? '0' : 'auto',
              width: window.innerWidth < 640 ? '100vw' : `${width}px`, 
              height: isMinimized 
                ? (window.innerWidth < 640 ? '60px' : '64px') 
                : (window.innerWidth < 640 ? `${viewportHeight}px` : `${height}px`),
              transition: resizingDir ? 'none' : 'height 0.1s ease, width 0.3s ease, bottom 0.1s ease, right 0.3s ease',
              overscrollBehavior: 'contain'
            }}
          >
            {/* Resizing handles - Hidden on Mobile */}
            <div className="hidden sm:block absolute left-0 top-0 w-1.5 h-full cursor-w-resize z-[100] select-none" onMouseDown={(e) => { e.preventDefault(); setResizingDir('w'); }} />
            <div className="hidden sm:block absolute left-0 top-0 w-full h-1.5 cursor-n-resize z-[100] select-none" onMouseDown={(e) => { e.preventDefault(); setResizingDir('n'); }} />

            <div className="bg-indigo-600 p-4 transition-all flex items-center justify-between text-white cursor-pointer" onClick={() => setIsMinimized(!isMinimized)}>
              <div className="flex items-center gap-3">
                <NayaxaLogoIcon size={22} /> 
                <div className="flex flex-col">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-sm">{aiName}</h3>
                  </div>
                  <span className="text-[9px] text-white/70">{aiRole}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isLocationEnabled && (
                  <motion.div 
                    initial={{ scale: 0 }} animate={{ scale: 1 }}
                    className="flex items-center gap-1 px-2 py-0.5 bg-green-500/20 border border-green-400/30 rounded-full text-[9px] font-bold text-green-300 mr-2 shadow-sm"
                  >
                    <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
                    GPS AKTIF
                  </motion.div>
                )}
                <button onClick={(e) => { e.stopPropagation(); setIsExportMode(!isExportMode); }} className={`p-1 rounded transition-all ${isExportMode ? 'bg-yellow-400 text-slate-900 font-bold scale-110 shadow-sm' : 'hover:bg-white/20'}`} title="Mode Centang Ekspor Word"><CheckSquare size={18}/></button>
                <button onClick={(e) => { e.stopPropagation(); const next = !showHistory; setShowHistory(next); if (next) fetchSessions(); }} className="p-1 hover:bg-white/20 rounded" title="Riwayat Chat"><FileText size={18}/></button>
                <button onClick={(e) => { e.stopPropagation(); startNewChat(); }} className="p-1 hover:bg-white/20 rounded" title="Chat Baru"><Plus size={18}/></button>
                <X className="w-5 h-5 ml-2" onClick={(e) => { e.stopPropagation(); setIsOpen(false); }} />
              </div>
            </div>

            {!isMinimized && (
                <div className="flex-1 flex flex-col overflow-hidden bg-white relative">
                <div 
                  className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50 scroll-smooth custom-scrollbar relative"
                  onScroll={handleScroll}
                  style={{ overscrollBehavior: 'contain' }}
                  onTouchStart={handleTouchStartScroll}
                  onTouchMove={handleTouchMoveScroll}
                  onTouchEnd={handleTouchEndScroll}
                  onDragOver={(e: any) => e.preventDefault()} 
                  onDragLeave={() => setIsDragging(false)} 
                  onDrop={(e: any) => { e.preventDefault(); handleFiles(Array.from(e.dataTransfer.files)); }}
                >
                  {pullOffset > 0 && (
                    <div 
                      className="flex flex-col items-center justify-center overflow-hidden transition-all duration-75 text-indigo-600 bg-white/40 rounded-xl py-2 mb-2 border border-indigo-100/30 shrink-0"
                      style={{ height: `${pullOffset}px`, opacity: Math.min(1, pullOffset / 55) }}
                    >
                      <RefreshCw 
                        size={16} 
                        className={`text-indigo-500 transition-all ${pullOffset >= 55 ? "animate-spin text-indigo-600" : ""}`}
                        style={{ transform: `rotate(${pullOffset * 5}deg)` }}
                      />
                      <span className="text-[9px] font-bold tracking-wider uppercase mt-1 text-indigo-500/80">
                        {pullOffset >= 55 ? "Lepas untuk Menutup" : "Tarik untuk Menutup"}
                      </span>
                    </div>
                  )}

                  <AnimatePresence>
                    {isDragging && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-[30] bg-indigo-600/10 border-2 border-dashed border-indigo-600 rounded-2xl m-2 flex flex-col items-center justify-center text-indigo-600 pointer-events-none">
                        <div className="bg-white p-6 rounded-3xl shadow-xl flex flex-col items-center gap-3">
                           <div className="bg-indigo-100 p-4 rounded-2xl"> <Plus size={32} className="animate-bounce" /> </div>
                           <span className="text-sm font-bold">Lepaskan file untuk dianalisis oleh {aiName}</span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                    {isAwakening && (
                      <div className="flex justify-start items-center gap-3 p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl animate-pulse">
                        <Sparkles size={16} className="text-indigo-600 animate-spin" />
                        <span className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider">Meninjau aktivitas terakhir Anda...</span>
                      </div>
                    )}

                    {messages.map((msg, idx) => (
                      <div key={idx} className="relative group">
                         {(() => {
                           try {
                             return (
                               <MessageItem 
                                 key={idx} 
                                 msg={msg} 
                                 idx={idx} 
                                 isLocationEnabled={isLocationEnabled} 
                                 handleEnableGPS={handleEnableGPS} 
                                 setMessages={setMessages} 
                                 onCopy={showLocalToast}
                                 handleSend={handleSend}
                                 onPreview={handlePreview}
                                 isExportMode={isExportMode}
                                 isChecked={checkedMessages.has(idx)}
                                 widgetPrompts={widgetPrompts}
                                 onCheckToggle={(i: number) => {
                                   const next = new Set(checkedMessages);
                                   if (next.has(i)) next.delete(i);
                                   else next.add(i);
                                   setCheckedMessages(next);
                                 }}
                                 aiName={aiName}
                               />
                             );
                           } catch (err) {
                             console.error('Render Error in MessageItem:', err);
                             return <div key={`err-${idx}`} className="text-red-500 text-[10px] p-2 bg-red-50 rounded italic">Gagal menampilkan pesan ini.</div>;
                           }
                         })()}
                      </div>
                    ))}
                  {isTyping && (
                    <div className="flex flex-col items-start gap-3 mb-6">
                      <div className="w-full max-w-[95%] p-4 bg-white border border-slate-200/80 rounded-2xl shadow-lg shadow-slate-200/30">
                        {/* Progress Steps Checklist */}
                        {currentSteps.length > 0 && (
                          <div className="mb-3 p-3 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-2">
                            {currentSteps.map((step: any, sIdx: number) => {
                              const isDone = step.status === 'done' || !!currentResponse;
                              const isPending = !isDone && step.status === 'pending';
                              return (
                                <div key={sIdx} className="flex items-center gap-2.5 text-[12px]">
                                  {isDone ? (
                                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="text-slate-400 shrink-0" aria-hidden="true">
                                      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.35" />
                                      <path d="M5.2 8.2L7.1 10.1L10.9 6.1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  ) : isPending ? (
                                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="text-slate-400 shrink-0" aria-hidden="true">
                                      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.35" />
                                    </svg>
                                  ) : (
                                    <FourDotsLoader />
                                  )}
                                  <span className={isDone ? 'text-slate-400' : isPending ? 'text-slate-600 font-medium' : 'text-slate-800 font-semibold'}>
                                    {step.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Live Focus / Status Indicator Bar */}
                        <div className="flex items-center justify-between gap-3 text-[12px]">
                          <div className="flex items-center gap-2 min-w-0">
                            {!currentResponse ? (
                              <FourDotsLoader />
                            ) : (
                              <NayaxaRobotHeadIcon size={15} className="text-indigo-600 shrink-0" />
                            )}
                            <span className="text-slate-600 font-medium truncate">
                              {currentResponse
                                ? `${aiName} sedang menuliskan jawaban...`
                                : (currentSteps.length > 0
                                    ? currentSteps[currentSteps.length - 1].label
                                    : `${aiName} sedang menelaah perintah...`)}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/60 shrink-0">
                            {thinkTime}s
                          </span>
                        </div>

                        {currentResponse && (() => {
                          const visibleStreaming = currentResponse
                            .replace(/<(?:thought|thinking|think)>[\s\S]*?<\/(?:thought|thinking|think)>/gi, '')
                            .replace(/<(?:thought|thinking|think)>[\s\S]*?(?=#{1,4}\s)/gi, '')
                            .replace(/<(?:thought|thinking|think)>[\s\S]*$/gi, '')
                            .trim();
                          return visibleStreaming ? (
                            <div className="mt-3 pt-3 border-t border-slate-100 prose prose-sm prose-indigo max-w-none text-slate-700 leading-relaxed text-[15px]">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {visibleStreaming + '█'}
                              </ReactMarkdown>
                            </div>
                          ) : null;
                        })()}
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Scroll to bottom button if user scrolled up - Moved outside scroller for fixed positioning */}
                <AnimatePresence>
                  {!isAtBottom && (
                    <motion.button 
                      type="button"
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      onMouseDown={(e) => {
                        e.preventDefault(); // Prevents input focus loss
                        setIsAtBottom(true);
                        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      onTouchStart={(e) => {
                        e.preventDefault(); // Prevents mobile keyboard collapse
                        setIsAtBottom(true);
                        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="absolute bottom-24 right-4 z-[70] w-10 h-10 bg-white border border-slate-200 text-indigo-600 rounded-full shadow-lg flex items-center justify-center hover:bg-slate-50 transition-all active:scale-90"
                    >
                      <ChevronUp className="rotate-180" size={20} />
                    </motion.button>
                  )}
                </AnimatePresence>

                {/* Custom Toast Notification */}
                <AnimatePresence>
                  {toastMsg && (
                    <motion.div 
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 20 }}
                      className="absolute bottom-24 left-1/2 -translate-x-1/2 z-[100] px-4 py-2 bg-indigo-600 text-white rounded-full shadow-lg text-xs font-bold flex items-center gap-2"
                    >
                      <Check size={14} />
                      {toastMsg}
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence>
                  {showHistory && (
                    <motion.div initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} className="absolute inset-0 bg-white z-[60] flex flex-col shadow-xl">
                      {/* Header */}
                      <div className="p-4 border-b flex justify-between items-center bg-slate-50">
                        <div>
                          <span className="font-black text-slate-800 text-lg flex items-center gap-2">
                            <Sparkles size={20} className="text-indigo-600 animate-pulse" />
                            Riwayat Obrolan
                          </span>
                          <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                            Obrolan tanpa pin otomatis terhapus setelah 3 hari
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          {sessions.length > 0 && (
                            <button
                              onClick={() => {
                                setIsSelectionMode(!isSelectionMode);
                                setSelectedSessions(new Set());
                              }}
                              className={`text-[12px] font-bold px-3 py-1.5 rounded-lg border transition-all active:scale-95 ${
                                isSelectionMode
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white text-indigo-600 border-indigo-200 hover:bg-indigo-50'
                              }`}
                            >
                              {isSelectionMode ? 'Batal' : 'Kelola'}
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setShowHistory(false);
                              setIsSelectionMode(false);
                              setSelectedSessions(new Set());
                            }}
                            className="p-1 hover:bg-slate-200 rounded-full transition-all text-slate-400 hover:text-slate-600"
                          >
                            <X size={20} />
                          </button>
                        </div>
                      </div>

                      {/* Select All Bar */}
                      {isSelectionMode && sessions.length > 0 && (
                        <div className="px-4 py-2 bg-indigo-50/50 border-b flex items-center justify-between">
                          <button
                            onClick={handleToggleSelectAllSessions}
                            className="flex items-center gap-2 text-[12px] font-bold text-indigo-700 hover:text-indigo-900 transition-colors"
                          >
                            {selectedSessions.size === sessions.length ? (
                              <CheckSquare size={16} className="text-indigo-600" />
                            ) : (
                              <Square size={16} />
                            )}
                            Pilih Semua
                          </button>
                          <span className="text-[11px] text-slate-500 font-bold">
                            {selectedSessions.size} dipilih
                          </span>
                        </div>
                      )}

                      {/* Sessions List */}
                      <div className="flex-1 overflow-y-auto p-2 space-y-1">
                        {sessions.length === 0 ? (
                          <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center">
                            <Sparkles size={48} className="stroke-[1.5] mb-2 opacity-50 text-indigo-300" />
                            <p className="text-sm font-medium">Belum ada riwayat obrolan</p>
                          </div>
                        ) : (
                          sessions.map((s, i) => {
                            const isChecked = selectedSessions.has(s.session_id);
                            const isPinned = !!s.is_pinned;
                            const isActive = sessionId === s.session_id;

                            return (
                              <div
                                key={i}
                                onClick={() => {
                                  if (isSelectionMode) {
                                    handleToggleSelectSession(s.session_id);
                                  } else {
                                    loadSession(s.session_id);
                                  }
                                }}
                                className={`p-4 border-b border-slate-50 hover:bg-indigo-50/80 cursor-pointer rounded-xl flex items-center justify-between gap-3 transition-all ${
                                  isActive ? 'bg-indigo-50/60 border-l-4 border-l-indigo-600' : ''
                                } ${isChecked ? 'bg-indigo-50 border-l-4 border-l-indigo-400' : ''}`}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  {isSelectionMode && (
                                    <div className="shrink-0 text-indigo-600">
                                      {isChecked ? <CheckSquare size={18} /> : <Square size={18} />}
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[15px] font-semibold text-slate-700 truncate">
                                      {s.title || 'Percakapan Lama'}
                                    </p>
                                    <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                                      {(() => {
                                        const parsedDate = parseSafeDate(s.last_msg);
                                        return parsedDate ? parsedDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
                                      })()}
                                    </p>
                                  </div>
                                </div>
                                
                                {!isSelectionMode && (
                                  <div className="flex items-center gap-1.5 shrink-0 opacity-80 hover:opacity-100">
                                    <button
                                      type="button"
                                      onClick={(e) => handleTogglePinSession(e, s.session_id, isPinned)}
                                      className={`p-1.5 rounded-lg hover:bg-slate-100 transition-colors ${
                                        isPinned ? 'text-amber-500 hover:text-amber-600' : 'text-slate-400 hover:text-slate-600'
                                      }`}
                                      title={isPinned ? 'Lepas Pin' : 'Pin Percakapan'}
                                    >
                                      <Pin size={15} className={isPinned ? 'fill-current' : ''} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => handleDeleteSession(e, s.session_id)}
                                      className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors"
                                      title="Hapus Percakapan"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Footer Actions */}
                      <div className="p-4 border-t bg-slate-50/50 flex gap-2">
                        {isSelectionMode ? (
                          <button
                            onClick={handleDeleteSelectedSessions}
                            disabled={selectedSessions.size === 0}
                            className={`w-full py-3 rounded-xl text-[15px] font-bold shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 ${
                              selectedSessions.size > 0
                                ? 'bg-red-600 text-white shadow-red-100 hover:bg-red-700'
                                : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                            }`}
                          >
                            <Trash2 size={18} />
                            Hapus Terpilih ({selectedSessions.size})
                          </button>
                        ) : (
                          <button
                            onClick={startNewChat}
                            className="w-full py-3 bg-indigo-600 text-white rounded-xl text-[15px] font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95"
                          >
                            Chat Baru
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* --- EXPORT SELECTION MODAL --- */}
                <AnimatePresence>
                  {showExportList && (
                    <div className="absolute inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="bg-white w-full max-w-md h-[85vh] rounded-[32px] shadow-2xl flex flex-col overflow-hidden border border-white/20"
                      >
                        {/* Header */}
                        <div className="p-6 border-b flex items-center justify-between bg-slate-50/50">
                          <div>
                            <h3 className="font-black text-slate-800 text-xl flex items-center gap-2">
                              <div className="p-1.5 bg-indigo-100 rounded-lg text-indigo-600">
                                <FileText size={20} />
                              </div>
                              Daftar Pesan
                            </h3>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.1em] mt-1">Total {messages.length} balon chat tersedia</p>
                          </div>
                          <button 
                            onClick={() => setShowExportList(false)}
                            className="p-2.5 hover:bg-slate-200 rounded-full transition-all text-slate-400 hover:text-slate-600 active:scale-90"
                          >
                            <X size={20} />
                          </button>
                        </div>

                        {/* Quick Actions */}
                        <div className="px-6 py-3 bg-white border-b flex gap-2 overflow-x-auto no-scrollbar">
                          <button 
                            onClick={() => {
                              const aiIndices = messages.map((m, i) => m.role === 'assistant' ? i : -1).filter(i => i !== -1);
                              setCheckedMessages(new Set(aiIndices));
                            }}
                            className="whitespace-nowrap px-4 py-2 bg-indigo-600 text-white rounded-2xl text-[11px] font-extrabold shadow-md shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95"
                          >
                            Pilih Semua AI
                          </button>
                          <button 
                            onClick={() => setCheckedMessages(new Set())}
                            className="whitespace-nowrap px-4 py-2 bg-slate-100 text-slate-600 rounded-2xl text-[11px] font-extrabold hover:bg-slate-200 transition-all active:scale-95"
                          >
                            Hapus Pilihan
                          </button>
                        </div>

                        {/* List */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/50">
                          {messages.map((m, idx) => {
                            const isChecked = checkedMessages.has(idx);
                            const textSnippet = typeof m.text === 'string' ? m.text : (m.text?.text || '');
                            const firstLine = textSnippet.split('\n')[0].trim().substring(0, 80) + (textSnippet.length > 80 ? '...' : '');

                            return (
                              <div 
                                key={idx} 
                                onClick={() => {
                                  const next = new Set(checkedMessages);
                                  if (next.has(idx)) next.delete(idx);
                                  else next.add(idx);
                                  setCheckedMessages(next);
                                }}
                                className={`p-4 rounded-3xl border-2 transition-all cursor-pointer flex items-center gap-4 ${
                                  isChecked 
                                    ? 'bg-white border-indigo-500 shadow-md ring-4 ring-indigo-500/5' 
                                    : 'bg-white border-slate-100 hover:border-indigo-200'
                                }`}
                              >
                                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                                  m.role === 'user' ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600'
                                }`}>
                                  {m.role === 'user' ? <Users size={18} /> : <Sparkles size={18} />}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className={`text-[10px] font-black uppercase tracking-wider mb-1 ${m.role === 'user' ? 'text-indigo-600' : 'text-emerald-600'}`}>
                                    {m.role === 'user' ? 'Pertanyaan Anda' : 'Jawaban Nayaxa'}
                                  </p>
                                  <p className="text-[13px] text-slate-600 truncate font-medium">
                                    {firstLine || '(Berisi lampiran/file)'}
                                  </p>
                                </div>
                                <div className={`shrink-0 transition-all ${isChecked ? 'text-indigo-600 scale-110' : 'text-slate-200'}`}>
                                  {isChecked ? <CheckCircle size={24} className="fill-indigo-600 text-white" /> : <Square size={24} />}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Footer Action */}
                        <div className="p-6 border-t bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.04)]">
                          <button 
                            disabled={checkedMessages.size === 0 || exportingWord}
                            onClick={async () => {
                              setShowExportList(false);
                              // Wait a bit for modal to close, then trigger export
                              setTimeout(() => {
                                const exportBtn = document.getElementById('btn-execute-export');
                                if (exportBtn) (exportBtn as any).click();
                              }, 100);
                            }}
                            className="w-full py-4 bg-indigo-600 text-white rounded-[24px] text-[15px] font-black shadow-xl shadow-indigo-200 disabled:opacity-50 disabled:bg-slate-300 transition-all active:scale-95 flex items-center justify-center gap-2.5"
                          >
                            {exportingWord ? <RefreshCw size={20} className="animate-spin" /> : <Zap size={20} className="fill-white" />}
                            Cetak {checkedMessages.size} Pesan Terpilih
                          </button>
                        </div>
                      </motion.div>
                    </div>
                  )}
                </AnimatePresence>

                <div className="p-4 bg-white border-t border-slate-100 shadow-[0_-4px_12px_rgba(0,0,0,0.03)]">
                  {isExportMode && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="p-3 mb-3 bg-yellow-50 border border-yellow-200 rounded-2xl flex items-center justify-between gap-2 shadow-sm">
                      <div className="flex items-center gap-2 text-yellow-800">
                        <CheckSquare size={16} className="text-yellow-600 shrink-0" />
                        <span className="text-xs font-bold">
                          {checkedMessages.size} pesan dipilih
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button 
                          onClick={() => setShowExportList(true)}
                          className="px-3 py-1.5 bg-white border border-yellow-300 text-yellow-700 rounded-xl text-[11px] font-bold hover:bg-yellow-100 transition-all flex items-center gap-1.5 shadow-sm"
                        >
                          <FileText size={14} /> Lihat Daftar
                        </button>
                        <button 
                          id="btn-execute-export"
                          type="button" 
                          onClick={async () => {
                            if (checkedMessages.size === 0) {
                              showLocalToast('Pilih minimal 1 pesan untuk dicetak!');
                              return;
                            }
                            setExportingWord(true);
                            try {
                              const selectedTexts = messages
                                .filter((_, idx) => checkedMessages.has(idx))
                                .map(m => typeof m.text === 'string' ? m.text : (m.text?.text || ''));
                              const res = await api.nayaxa.exportSelected(selectedTexts, 'Hasil_Pilihan_Obrolan.docx');
                              if (res && res.success && res.download_url) {
                                // Construct absolute URL if relative
                                const downloadUrl = res.download_url.startsWith('http') 
                                  ? res.download_url 
                                  : `${NAYAXA_API_URL}${res.download_url}`;
                                
                                // Direct Download Method: Use a hidden anchor tag with download attribute
                                const link = document.createElement('a');
                                link.href = downloadUrl;
                                // Open in a new tab so that if the download fails (e.g. 404), the user doesn't navigate away and lose React state
                                link.target = '_blank';
                                // We don't set download attribute here because res.download() in backend 
                                // already sends Content-Disposition: attachment
                                document.body.appendChild(link);
                                link.click();
                                link.remove();

                                showLocalToast('File Word berhasil diekspor & diunduh!');
                                setIsExportMode(false);
                                setCheckedMessages(new Set());
                              } else {
                                showLocalToast(res.error || res.message || 'Gagal mengekspor file Word.');
                              }
                            } catch (err: any) {
                              showLocalToast('Terjadi kesalahan saat mengekspor.');
                            } finally {
                              setExportingWord(false);
                            }
                          }}
                          disabled={checkedMessages.size === 0 || exportingWord}
                          className="px-3 py-1.5 bg-yellow-500 hover:bg-yellow-600 active:scale-95 text-white font-bold text-xs rounded-xl shadow-md transition-all disabled:opacity-40 flex items-center gap-1.5"
                        >
                          {exportingWord ? <RefreshCw size={12} className="animate-spin shrink-0" /> : <FileText size={12} className="shrink-0" />}
                          {exportingWord ? 'Mengekspor...' : 'Cetak Word'}
                        </button>
                        <button 
                          type="button" 
                          onClick={() => {
                            setIsExportMode(false);
                            setCheckedMessages(new Set());
                          }}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-xl transition-all"
                        >
                          Batal
                        </button>
                      </div>
                    </motion.div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    {selectedFiles.map((f, i) => (
                      <div key={i} className="group relative flex flex-col gap-1 bg-slate-100 hover:bg-indigo-50 p-2 px-3 rounded-2xl text-indigo-700 font-bold border border-slate-200 hover:border-indigo-200 transition-all shadow-sm">
                        <div className="flex items-center gap-2">
                          <span className="truncate max-w-[120px] text-[11px]">{f.name}</span>
                          <button 
                            type="button" 
                            onClick={() => removeFile(i)} 
                            className="hover:bg-indigo-200/50 rounded-full p-0.5 transition-colors"
                            title="Hapus file"
                          >
                            <X size={10} className="text-indigo-400 group-hover:text-indigo-600" />
                          </button>
                        </div>
                        <select 
                          value={f.action || (widgetPrompts[0]?.prompt || 'Analisis')}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const newAction = e.target.value;
                            selectedFilesRef.current = selectedFilesRef.current.map((file, idx) => idx === i ? { ...file, action: newAction } : file);
                            setSelectedFiles([...selectedFilesRef.current]);
                          }}
                          className="bg-transparent text-[9px] text-indigo-500 font-black outline-none border-t border-indigo-200/30 pt-1 mt-0.5 cursor-pointer hover:text-indigo-700 truncate"
                        >
                          {widgetPrompts.length > 0 ? widgetPrompts.map((wp, idx) => (
                            <option key={idx} value={wp.prompt}>{wp.label}</option>
                          )) : (
                            <>
                              <option value="Analisis">Analisis</option>
                              <option value="Jadikan Acuan Bahan">Jadikan Acuan Bahan</option>
                              <option value="Jadikan Acuan Format">Jadikan Acuan Format</option>
                              <option value="Buatkan Ringkasan">Buatkan Ringkasan</option>
                              <option value="Buatkan Ringkasan+Notulen">Ringkasan+Notulen</option>
                              <option value="Buatkan Ringkasan+Notulen+Word">Ringkasan+Notulen+Word</option>
                              <option value="Update Tabel Dokumen">Update Tabel Dokumen</option>
                              <option value="notulen+word">Notulen+Word</option>
                              <option value="Analisis+Word">Analisis+Word</option>
                              <option value="Analisis RKA/DPA/Rincian Belanja">Analisis RKA/DPA/Rincian Belanja</option>
                            </>
                          )}
                        </select>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSend} className="relative flex items-center gap-2">
                    <input type="file" ref={fileInputRef} className="hidden" onChange={(e: any) => handleFiles(Array.from(e.target.files))} multiple />
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all" title="Lampirkan File / Gambar"><Paperclip size={22} /></button>
                    <textarea 
                      ref={inputRef} 
                      rows={1} 
                      value={inputVal}  
                      onChange={(e) => setInputVal(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                      onPaste={handlePaste}
                      placeholder="Tanya Nayaxa (Bisa Paste Gambar)..." 
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl py-2.5 px-4 text-[16px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-100 resize-none max-h-32 overflow-y-auto transition-colors"
                    />
                    {isTyping ? (
                      <button 
                        type="button" 
                        onClick={handleStop} 
                        className="p-2.5 bg-red-500 text-white rounded-xl hover:bg-red-600 shadow-lg shadow-red-100 transition-all active:scale-90"
                        title="Hentikan Jawaban"
                      >
                        <motion.div animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 1.5 }}>
                          <div className="w-4 h-4 bg-white rounded-[2px]" />
                        </motion.div>
                      </button>
                    ) : (
                      <button 
                        type="submit" 
                        onMouseDown={(e) => e.preventDefault()}
                        onTouchStart={(e) => e.preventDefault()}
                        disabled={!inputVal.trim() && selectedFiles.length === 0} 
                        className="p-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 shadow-lg shadow-indigo-100 transition-all active:scale-90"
                      >
                        <Send size={20} />
                      </button>
                    )}
                  </form>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {previewFile && (
        <NayaxaPreviewModal
          isOpen={true}
          onClose={() => setPreviewFile(null)}
          fileUrl={previewFile.url}
          fileName={previewFile.name}
          readOnly={previewFile.readOnly}
          onSendFeedback={handleDocumentFeedback}
        />
      )}
    </>
  );
}
