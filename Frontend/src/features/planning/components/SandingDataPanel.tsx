import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Upload,
  Loader2,
  Download,
  Search,
  BookOpen,
  Edit3,
  Check,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { API_URL } from '@/src/services/api';

interface FileInspectResult {
  sheetNames: string[];
  selectedSheetName: string;
  previewRows: any[][];
  tempFileName?: string;
}

interface SourceFileConfig {
  id: string;
  fileName: string;
  tempFileName: string;
  sheetNames: string[];
  selectedSheet: string;
  headerRowIdx: number;
  fillDown: boolean;
  previewRows: any[][];
  inspecting: boolean;
  keyCol1: number;
  keyCol2: number;
  keyCol2Fallback: number;
  regionCol: number;
}

interface PhraseGroup {
  id: number;
  urusan: string;
  instansi: string;
  label: string;
  phrases: string[] | string;
}

interface SandingDataPanelProps {
  activeSubTab: 'sanding' | 'kamus';
  inspectResult: FileInspectResult | null;
  tempFileName: string;
  selectedSheet: string;
  headerRowIdx: number;
  onStatus: (status: { type: 'success' | 'error' | null; message: string }) => void;
}

const SandingDataPanel: React.FC<SandingDataPanelProps> = ({
  activeSubTab,
  inspectResult,
  tempFileName,
  selectedSheet,
  headerRowIdx,
  onStatus,
}) => {
  // Target Config
  const [processAllSheets, setProcessAllSheets] = useState<boolean>(true);
  const [targetKeyCols1, setTargetKeyCols1] = useState<number[]>([]);
  const [targetKeyCol2, setTargetKeyCol2] = useState<number>(-1);
  const [targetRegionMode, setTargetRegionMode] = useState<string>('sheet_name');
  const [entityMatchMode, setEntityMatchMode] = useState<'flexible' | 'exact'>('flexible');

  // Multi-File Sources
  const [sources, setSources] = useState<SourceFileConfig[]>([]);

  // Phrase Dictionary State
  const [phraseGroups, setPhraseGroups] = useState<PhraseGroup[]>([]);
  const [loadingPhrases, setLoadingPhrases] = useState<boolean>(false);
  const [usePhraseDict, setUsePhraseDict] = useState<boolean>(true);
  const [urusanFilter, setUrusanFilter] = useState<string>('ALL');
  const [instansiFilter, setInstansiFilter] = useState<string>('ALL');

  // Kamus CRUD Form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formUrusan, setFormUrusan] = useState<string>('Pendidikan');
  const [formInstansi, setFormInstansi] = useState<string>('Dinas Pendidikan');
  const [formLabel, setFormLabel] = useState<string>('');
  const [formPhrasesText, setFormPhrasesText] = useState<string>('');
  const [savingPhrase, setSavingPhrase] = useState<boolean>(false);

  // Preview & Run State
  const [previewData, setPreviewData] = useState<any>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);

  const fetchPhrases = async () => {
    setLoadingPhrases(true);
    try {
      const token = sessionStorage.getItem('token');
      const res = await fetch(`${API_URL}/olah-data/phrases`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setPhraseGroups(
          json.data.map((g: any) => ({
            ...g,
            phrases: typeof g.phrases === 'string' ? JSON.parse(g.phrases) : g.phrases || [],
          }))
        );
      }
    } catch (err) {
      console.error('Failed to fetch phrase groups:', err);
    } finally {
      setLoadingPhrases(false);
    }
  };

  useEffect(() => {
    fetchPhrases();
  }, []);

  const targetHeaders: any[] = inspectResult?.previewRows?.[headerRowIdx] || [];

  const toggleTargetKeyCol1 = (colIdx: number) => {
    setTargetKeyCols1(prev =>
      prev.includes(colIdx) ? prev.filter(c => c !== colIdx) : [...prev, colIdx]
    );
  };

  const addEmptySource = () => {
    setSources(prev => [
      ...prev,
      {
        id: `src_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        fileName: '',
        tempFileName: '',
        sheetNames: [],
        selectedSheet: '',
        headerRowIdx: 0,
        fillDown: true,
        previewRows: [],
        inspecting: false,
        keyCol1: -1,
        keyCol2: -1,
        keyCol2Fallback: -1,
        regionCol: -1,
      },
    ]);
  };

  const removeSource = (id: string) => {
    setSources(prev => prev.filter(s => s.id !== id));
  };

  const inspectSourceFile = async (
    id: string,
    fileObj: File | null,
    existingTempName: string,
    sheetName?: string,
    hdrRow?: number
  ) => {
    setSources(prev => prev.map(s => (s.id === id ? { ...s, inspecting: true } : s)));
    try {
      const token = sessionStorage.getItem('token');
      const fd = new FormData();
      if (fileObj) {
        fd.append('file', fileObj);
      } else if (existingTempName) {
        fd.append('tempFileName', existingTempName);
      }
      if (sheetName) fd.append('sheetName', sheetName);
      if (hdrRow !== undefined) fd.append('headerRowIndex', String(hdrRow));

      const res = await fetch(`${API_URL}/olah-data/inspect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'Gagal membaca file sumber.');

      // Auto-detect common header row & columns if first upload
      const rows: any[][] = data.previewRows || [];
      let detectedHdr = hdrRow !== undefined ? hdrRow : 0;
      if (hdrRow === undefined) {
        const foundHdr = rows.findIndex(r =>
          Array.isArray(r) && r.some(c => /NAMA SEKOLAH|DETAIL KEGIATAN|NAMA KEGIATAN|USULAN/i.test(String(c || '')))
        );
        if (foundHdr >= 0) detectedHdr = foundHdr;
      }

      const hdrCells = rows[detectedHdr] || [];
      const findIdx = (patterns: RegExp[]) =>
        hdrCells.findIndex((c: any) => patterns.some(p => p.test(String(c || '').trim())));

      const autoK1 = findIdx([/^NAMA SEKOLAH$/i, /SEKOLAH/i]);
      const autoK2 = findIdx([/^DETAIL KEGIATAN$/i, /^USULAN$/i]);
      const autoK2Fb = findIdx([/^NAMA KEGIATAN$/i]);
      const autoReg = findIdx([/^KECAMATAN$/i, /^WILAYAH$/i]);

      setSources(prev =>
        prev.map(s =>
          s.id === id
            ? {
                ...s,
                fileName: fileObj ? fileObj.name : s.fileName,
                tempFileName: data.tempFileName || s.tempFileName,
                sheetNames: data.sheetNames || [],
                selectedSheet: data.selectedSheetName || data.sheetNames?.[0] || '',
                headerRowIdx: detectedHdr,
                previewRows: rows,
                inspecting: false,
                keyCol1: autoK1 !== -1 ? autoK1 : s.keyCol1,
                keyCol2: autoK2 !== -1 ? autoK2 : s.keyCol2,
                keyCol2Fallback: autoK2Fb !== -1 ? autoK2Fb : s.keyCol2Fallback,
                regionCol: autoReg !== -1 ? autoReg : s.regionCol,
              }
            : s
        )
      );
    } catch (err: any) {
      onStatus({ type: 'error', message: err.message || 'Gagal menginspeksi file sumber.' });
      setSources(prev => prev.map(s => (s.id === id ? { ...s, inspecting: false } : s)));
    }
  };

  const handleRunSanding = async (previewOnly: boolean) => {
    if (!tempFileName) {
      onStatus({ type: 'error', message: 'Harap unggah File Target di panel kiri atas terlebih dahulu.' });
      return;
    }
    if (targetKeyCols1.length === 0 || targetKeyCol2 < 0) {
      onStatus({ type: 'error', message: 'Pilih minimal 1 Kolom Entitas/Sekolah dan 1 Kolom Usulan/Kegiatan pada File Target.' });
      return;
    }
    const validSources = sources.filter(s => s.tempFileName && s.selectedSheet && s.keyCol1 >= 0 && s.keyCol2 >= 0);
    if (validSources.length === 0) {
      onStatus({ type: 'error', message: 'Tambahkan minimal 1 File Sumber yang kolom kuncinya sudah dipilih lengkap.' });
      return;
    }

    if (previewOnly) setLoadingPreview(true);
    else setDownloading(true);
    onStatus({ type: null, message: '' });

    try {
      const token = sessionStorage.getItem('token');
      const payload = {
        tempFileName1: tempFileName,
        sheetName1: selectedSheet,
        processAllSheets1: processAllSheets,
        headerRowIndex1: headerRowIdx,
        targetKeyCols1,
        targetKeyCol2,
        targetRegionMode,
        sources: validSources.map(s => ({
          tempFileName: s.tempFileName,
          sheetName: s.selectedSheet,
          headerRowIndex: s.headerRowIdx,
          fillDown: s.fillDown,
          sourceLabel: s.fileName || s.tempFileName,
          keyCol1: s.keyCol1,
          keyCol2: s.keyCol2,
          keyCol2Fallback: s.keyCol2Fallback,
          regionCol: s.regionCol,
        })),
        usePhraseDict,
        urusanFilter,
        instansiFilter,
        entityMatchMode,
        previewOnly,
      };

      const res = await fetch(`${API_URL}/olah-data/sanding-data`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Gagal memproses penyandingan data.');
      }

      if (previewOnly) {
        const data = await res.json();
        setPreviewData(data);
        onStatus({
          type: 'success',
          message: `Pratinjau selesai! Dari ${data.totalRowsScanned} baris dipindai, ditemukan ${data.totalMatched} baris cocok yang siap dicoret.`,
        });
      } else {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Hasil_Sanding_Tercoret_${Date.now()}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        onStatus({
          type: 'success',
          message: 'Berhasil! File Excel hasil sandingan (tercoret + sumber data) telah diunduh.',
        });
      }
    } catch (err: any) {
      onStatus({ type: 'error', message: err.message || 'Terjadi kesalahan saat menyandingkan data.' });
    } finally {
      setLoadingPreview(false);
      setDownloading(false);
    }
  };

  // Kamus Frasa CRUD handlers
  const handleSavePhraseGroup = async () => {
    const phrases = formPhrasesText
      .split(/\n|,/)
      .map(p => p.trim())
      .filter(Boolean);
    if (!formUrusan.trim() || !formLabel.trim() || phrases.length === 0) {
      onStatus({ type: 'error', message: 'Urusan, Label Standar, dan minimal 1 frasa wajib diisi.' });
      return;
    }

    setSavingPhrase(true);
    try {
      const token = sessionStorage.getItem('token');
      const url = editingId ? `${API_URL}/olah-data/phrases/${editingId}` : `${API_URL}/olah-data/phrases`;
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          urusan: formUrusan.trim(),
          instansi: formInstansi.trim(),
          label: formLabel.trim(),
          phrases,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || 'Gagal menyimpan kelompok frasa.');
      onStatus({ type: 'success', message: json.message });
      setEditingId(null);
      setFormLabel('');
      setFormPhrasesText('');
      await fetchPhrases();
    } catch (err: any) {
      onStatus({ type: 'error', message: err.message });
    } finally {
      setSavingPhrase(false);
    }
  };

  const handleDeletePhraseGroup = async (id: number) => {
    try {
      const token = sessionStorage.getItem('token');
      const res = await fetch(`${API_URL}/olah-data/phrases/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.success) {
        onStatus({ type: 'success', message: 'Kelompok frasa dihapus.' });
        await fetchPhrases();
      }
    } catch (err: any) {
      onStatus({ type: 'error', message: err.message });
    }
  };

  const uniqueUrusan = Array.from(new Set(phraseGroups.map(g => g.urusan).filter(Boolean)));
  const uniqueInstansi = Array.from(new Set(phraseGroups.map(g => g.instansi).filter(Boolean)));

  const filteredPhrases = phraseGroups.filter(g => {
    if (urusanFilter !== 'ALL' && g.urusan !== urusanFilter) return false;
    if (instansiFilter !== 'ALL' && g.instansi !== instansiFilter) return false;
    return true;
  });

  if (activeSubTab === 'kamus') {
    return (
      <div className="space-y-4">
        <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2">
          <div className="flex items-center gap-2 text-indigo-800 font-black text-xs">
            <BookOpen size={15} />
            <span>{editingId ? 'Edit Kelompok Frasa' : 'Tambah Kelompok Frasa Baru (Tanpa AI)'}</span>
          </div>
          <p className="text-[10px] text-indigo-700 leading-relaxed">
            Daftarkan frasa-frasa yang bermakna sama dalam satu kelompok agar sistem otomatis menganggapnya cocok (mengabaikan huruf besar/kecil).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[9px] font-bold text-slate-600 mb-0.5">Urusan:</label>
              <input
                type="text"
                value={formUrusan}
                onChange={e => setFormUrusan(e.target.value)}
                placeholder="Mis: Pendidikan / PUPR / Kesehatan"
                className="w-full h-8 px-2 text-xs rounded-lg border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block text-[9px] font-bold text-slate-600 mb-0.5">Instansi / OPD:</label>
              <input
                type="text"
                value={formInstansi}
                onChange={e => setFormInstansi(e.target.value)}
                placeholder="Mis: Dinas Pendidikan"
                className="w-full h-8 px-2 text-xs rounded-lg border border-slate-200 bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[9px] font-bold text-slate-600 mb-0.5">Label Standar Kelompok:</label>
            <input
              type="text"
              value={formLabel}
              onChange={e => setFormLabel(e.target.value)}
              placeholder="Mis: Pembangunan Ruang Kelas Baru (RKB)"
              className="w-full h-8 px-2 text-xs rounded-lg border border-slate-200 bg-white"
            />
          </div>

          <div>
            <label className="block text-[9px] font-bold text-slate-600 mb-0.5">
              Daftar Frasa Bermakna Sama (pisahkan dengan koma atau baris baru):
            </label>
            <textarea
              rows={3}
              value={formPhrasesText}
              onChange={e => setFormPhrasesText(e.target.value)}
              placeholder={'Pembangunan Ruang Kelas Baru SD\nRuang Kelas Baru (RKB)\nRKB'}
              className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSavePhraseGroup}
              disabled={savingPhrase}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
            >
              {savingPhrase ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              <span>{editingId ? 'Simpan Perubahan' : 'Simpan ke Kamus'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setFormLabel('');
                  setFormPhrasesText('');
                }}
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1"
              >
                <X size={13} />
                <span>Batal</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter & List */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={urusanFilter}
              onChange={e => setUrusanFilter(e.target.value)}
              className="h-8 px-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="ALL">Semua Urusan</option>
              {uniqueUrusan.map(u => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
            <select
              value={instansiFilter}
              onChange={e => setInstansiFilter(e.target.value)}
              className="h-8 px-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="ALL">Semua Instansi</option>
              {uniqueInstansi.map(i => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
          </div>

          {loadingPhrases ? (
            <div className="text-center py-4 text-xs text-slate-500">Memuat kamus frasa...</div>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {filteredPhrases.map(g => {
                const phList = Array.isArray(g.phrases) ? g.phrases : [];
                return (
                  <div key={g.id} className="p-2.5 bg-white border border-slate-200 rounded-lg space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 mr-1">
                          {g.urusan}
                        </span>
                        {g.instansi && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {g.instansi}
                          </span>
                        )}
                        <div className="text-xs font-black text-slate-800 mt-1">{g.label}</div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(g.id);
                            setFormUrusan(g.urusan);
                            setFormInstansi(g.instansi);
                            setFormLabel(g.label);
                            setFormPhrasesText(phList.join('\n'));
                          }}
                          className="p-1 text-slate-500 hover:text-indigo-600"
                          title="Edit"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePhraseGroup(g.id)}
                          className="p-1 text-slate-500 hover:text-red-600"
                          title="Hapus"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {phList.map((p, idx) => (
                        <span key={idx} className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded">
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Active sub-tab: 'sanding'
  return (
    <div className="space-y-4">
      {/* 1. Target Config */}
      <div className="p-3 bg-slate-100/70 rounded-xl border border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider">
            🎯 1. Pengaturan File Target (Yang Akan Dicoret)
          </span>
        </div>

        {!inspectResult ? (
          <div className="text-[11px] text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200">
            Unggah File Target (misal: file Musrenbang) pada kotak unggah di atas terlebih dahulu.
          </div>
        ) : (
          <>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={processAllSheets}
                onChange={e => setProcessAllSheets(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>Proses Semua Sheet ({inspectResult.sheetNames.length} sheet sekaligus)</span>
            </label>

            <div>
              <label className="block text-[9px] font-bold text-slate-500 mb-1">
                Kolom Pencarian Nama Entitas / Sekolah Target (bisa pilih lebih dari 1):
              </label>
              <div className="max-h-28 overflow-y-auto grid grid-cols-2 gap-1 p-1.5 bg-white rounded-lg border border-slate-200">
                {targetHeaders.map((cell, idx) => (
                  <label key={idx} className="flex items-center gap-1.5 text-[10px] text-slate-700 cursor-pointer truncate">
                    <input
                      type="checkbox"
                      checked={targetKeyCols1.includes(idx)}
                      onChange={() => toggleTargetKeyCol1(idx)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span className="truncate">{cell ? `${cell} (Kol ${idx + 1})` : `Kolom ${idx + 1}`}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[9px] font-bold text-slate-500 mb-1">
                Kolom Kegiatan / Usulan Target (dicocokkan dengan Kamus Frasa):
              </label>
              <select
                value={targetKeyCol2}
                onChange={e => setTargetKeyCol2(parseInt(e.target.value, 10))}
                className="w-full h-8 px-2 rounded-lg border border-slate-200 font-semibold text-slate-700 bg-white text-xs"
              >
                <option value={-1}>-- Pilih Kolom Usulan / Kegiatan --</option>
                {targetHeaders.map((cell, idx) => (
                  <option key={idx} value={idx}>
                    {cell ? `${cell} (Kolom ${idx + 1})` : `Kolom ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[9px] font-bold text-slate-500 mb-1">Filter Wilayah Target:</label>
                <select
                  value={targetRegionMode}
                  onChange={e => setTargetRegionMode(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-slate-200 font-semibold text-slate-700 bg-white text-[11px]"
                >
                  <option value="sheet_name">Nama Sheet (= Kecamatan)</option>
                  <option value="none">Tanpa Filter Wilayah</option>
                  {targetHeaders.map((cell, idx) => (
                    <option key={idx} value={`col:${idx}`}>
                      Kolom: {cell || `Kol ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-500 mb-1">Mode Cocok Entitas:</label>
                <select
                  value={entityMatchMode}
                  onChange={e => setEntityMatchMode(e.target.value as 'flexible' | 'exact')}
                  className="w-full h-8 px-2 rounded-lg border border-slate-200 font-semibold text-slate-700 bg-white text-[11px]"
                >
                  <option value="flexible">Fleksibel (SDN=SD Negeri, 01=1)</option>
                  <option value="exact">Teks Sama Persis</option>
                </select>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 2. Kamus Frasa Selector */}
      <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-200/80 space-y-2">
        <label className="flex items-center gap-2 text-xs font-black text-indigo-900 cursor-pointer">
          <input
            type="checkbox"
            checked={usePhraseDict}
            onChange={e => setUsePhraseDict(e.target.checked)}
            className="rounded border-indigo-300 text-indigo-600"
          />
          <span>📚 Gunakan Kamus Frasa Manual (Kesamaan Makna Tanpa AI)</span>
        </label>
        {usePhraseDict && (
          <div className="grid grid-cols-2 gap-2">
            <select
              value={urusanFilter}
              onChange={e => setUrusanFilter(e.target.value)}
              className="h-8 px-2 rounded-lg border border-indigo-200 text-xs font-semibold bg-white"
            >
              <option value="ALL">Semua Urusan ({phraseGroups.length} grup)</option>
              {uniqueUrusan.map(u => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
            <select
              value={instansiFilter}
              onChange={e => setInstansiFilter(e.target.value)}
              className="h-8 px-2 rounded-lg border border-indigo-200 text-xs font-semibold bg-white"
            >
              <option value="ALL">Semua Instansi</option>
              {uniqueInstansi.map(i => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 3. Multi-File Sources */}
      <div className="p-3 bg-slate-100/70 rounded-xl border border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider">
            📂 2. File Sumber Sandingan ({sources.length} File)
          </span>
          <button
            type="button"
            onClick={addEmptySource}
            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1"
          >
            <Plus size={12} />
            <span>Tambah File Sumber</span>
          </button>
        </div>

        {sources.length === 0 && (
          <div className="text-[11px] text-slate-500 text-center py-3 bg-white rounded-lg border border-dashed border-slate-300">
            Klik <b>+ Tambah File Sumber</b> untuk mengunggah 1 atau banyak file pembanding (misal Data Penanganan 2024, 2025, 2026).
          </div>
        )}

        {sources.map((src, sIdx) => {
          const srcHeaders = src.previewRows?.[src.headerRowIdx] || [];
          return (
            <div key={src.id} className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 truncate">
                  <FileSpreadsheet size={14} className="text-emerald-600 shrink-0" />
                  <span className="truncate">
                    File #{sIdx + 1}: {src.fileName || 'Belum dipilih'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeSource(src.id)}
                  className="p-1 text-slate-400 hover:text-red-600"
                  title="Hapus file sumber ini"
                >
                  <Trash2 size={13} />
                </button>
              </div>

              <label className="flex items-center justify-center gap-1.5 py-1.5 px-2 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-lg cursor-pointer text-[11px] font-bold text-slate-600">
                {src.inspecting ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                <span>{src.fileName ? 'Ganti File Sumber' : 'Pilih File Excel Sumber'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  onChange={e => {
                    const f = e.target.files?.[0];
                    if (f) inspectSourceFile(src.id, f, '');
                  }}
                />
              </label>

              {src.tempFileName && (
                <div className="space-y-1.5 pt-1 border-t border-slate-100">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500">Sheet Sumber:</label>
                      <select
                        value={src.selectedSheet}
                        onChange={e => inspectSourceFile(src.id, null, src.tempFileName, e.target.value, src.headerRowIdx)}
                        className="w-full h-7 px-1.5 rounded border border-slate-200 text-[11px] bg-white"
                      >
                        {src.sheetNames.map(n => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500">Baris Header (ke-):</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={src.headerRowIdx + 1}
                        onChange={e => {
                          const val = Math.max(0, (parseInt(e.target.value, 10) || 1) - 1);
                          setSources(prev => prev.map(x => (x.id === src.id ? { ...x, headerRowIdx: val } : x)));
                        }}
                        className="w-full h-7 px-2 rounded border border-slate-200 text-[11px] bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500">Kolom Entitas / Sekolah:</label>
                      <select
                        value={src.keyCol1}
                        onChange={e => {
                          const val = parseInt(e.target.value, 10);
                          setSources(prev => prev.map(x => (x.id === src.id ? { ...x, keyCol1: val } : x)));
                        }}
                        className="w-full h-7 px-1.5 rounded border border-slate-200 text-[11px] bg-white"
                      >
                        <option value={-1}>-- Pilih Kolom --</option>
                        {srcHeaders.map((c: any, idx: number) => (
                          <option key={idx} value={idx}>{c ? `${c} (Kol ${idx + 1})` : `Kolom ${idx + 1}`}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500">Kolom Detail Kegiatan:</label>
                      <select
                        value={src.keyCol2}
                        onChange={e => {
                          const val = parseInt(e.target.value, 10);
                          setSources(prev => prev.map(x => (x.id === src.id ? { ...x, keyCol2: val } : x)));
                        }}
                        className="w-full h-7 px-1.5 rounded border border-slate-200 text-[11px] bg-white"
                      >
                        <option value={-1}>-- Pilih Kolom --</option>
                        {srcHeaders.map((c: any, idx: number) => (
                          <option key={idx} value={idx}>{c ? `${c} (Kol ${idx + 1})` : `Kolom ${idx + 1}`}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500">Kolom Kegiatan Cadangan:</label>
                      <select
                        value={src.keyCol2Fallback}
                        onChange={e => {
                          const val = parseInt(e.target.value, 10);
                          setSources(prev => prev.map(x => (x.id === src.id ? { ...x, keyCol2Fallback: val } : x)));
                        }}
                        className="w-full h-7 px-1.5 rounded border border-slate-200 text-[11px] bg-white"
                      >
                        <option value={-1}>-- Opsional --</option>
                        {srcHeaders.map((c: any, idx: number) => (
                          <option key={idx} value={idx}>{c ? `${c} (Kol ${idx + 1})` : `Kolom ${idx + 1}`}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500">Kolom Wilayah / Kecamatan:</label>
                      <select
                        value={src.regionCol}
                        onChange={e => {
                          const val = parseInt(e.target.value, 10);
                          setSources(prev => prev.map(x => (x.id === src.id ? { ...x, regionCol: val } : x)));
                        }}
                        className="w-full h-7 px-1.5 rounded border border-slate-200 text-[11px] bg-white"
                      >
                        <option value={-1}>-- Opsional --</option>
                        {srcHeaders.map((c: any, idx: number) => (
                          <option key={idx} value={idx}>{c ? `${c} (Kol ${idx + 1})` : `Kolom ${idx + 1}`}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 4. Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleRunSanding(true)}
          disabled={loadingPreview || downloading}
          className="py-2 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
        >
          {loadingPreview ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
          <span>Pratinjau Hasil</span>
        </button>
        <button
          type="button"
          onClick={() => handleRunSanding(false)}
          disabled={loadingPreview || downloading}
          className="py-2 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
        >
          {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          <span>Download Tercoret</span>
        </button>
      </div>

      {/* 5. Preview Table */}
      {previewData && (
        <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-800">
              Hasil Pratinjau: {previewData.totalMatched} Baris Cocok
            </span>
            <div className="flex flex-wrap gap-1">
              {Object.entries(previewData.matchBySource || {}).map(([k, v]: [string, any]) => (
                <span key={k} className="text-[10px] px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded-full font-bold">
                  {k}: {v}
                </span>
              ))}
            </div>
          </div>

          {Array.isArray(previewData.samples) && previewData.samples.length > 0 && (
            <div className="max-h-56 overflow-auto border border-slate-100 rounded-lg">
              <table className="w-full text-[10px] text-left">
                <thead className="bg-slate-50 text-slate-600 font-bold sticky top-0">
                  <tr>
                    <th className="p-1.5">Sheet / Baris</th>
                    <th className="p-1.5">Usulan Target</th>
                    <th className="p-1.5">Entitas / Lokasi</th>
                    <th className="p-1.5">Sumber Data Sandingan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewData.samples.map((s: any, i: number) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="p-1.5 font-semibold whitespace-nowrap">{s.sheet} #{s.rowNumber}</td>
                      <td className="p-1.5 line-through text-slate-500">{s.activity}</td>
                      <td className="p-1.5 line-through text-slate-500">{s.entityPreview}</td>
                      <td className="p-1.5 text-red-700 font-medium">{(s.sources || []).join(' ; ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SandingDataPanel;
