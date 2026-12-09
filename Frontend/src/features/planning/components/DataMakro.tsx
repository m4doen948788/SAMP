import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@/src/services/api';
import { 
  FileSpreadsheet, 
  Plus, 
  Trash2, 
  Search, 
  Loader2, 
  Download, 
  Eye, 
  ShieldCheck, 
  Lock, 
  Edit2, 
  Save, 
  X,
  RefreshCw,
  BarChart3,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  TrendingUp,
  Tag,
  History,
  Users,
  UserCheck,
  Check,
  Sigma,
  ClipboardEdit,
  Link2,
  ExternalLink
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { BapperidaCurvesHeader, BapperidaSymbol } from '@/src/components/shared/BapperidaBrand';
import { SearchableSelect } from '@/src/features/common/components/SearchableSelect';

interface MacroIndicator {
  id: number;
  kode: string;
  nama_data: string;
  singkatan?: string | null;
  rumus?: string | null;
  definisi?: string | null;
  tematik_id: number | null;
  tematik_ids?: number[];
  sumber_data: string | null;
  sumber_url?: string | null;
  satuan_id: number | null;
  urutan: number;
  is_active: number;
  parent_id: number | null;
  parent_ids?: number[];
  sub_ids?: number[];
  tematik_nama?: string;
  satuan_nama?: string;
  nilai: Record<string, string>; 
  nilai_meta?: Record<string, {
    nilai: string;
    updated_at?: string;
    updated_by?: number | null;
    updated_by_nama?: string | null;
  }>;
  assigned_pegawai_ids?: number[];
  assigned_pegawai_names?: string[];
}

interface Satuan {
  id: number;
  satuan: string;
}

interface MacroHistoryItem {
  id: number;
  data_makro_id: number;
  action_type: 'nilai' | 'indikator' | 'pegawai';
  tahun: number | null;
  tipe: string | null;
  nilai_lama: string | null;
  nilai_baru: string | null;
  keterangan: string | null;
  actor_name: string;
  created_at: string;
}

const AVATAR_PALETTE = [
  'bg-blue-100 text-blue-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-violet-100 text-violet-700',
  'bg-rose-100 text-rose-700'
];

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatIndicatorName(row: { nama_data: string; singkatan?: string | null }): string {
  const abbr = (row.singkatan || '').trim();
  return abbr ? `${row.nama_data} - ${abbr}` : row.nama_data;
}

interface AddMacroFormState {
  nama_data: string;
  singkatan: string;
  rumus: string;
  definisi: string;
  satuan_id: number | null;
  sumber_data: string;
  sumber_url: string;
  tematik_ids: number[];
  parent_ids: number[];
  pegawai_ids: number[];
}

interface MacroFieldHeights {
  rumus: number;
  definisi: number;
}

interface WorkLinkOption {
  id: number;
  nama_aplikasi: string;
  url: string;
  sumber?: string | null;
  asal_instansi?: string | null;
}

const WorkLinkUrlPickerButton: React.FC<{
  onSelect: (item: WorkLinkOption) => void;
}> = ({ onSelect }) => {
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState<WorkLinkOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open || links.length > 0) return;
    let mounted = true;
    setLoading(true);
    api.aplikasiExternal
      .getAll()
      .then((res: any) => {
        if (!mounted) return;
        if (res?.success && Array.isArray(res.data)) {
          setLinks(res.data.filter((x: any) => x.url && x.url !== '#'));
        }
      })
      .catch((err: any) => console.error('Failed to load directory links:', err))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [open, links.length]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return links;
    return links.filter(
      l =>
        (l.nama_aplikasi || '').toLowerCase().includes(q) ||
        (l.url || '').toLowerCase().includes(q) ||
        (l.sumber || l.asal_instansi || '').toLowerCase().includes(q)
    );
  }, [links, search]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSearch('');
          setOpen(true);
        }}
        className="px-3 py-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
        title="Pilih URL dari Direktori Link"
      >
        <Link2 size={14} />
        <span>Pilih dari Direktori</span>
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[100030] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setOpen(false)}
          >
            <div
              className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[80vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <Link2 size={16} className="text-blue-600" />
                  <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                    Pilih dari Direktori Link
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-4 border-b border-slate-100">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    autoFocus
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama aplikasi, sumber, atau URL..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-400"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                {loading ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                    <Loader2 size={16} className="animate-spin text-blue-600" />
                    <span>Memuat direktori link...</span>
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Tidak ada tautan yang cocok ditemukan.
                  </div>
                ) : (
                  filtered.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelect(item);
                        setOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-blue-50/60 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">
                          {item.nama_aplikasi}
                        </div>
                        <div className="text-[11px] text-blue-600 font-mono truncate">
                          {item.url}
                        </div>
                        {(item.sumber || item.asal_instansi) && (
                          <div className="text-[10px] text-slate-400 truncate">
                            Sumber: {item.sumber || item.asal_instansi}
                          </div>
                        )}
                      </div>
                      <ExternalLink size={13} className="text-slate-300 shrink-0" />
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

interface AddMacroIndicatorModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  satuans: Satuan[];
  tematiks: Tematik[];
  pegawaiList: Array<{ id: number; nama_lengkap: string }>;
  indicators: MacroIndicator[];
  fieldHeights: MacroFieldHeights;
  onResizeField: (field: 'rumus' | 'definisi', height: number) => void;
  onClose: () => void;
  onSubmit: (form: AddMacroFormState) => void;
}

const AddMacroIndicatorModal = React.memo(function AddMacroIndicatorModal({
  isOpen,
  isSubmitting,
  satuans,
  tematiks,
  pegawaiList,
  indicators,
  fieldHeights,
  onResizeField,
  onClose,
  onSubmit
}: AddMacroIndicatorModalProps) {
  const [form, setForm] = useState<AddMacroFormState>({
    nama_data: '',
    singkatan: '',
    rumus: '',
    definisi: '',
    satuan_id: null,
    sumber_data: '',
    sumber_url: '',
    tematik_ids: [],
    parent_ids: [],
    pegawai_ids: []
  });

  useEffect(() => {
    if (isOpen) {
      setForm({
        nama_data: '',
        singkatan: '',
        rumus: '',
        definisi: '',
        satuan_id: null,
        sumber_data: '',
        sumber_url: '',
        tematik_ids: [],
        parent_ids: [],
        pegawai_ids: []
      });
    }
  }, [isOpen]);

  const parentOptions = useMemo(
    () =>
      indicators
        .slice()
        .sort((a, b) => (a.nama_data || '').localeCompare(b.nama_data || '', 'id', { sensitivity: 'base' }))
        .map(ind => ({
          id: ind.id,
          label: formatIndicatorName(ind)
        })),
    [indicators]
  );

  const rumusRef = useRef<HTMLTextAreaElement | null>(null);
  const definisiRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen || typeof ResizeObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const syncHeights = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (rumusRef.current) onResizeField('rumus', rumusRef.current.offsetHeight);
        if (definisiRef.current) onResizeField('definisi', definisiRef.current.offsetHeight);
      }, 250);
    };
    const obs = new ResizeObserver(syncHeights);
    if (rumusRef.current) obs.observe(rumusRef.current);
    if (definisiRef.current) obs.observe(definisiRef.current);
    return () => {
      obs.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [isOpen, onResizeField]);

  if (!isOpen) return null;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama_data.trim() || isSubmitting) return;
    if (rumusRef.current) onResizeField('rumus', rumusRef.current.offsetHeight);
    if (definisiRef.current) onResizeField('definisi', definisiRef.current.offsetHeight);
    onSubmit(form);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-7 py-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
              style={{ backgroundColor: 'var(--theme-color-1, #0097fe)' }}
            >
              <Plus size={20} strokeWidth={2.5} />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-800 tracking-tight">Tambah Data Makro Baru</h3>
              <p className="text-xs text-slate-500 font-medium">Indikator baru akan otomatis diurutkan sesuai abjad pada tabel Data Makro</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !isSubmitting && onClose()}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-all cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleFormSubmit} className="p-7 flex-1 overflow-y-auto custom-scrollbar space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Nama Indikator Makro <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  autoFocus
                  placeholder="Contoh: Indeks Pembangunan Manusia"
                  value={form.nama_data}
                  onChange={(e) => setForm(prev => ({ ...prev, nama_data: e.target.value }))}
                  className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Singkatan</label>
                <input
                  type="text"
                  placeholder="Contoh: IPM, UHH, RLS, HLS, PDRB"
                  value={form.singkatan}
                  onChange={(e) => setForm(prev => ({ ...prev, singkatan: e.target.value }))}
                  className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">Satuan Metrik</label>
                  <select
                    value={form.satuan_id || ''}
                    onChange={(e) => setForm(prev => ({ ...prev, satuan_id: e.target.value ? Number(e.target.value) : null }))}
                    className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none cursor-pointer"
                  >
                    <option value="">- Pilih Satuan -</option>
                    {satuans.map(s => (
                      <option key={s.id} value={s.id}>{s.satuan}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">Sumber Data</label>
                  <input
                    type="text"
                    placeholder="Contoh: BPS / Walidata"
                    value={form.sumber_data}
                    onChange={(e) => setForm(prev => ({ ...prev, sumber_data: e.target.value }))}
                    className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">URL Sumber Data (Opsional)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    placeholder="Contoh: https://sultra.bps.go.id/..."
                    value={form.sumber_url}
                    onChange={(e) => setForm(prev => ({ ...prev, sumber_url: e.target.value }))}
                    className="flex-1 min-w-0 p-3 bg-white border border-slate-300 rounded-xl text-sm font-medium text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                  />
                  <WorkLinkUrlPickerButton
                    onSelect={(item) =>
                      setForm(prev => ({
                        ...prev,
                        sumber_url: item.url,
                        sumber_data: prev.sumber_data.trim()
                          ? prev.sumber_data
                          : item.sumber || item.asal_instansi || item.nama_aplikasi || '',
                      }))
                    }
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Rumus</label>
                <textarea
                  ref={rumusRef}
                  placeholder="Contoh: (Jumlah Penduduk Miskin / Total Penduduk) × 100%"
                  value={form.rumus}
                  onChange={(e) => setForm(prev => ({ ...prev, rumus: e.target.value }))}
                  style={{ height: `${fieldHeights.rumus}px`, minHeight: '64px', maxHeight: '420px' }}
                  className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none resize-y"
                />
              </div>
            </div>

            <div className="space-y-4 bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Jadikan Sub dari Indikator (Opsional)
                </label>
                <SearchableSelect
                  value={form.parent_ids}
                  onChange={(val: any) => setForm(prev => ({ ...prev, parent_ids: val }))}
                  options={parentOptions}
                  label="Pilih indikator induk (jika ini sub-indikator)..."
                  keyField="id"
                  displayField="label"
                  multiple
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Tagging Prioritas / Tematik
                </label>
                <SearchableSelect
                  value={form.tematik_ids}
                  onChange={(val: any) => setForm(prev => ({ ...prev, tematik_ids: val }))}
                  options={tematiks}
                  label="Pilih satu atau beberapa tematik..."
                  keyField="id"
                  displayField="nama"
                  multiple
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Pegawai Penanggung Jawab
                </label>
                <SearchableSelect
                  value={form.pegawai_ids}
                  onChange={(val: any) => setForm(prev => ({ ...prev, pegawai_ids: val }))}
                  options={pegawaiList}
                  label="Pilih satu atau beberapa pegawai penanggung jawab..."
                  keyField="id"
                  displayField="nama_lengkap"
                  multiple
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Definisi / Keterangan</label>
                <textarea
                  ref={definisiRef}
                  placeholder="Jelaskan definisi operasional atau keterangan indikator..."
                  value={form.definisi}
                  onChange={(e) => setForm(prev => ({ ...prev, definisi: e.target.value }))}
                  style={{ height: `${fieldHeights.definisi}px`, minHeight: '72px', maxHeight: '420px' }}
                  className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none resize-y"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 rounded-xl text-sm font-black text-white shadow-md hover:brightness-95 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--theme-color-1, #0097fe)' }}
            >
              {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} strokeWidth={2.5} />}
              <span>Simpan Data Makro</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
});

interface Tematik {
  id: number;
  nama: string;
}

interface EditMacroFormState extends AddMacroFormState {
  id: number;
}

interface EditMacroIndicatorModalProps {
  row: MacroIndicator | null;
  isSubmitting: boolean;
  satuans: Satuan[];
  tematiks: Tematik[];
  pegawaiList: Array<{ id: number; nama_lengkap: string }>;
  indicators: MacroIndicator[];
  fieldHeights: MacroFieldHeights;
  onResizeField: (field: 'rumus' | 'definisi', height: number) => void;
  onClose: () => void;
  onSubmit: (form: EditMacroFormState) => void;
}

const EditMacroIndicatorModal = React.memo(function EditMacroIndicatorModal({
  row,
  isSubmitting,
  satuans,
  tematiks,
  pegawaiList,
  indicators,
  fieldHeights,
  onResizeField,
  onClose,
  onSubmit
}: EditMacroIndicatorModalProps) {
  const [form, setForm] = useState<EditMacroFormState>({
    id: 0,
    nama_data: '',
    singkatan: '',
    rumus: '',
    definisi: '',
    satuan_id: null,
    sumber_data: '',
    sumber_url: '',
    tematik_ids: [],
    parent_ids: [],
    pegawai_ids: []
  });

  useEffect(() => {
    if (row) {
      setForm({
        id: row.id,
        nama_data: row.nama_data || '',
        singkatan: row.singkatan || '',
        rumus: row.rumus || '',
        definisi: row.definisi || '',
        satuan_id: row.satuan_id ?? null,
        sumber_data: row.sumber_data || '',
        sumber_url: row.sumber_url || '',
        tematik_ids: row.tematik_ids || (row.tematik_id ? [row.tematik_id] : []),
        parent_ids: row.sub_ids || [],
        pegawai_ids: row.assigned_pegawai_ids || []
      });
    }
  }, [row]);

  const subOptions = useMemo(
    () =>
      indicators
        .filter(ind => ind.id !== row?.id)
        .slice()
        .sort((a, b) => (a.nama_data || '').localeCompare(b.nama_data || '', 'id', { sensitivity: 'base' }))
        .map(ind => ({
          id: ind.id,
          label: formatIndicatorName(ind)
        })),
    [indicators, row?.id]
  );

  const rumusRef = useRef<HTMLTextAreaElement | null>(null);
  const definisiRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!row || typeof ResizeObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const syncHeights = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (rumusRef.current) onResizeField('rumus', rumusRef.current.offsetHeight);
        if (definisiRef.current) onResizeField('definisi', definisiRef.current.offsetHeight);
      }, 250);
    };
    const obs = new ResizeObserver(syncHeights);
    if (rumusRef.current) obs.observe(rumusRef.current);
    if (definisiRef.current) obs.observe(definisiRef.current);
    return () => {
      obs.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [row, onResizeField]);

  if (!row) return null;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama_data.trim() || isSubmitting) return;
    if (rumusRef.current) onResizeField('rumus', rumusRef.current.offsetHeight);
    if (definisiRef.current) onResizeField('definisi', definisiRef.current.offsetHeight);
    onSubmit(form);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-7 sm:px-8 py-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
              style={{ backgroundColor: 'var(--theme-color-1, #0097fe)' }}
            >
              <Edit2 size={18} strokeWidth={2.3} />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-800 tracking-tight">Edit Indikator Data Makro</h3>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                Perbarui informasi indikator, rumus, definisi, dan pengelompokan sub-indikator
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !isSubmitting && onClose()}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-all cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-7 sm:p-8 flex-1 overflow-y-auto custom-scrollbar flex flex-col justify-between">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Nama Indikator Makro <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={form.nama_data}
                  onChange={(e) => setForm(prev => ({ ...prev, nama_data: e.target.value }))}
                  className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Singkatan</label>
                <input
                  type="text"
                  placeholder="Contoh: IPM, UHH, RLS, HLS, PDRB"
                  value={form.singkatan}
                  onChange={(e) => setForm(prev => ({ ...prev, singkatan: e.target.value }))}
                  className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">Satuan Metrik</label>
                  <select
                    value={form.satuan_id || ''}
                    onChange={(e) => setForm(prev => ({ ...prev, satuan_id: e.target.value ? Number(e.target.value) : null }))}
                    className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none cursor-pointer"
                  >
                    <option value="">- Pilih Satuan -</option>
                    {satuans.map(s => (
                      <option key={s.id} value={s.id}>{s.satuan}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">Sumber Data</label>
                  <input
                    type="text"
                    placeholder="Contoh: BPS / Walidata"
                    value={form.sumber_data}
                    onChange={(e) => setForm(prev => ({ ...prev, sumber_data: e.target.value }))}
                    className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">URL Sumber Data (Opsional)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    placeholder="Contoh: https://sultra.bps.go.id/..."
                    value={form.sumber_url}
                    onChange={(e) => setForm(prev => ({ ...prev, sumber_url: e.target.value }))}
                    className="flex-1 min-w-0 p-3 bg-white border border-slate-300 rounded-xl text-sm font-medium text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                  />
                  <WorkLinkUrlPickerButton
                    onSelect={(item) =>
                      setForm(prev => ({
                        ...prev,
                        sumber_url: item.url,
                        sumber_data: prev.sumber_data.trim()
                          ? prev.sumber_data
                          : item.sumber || item.asal_instansi || item.nama_aplikasi || '',
                      }))
                    }
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Rumus</label>
                <textarea
                  ref={rumusRef}
                  placeholder="Contoh: (Jumlah Penduduk Miskin / Total Penduduk) × 100%"
                  value={form.rumus}
                  onChange={(e) => setForm(prev => ({ ...prev, rumus: e.target.value }))}
                  style={{ height: `${fieldHeights.rumus}px`, minHeight: '64px', maxHeight: '420px' }}
                  className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none resize-y"
                />
              </div>
            </div>

            <div className="space-y-5 bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 sm:p-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Pilih Sub Indikator (Bisa Pilih Lebih Dari Satu)
                </label>
                <SearchableSelect
                  value={form.parent_ids}
                  onChange={(val: any) => setForm(prev => ({ ...prev, parent_ids: val }))}
                  options={subOptions}
                  label="Pilih satu atau beberapa sub indikator..."
                  keyField="id"
                  displayField="label"
                  multiple
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Tagging Prioritas / Tematik (Bisa Pilih Lebih Dari Satu)
                </label>
                <SearchableSelect
                  value={form.tematik_ids}
                  onChange={(val: any) => setForm(prev => ({ ...prev, tematik_ids: val }))}
                  options={tematiks}
                  label="Pilih satu atau beberapa tematik..."
                  keyField="id"
                  displayField="nama"
                  multiple
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-sm font-bold text-slate-700">
                    Pegawai Penanggung Jawab
                  </label>
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-400">
                    <Lock size={11} />
                    <span>Dikunci</span>
                  </span>
                </div>
                <SearchableSelect
                  value={form.pegawai_ids}
                  onChange={() => {}}
                  options={pegawaiList}
                  label="Pegawai penanggung jawab..."
                  keyField="id"
                  displayField="nama_lengkap"
                  multiple
                  disabled
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Definisi / Keterangan</label>
                <textarea
                  ref={definisiRef}
                  placeholder="Jelaskan definisi operasional atau keterangan indikator..."
                  value={form.definisi}
                  onChange={(e) => setForm(prev => ({ ...prev, definisi: e.target.value }))}
                  style={{ height: `${fieldHeights.definisi}px`, minHeight: '72px', maxHeight: '420px' }}
                  className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none resize-y"
                />
              </div>
            </div>
          </div>

          <div className="pt-5 mt-7 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-5 py-3 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-3 rounded-xl text-sm font-black text-white shadow-md hover:brightness-95 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--theme-color-1, #0097fe)' }}
            >
              {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} strokeWidth={2.5} />}
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
});

export const DataMakro: React.FC = () => {
  const { user } = useAuth();
  const userProfilId = user?.profil_pegawai_id; 
  const userRoleId = Number(user?.tipe_user_id || 0);
  const userRoleName = (user?.tipe_user_nama || '').toLowerCase();
  const userJabatanName = (user?.jabatan_nama || '').toLowerCase();
  const userBidangName = (user?.bidang_nama || '').toLowerCase();
  const userBidangSingkatan = (user?.bidang_singkatan || '').toLowerCase();

  // Akses mengubah data makro:
  // 1. Admin Instansi: Superadmin, Admin Instansi, Superadmin instansi, Admin Bapperida
  const isAdminInstansi = [1, 2, 7, 8].includes(userRoleId) || userRoleName.includes('admin');

  // 2. Kepala Badan: Role Kepala Badan Bapperida (ID 5) / Jabatan Kepala Badan
  const isKepalaBadan = userRoleId === 5 || 
    userRoleName.includes('kepala badan') || 
    userJabatanName.includes('kepala badan') ||
    (userJabatanName === 'kepala' && (Number(user?.instansi_id) === 2 || (user?.instansi_nama || '').toLowerCase().includes('bapperida')));

  // 3. Sekretariat Badan: Bidang Sekretariat / Jabatan Sekretaris
  const isSekretariatBadan = userBidangName.includes('sekretariat') || 
    userBidangSingkatan.includes('sekret') || 
    userJabatanName.includes('sekretaris');

  // Global authorized editor
  const isGlobalMacroEditor = isAdminInstansi || isKepalaBadan || isSekretariatBadan;

  // View & Control States
  const [viewMode, setViewMode] = useState<'target' | 'realisasi'>('realisasi');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyMyAssigned, setOnlyMyAssigned] = useState(false);
  const [showRumusCol, setShowRumusCol] = useState(false);

  // Period / Year Configuration
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const [periodPreset, setPeriodPreset] = useState<'rpjmd' | 'all'>('all');
  
  const { startYear, endYear } = useMemo(() => {
    if (periodPreset === 'rpjmd') {
      return { startYear: 2025, endYear: 2030 };
    }
    // 'all'
    if (viewMode === 'realisasi') {
      return { startYear: 2016, endYear: currentYear };
    } else {
      return { startYear: 2016, endYear: 2030 };
    }
  }, [periodPreset, viewMode, currentYear]);

  const years = useMemo(() => {
    return Array.from({ length: endYear - startYear + 1 }, (_, i) => startYear + i);
  }, [startYear, endYear]);

  // Data & Control States
  const [data, setData] = useState<MacroIndicator[]>([]);
  const [tematiks, setTematiks] = useState<Tematik[]>([]);
  const [satuans, setSatuans] = useState<Satuan[]>([]);
  const [otoritasList, setOtoritasList] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  
  // Row Editing & History Modal
  const [editingRowId, setEditingRowId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<MacroIndicator | null>(null);
  const [openTematikPopoverId, setOpenTematikPopoverId] = useState<number | null>(null); const pendingFocusRowIdRef = useRef<number | null>(null); const rowRefs = useRef<Record<number, HTMLTableRowElement | null>>({}); const nameInputRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});
  const [historyModalRow, setHistoryModalRow] = useState<MacroIndicator | null>(null);
  const [historyItems, setHistoryItems] = useState<MacroHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Add Data Makro Modal & 3-second Row Highlight
  const [showAddModal, setShowAddModal] = useState(false);
  const [isCreatingMacro, setIsCreatingMacro] = useState(false);
  const [editModalRow, setEditModalRow] = useState<MacroIndicator | null>(null);
  const [isUpdatingMacroMeta, setIsUpdatingMacroMeta] = useState(false);
  const [pegawaiList, setPegawaiList] = useState<Array<{ id: number; nama_lengkap: string }>>([]);
  const [highlightedRowId, setHighlightedRowId] = useState<number | null>(null);

  // Persisted vertical heights for Rumus & Definisi textareas per user
  const fieldHeightsStorageKey = useMemo(
    () => (user?.id ? `data_makro_field_heights_${user.id}` : 'data_makro_field_heights_guest'),
    [user?.id]
  );
  const [fieldHeights, setFieldHeights] = useState<MacroFieldHeights>(() => {
    try {
      const key = user?.id ? `data_makro_field_heights_${user.id}` : 'data_makro_field_heights_guest';
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          rumus: typeof parsed?.rumus === 'number' ? parsed.rumus : 76,
          definisi: typeof parsed?.definisi === 'number' ? parsed.definisi : 96
        };
      }
    } catch {}
    return { rumus: 76, definisi: 96 };
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user?.id) return;
      try {
        const res = await api.dataMakro.getUserFieldHeights();
        if (!cancelled && res && res.success && res.data) {
          const next: MacroFieldHeights = {
            rumus: typeof res.data.rumus === 'number' ? res.data.rumus : 76,
            definisi: typeof res.data.definisi === 'number' ? res.data.definisi : 96
          };
          setFieldHeights(next);
          try {
            localStorage.setItem(fieldHeightsStorageKey, JSON.stringify(next));
          } catch {}
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, fieldHeightsStorageKey]);

  const handleResizeField = useCallback(
    (field: 'rumus' | 'definisi', rawHeight: number) => {
      const clamped = Math.min(480, Math.max(60, Math.round(rawHeight)));
      setFieldHeights(prev => {
        if (prev[field] === clamped) return prev;
        const next = { ...prev, [field]: clamped };
        try {
          localStorage.setItem(fieldHeightsStorageKey, JSON.stringify(next));
        } catch {}
        if (user?.id) {
          api.dataMakro.saveUserFieldHeights(next).catch(() => {});
        }
        return next;
      });
    },
    [fieldHeightsStorageKey, user?.id]
  );

  // Persisted Expand/Collapse state per user (default: all expanded => collapsedIds = [])
  const collapsedStorageKey = useMemo(
    () => (user?.id ? `data_makro_collapsed_ids_${user.id}` : 'data_makro_collapsed_ids_guest'),
    [user?.id]
  );
  const [collapsedParentIds, setCollapsedParentIds] = useState<number[]>(() => {
    try {
      const key = user?.id ? `data_makro_collapsed_ids_${user.id}` : 'data_makro_collapsed_ids_guest';
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.map(Number).filter(n => !Number.isNaN(n));
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user?.id) return;
      try {
        const res = await api.dataMakro.getUserCollapsed();
        if (!cancelled && res && res.success && Array.isArray(res.data)) {
          const ids = res.data.map(Number).filter((n: number) => !Number.isNaN(n));
          setCollapsedParentIds(ids);
          try {
            localStorage.setItem(collapsedStorageKey, JSON.stringify(ids));
          } catch {}
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, collapsedStorageKey]);

  const toggleCollapseParent = useCallback(
    (parentId: number) => {
      setCollapsedParentIds(prev => {
        const exists = prev.includes(parentId);
        const next = exists ? prev.filter(id => id !== parentId) : [...prev, parentId];
        try {
          localStorage.setItem(collapsedStorageKey, JSON.stringify(next));
        } catch {}
        if (user?.id) {
          api.dataMakro.saveUserCollapsed(next).catch(() => {});
        }
        return next;
      });
    },
    [collapsedStorageKey, user?.id]
  );

  const handleOpenHistory = async (row: MacroIndicator) => {
    setHistoryModalRow(row);
    setHistoryItems([]);
    setHistoryLoading(true);
    try {
      const res = await api.dataMakro.getHistory(row.id);
      if (res && res.success && Array.isArray(res.data)) {
        setHistoryItems(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch data makro history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const fetchData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      // Fetch comprehensive range (2015 to 2035) so all historical and target data are always present in memory
      const fetchStart = Math.min(startYear, 2015);
      const fetchEnd = Math.max(endYear, 2035);
      const results = await Promise.allSettled([
        api.dataMakro.getWithNilai(fetchStart, fetchEnd),
        api.tematik.getAll(),
        api.satuan.getAll(),
        api.dataMakro.getOtoritas()
      ]);

      if (results[0].status === 'fulfilled' && results[0].value?.success) {
        setData(results[0].value.data || []);
      }
      if (results[1].status === 'fulfilled' && results[1].value?.success) {
        setTematiks(results[1].value.data || []);
      }
      if (results[2].status === 'fulfilled' && results[2].value?.success) {
        setSatuans(results[2].value.data || []);
      }
      if (results[3].status === 'fulfilled' && results[3].value?.success) {
        setOtoritasList((results[3].value.data || []).map((o: any) => o.profil_pegawai_id));
      }
    } catch (err) {
      console.error('Failed to fetch data makro:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [startYear, endYear]);

  useEffect(() => { fetchData(); }, [fetchData]); useEffect(() => { const targetId = pendingFocusRowIdRef.current; if (!targetId || editingRowId !== targetId) return; const rowEl = rowRefs.current[targetId]; const inputEl = nameInputRefs.current[targetId]; if (rowEl) { rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (inputEl) { setTimeout(() => { inputEl.focus(); inputEl.select(); }, 80); } pendingFocusRowIdRef.current = null; } }, [data, editingRowId]);

  // Authorization Logic: Akses mengubah data makro hanya bisa:
  // 1. Yang ditugaskan
  // 2. Admin instansi
  // 3. Sekretariat badan
  // 4. Kepala badan
  const isAuthorizedToAdd = useMemo(() => {
    if (isGlobalMacroEditor) return true;
    return otoritasList.includes(userProfilId || 0);
  }, [isGlobalMacroEditor, otoritasList, userProfilId]);

  const canEditIndicator = (row: MacroIndicator) => {
    return isAuthorizedToAdd;
  };

  const canEditValue = (row: MacroIndicator) => {
    if (isGlobalMacroEditor) return true;
    return !!row.assigned_pegawai_ids?.includes(userProfilId || 0);
  };

  // Row Edit Handlers
  const handleEditClick = (row: MacroIndicator) => {
    setEditingRowId(row.id);
    const cloned = JSON.parse(JSON.stringify(row)); setEditDraft({ ...cloned, nilai: cloned.nilai || {} });
  };

  const handleCancelEdit = () => {
    setEditingRowId(null);
    setEditDraft(null);
    setOpenTematikPopoverId(null);
  };

  const handleSaveRow = async () => {
    if (!editDraft || !editingRowId) return;
    const original = data.find(d => d.id === editingRowId);
    if (!original) return;

    setSaving(`row-${editingRowId}`);
    try {
      const promises = [];
      
      const metaChanged = ['nama_data', 'rumus', 'definisi', 'kode', 'tematik_id', 'tematik_ids', 'sumber_data', 'sumber_url', 'satuan_id'].some(
        k => (editDraft as Record<string, any>)[k] !== (original as Record<string, any>)[k]
      );
      if (metaChanged) {
        promises.push(api.dataMakro.update(editingRowId, editDraft));
      }

      for (const key of Object.keys(editDraft.nilai || {})) {
        if (editDraft.nilai?.[key] !== original.nilai?.[key]) {
          const [tahun, tipe] = key.split('_');
          promises.push(api.dataMakro.upsertNilai({
            data_makro_id: editingRowId,
            tahun: parseInt(tahun),
            tipe,
            nilai: editDraft.nilai[key]
          }));
        }
      }

      if (promises.length > 0) {
        const results = await Promise.all(promises);
        const failed = results.find((r: any) => r && r.success === false);
        if (failed) {
          alert(failed.message || failed.error || 'Gagal menyimpan perubahan');
          setSaving(null);
          return;
        }

        // Optimistic instant update in local state so values are guaranteed visible immediately
        setData(prev => prev.map(item => item.id === editingRowId ? { ...item, ...editDraft } : item));
        fetchData(true);
      }
      
      setEditingRowId(null);
      setEditDraft(null);
      setOpenTematikPopoverId(null);
    } catch (err: any) {
      console.error('Save failed:', err);
      alert('Terjadi kesalahan saat menyimpan: ' + (err.message || 'Silakan coba lagi'));
    } finally {
      setSaving(null);
    }
  };

  const handleDraftUpdate = (field: string, value: any) => {
    if (!editDraft) return;
    setEditDraft({ ...editDraft, [field]: value });
  };

  const formatSingleNumberId = (part: string): string => {
    const trimmed = part.trim();
    if (!trimmed) return '';
    const isNeg = trimmed.startsWith('-');
    const unsigned = isNeg ? trimmed.slice(1) : trimmed;
    // Hapus semua titik manual agar titik ribuan selalu terbentuk otomatis
    const noDots = unsigned.replace(/\./g, '');
    const commaIdx = noDots.indexOf(',');
    let intRaw = commaIdx === -1 ? noDots : noDots.slice(0, commaIdx);
    let decRaw = commaIdx === -1 ? '' : noDots.slice(commaIdx + 1).replace(/[^0-9]/g, '');
    intRaw = intRaw.replace(/[^0-9]/g, '');

    if (!intRaw && commaIdx !== -1) {
      intRaw = '0';
    }
    const formattedInt = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const prefix = isNeg ? '-' : '';
    if (commaIdx !== -1) {
      return `${prefix}${formattedInt},${decRaw}`;
    }
    return `${prefix}${formattedInt}`;
  };

  const formatAutoThousandsInput = (raw: string): string => {
    if (!raw) return '';
    // Biarkan nilai teks/kategori (mis. "N/A", "Sangat Inovatif", "85 (B)") apa adanya
    if (/[a-zA-Z()]/.test(raw)) return raw;

    // Tangani format rentang (mis. "100000-200000" atau "6,39-7,05")
    const dashIdx = raw.indexOf('-', 1);
    if (dashIdx !== -1) {
      const left = formatSingleNumberId(raw.slice(0, dashIdx));
      const right = formatSingleNumberId(raw.slice(dashIdx + 1));
      return `${left}-${right}`;
    }

    return formatSingleNumberId(raw);
  };

  const handleDraftNilaiUpdate = (tahun: number, value: string) => {
    if (!editDraft) return;
    const formatted = formatAutoThousandsInput(value);
    setEditDraft({
      ...editDraft,
      nilai: {
        ...editDraft.nilai,
        [`${tahun}_${viewMode}`]: formatted
      }
    });
  };

  const openAddModal = useCallback(() => {
    if (!isAuthorizedToAdd) return;
    setShowAddModal(true);
    if (pegawaiList.length === 0) {
      api.profilPegawai.getAll()
        .then((res: any) => {
          if (res && res.success && Array.isArray(res.data)) {
            setPegawaiList(res.data);
          }
        })
        .catch(() => {});
    }
  }, [isAuthorizedToAdd, pegawaiList.length]);

  const handleCloseAddModal = useCallback(() => {
    setShowAddModal(false);
  }, []);

  const openEditMetaModal = useCallback((row: MacroIndicator) => {
    setEditModalRow(row);
    if (pegawaiList.length === 0) {
      api.profilPegawai.getAll()
        .then((res: any) => {
          if (res && res.success && Array.isArray(res.data)) {
            setPegawaiList(res.data);
          }
        })
        .catch(() => {});
    }
  }, [pegawaiList.length]);

  const handleCloseEditMetaModal = useCallback(() => {
    setEditModalRow(null);
  }, []);

  const handleUpdateMacroMeta = useCallback(async (submittedForm: EditMacroFormState) => {
    if (!submittedForm.id || !submittedForm.nama_data.trim()) return;
    setIsUpdatingMacroMeta(true);
    try {
      const res = await api.dataMakro.update(submittedForm.id, {
        nama_data: submittedForm.nama_data.trim(),
        singkatan: submittedForm.singkatan.trim() || null,
        rumus: submittedForm.rumus.trim() || null,
        definisi: submittedForm.definisi.trim() || null,
        satuan_id: submittedForm.satuan_id ? Number(submittedForm.satuan_id) : null,
        sumber_data: submittedForm.sumber_data.trim(),
        sumber_url: submittedForm.sumber_url.trim() || null,
        tematik_ids: submittedForm.tematik_ids,
        sub_ids: submittedForm.parent_ids
      });
      if (res && res.success) {
        setEditModalRow(null);
        await fetchData(true);
      } else {
        alert(res?.message || 'Gagal menyimpan perubahan indikator');
      }
    } catch (err: any) {
      console.error('Update indicator failed:', err);
      alert('Terjadi kesalahan saat menyimpan: ' + (err.message || 'Silakan coba lagi'));
    } finally {
      setIsUpdatingMacroMeta(false);
    }
  }, [fetchData]);

  const handleCreateMacro = useCallback(async (submittedForm: AddMacroFormState) => {
    if (!isAuthorizedToAdd || !submittedForm.nama_data.trim()) return;
    setIsCreatingMacro(true);
    try {
      const payload = {
        nama_data: submittedForm.nama_data.trim(),
        singkatan: submittedForm.singkatan.trim() || null,
        rumus: submittedForm.rumus.trim() || null,
        definisi: submittedForm.definisi.trim() || null,
        kode: '',
        satuan_id: submittedForm.satuan_id ? Number(submittedForm.satuan_id) : null,
        sumber_data: submittedForm.sumber_data.trim(),
        sumber_url: submittedForm.sumber_url.trim() || null,
        tematik_ids: submittedForm.tematik_ids,
        parent_ids: submittedForm.parent_ids,
        urutan: data.length + 1,
        is_active: 1
      };
      const res = await api.dataMakro.create(payload);
      if (res.success) {
        if (res.data?.id && submittedForm.pegawai_ids.length > 0) {
          try {
            await api.dataMakro.setPegawai(Number(res.data.id), submittedForm.pegawai_ids);
          } catch {}
        }
        if (submittedForm.parent_ids.length > 0) {
          setCollapsedParentIds(prev => prev.filter(id => !submittedForm.parent_ids.includes(id)));
        }
        setSearchTerm('');
        setShowAddModal(false);
        await fetchData(true);
        if (res.data?.id) {
          setHighlightedRowId(Number(res.data.id));
        }
      } else {
        alert(res.message || 'Gagal menambahkan data makro');
      }
    } catch (err: any) {
      console.error('Create data makro failed:', err);
      alert('Terjadi kesalahan saat menyimpan: ' + (err.message || 'Silakan coba lagi'));
    } finally {
      setIsCreatingMacro(false);
    }
  }, [isAuthorizedToAdd, data.length, fetchData]);

  useEffect(() => {
    if (loading || data.length === 0) return;
    try {
      const focusRaw = sessionStorage.getItem('data_makro_focus_id');
      if (!focusRaw) return;
      sessionStorage.removeItem('data_makro_focus_id');
      const targetId = Number(focusRaw);
      if (Number.isNaN(targetId)) return;

      const targetRow = data.find(d => d.id === targetId);
      if (!targetRow) return;

      const parentIdsToExpand =
        targetRow.parent_ids && targetRow.parent_ids.length > 0
          ? targetRow.parent_ids
          : targetRow.parent_id
          ? [targetRow.parent_id]
          : [];
      if (parentIdsToExpand.length > 0) {
        setCollapsedParentIds(prev => prev.filter(id => !parentIdsToExpand.includes(id)));
      }
      setSearchTerm('');
      setOnlyMyAssigned(false);
      setHighlightedRowId(targetId);
    } catch {}
  }, [loading, data]);

  useEffect(() => {
    if (!highlightedRowId) return;
    const scrollTimer = setTimeout(() => {
      const el = rowRefs.current[highlightedRowId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    const clearTimer = setTimeout(() => {
      setHighlightedRowId(null);
    }, 3100);
    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(clearTimer);
    };
  }, [highlightedRowId, data]);

  const handleDeleteRow = async (id: number) => {
    const row = data.find(d => d.id === id);
    if (!row || !canEditIndicator(row) || !confirm('Hapus baris data makro ini dari spreadsheet?')) return;
    try {
      const res = await api.dataMakro.delete(id);
      if (res.success) fetchData(true);
    } catch (err) {
      console.error('Delete row failed:', err);
    }
  };

  // Filter & Sort Data (Hierarchical: Parents A-Z, Multi-parent Sub-indicators A-Z under each Parent)
  const filteredData = useMemo(() => {
    type DisplayRow = MacroIndicator & {
      _isSub?: boolean;
      _parentId?: number;
      _hasChildren?: boolean;
      _childCount?: number;
      _isExpanded?: boolean;
    };

    const byId = new Set(data.map(d => d.id));
    const childrenByParent = new Map<number, MacroIndicator[]>();
    const parents: MacroIndicator[] = [];

    for (const item of data) {
      const rawParents =
        item.parent_ids && item.parent_ids.length > 0
          ? item.parent_ids
          : item.parent_id
          ? [item.parent_id]
          : [];
      const validParents = rawParents.filter(pid => pid !== item.id && byId.has(pid));

      if (validParents.length > 0) {
        for (const pid of validParents) {
          const list = childrenByParent.get(pid) || [];
          list.push(item);
          childrenByParent.set(pid, list);
        }
      } else {
        parents.push(item);
      }
    }

    const sortAlpha = (a: MacroIndicator, b: MacroIndicator) =>
      (a.nama_data || '').localeCompare(b.nama_data || '', 'id', { sensitivity: 'base' });

    parents.sort(sortAlpha);
    const collapsedSet = new Set(collapsedParentIds);
    const q = searchTerm.trim().toLowerCase();

    const isAssigned = (d: MacroIndicator) =>
      Boolean(userProfilId && d.assigned_pegawai_ids?.includes(userProfilId));

    const matchesQuery = (d: MacroIndicator) => {
      if (onlyMyAssigned && !isAssigned(d)) return false;
      if (!q) return true;
      return (
        formatIndicatorName(d).toLowerCase().includes(q) ||
        d.nama_data.toLowerCase().includes(q) ||
        (d.singkatan && d.singkatan.toLowerCase().includes(q)) ||
        (d.kode && d.kode.toLowerCase().includes(q)) ||
        (d.tematik_nama && d.tematik_nama.toLowerCase().includes(q)) ||
        (d.sumber_data && d.sumber_data.toLowerCase().includes(q))
      );
    };

    const isFiltering = Boolean(q) || onlyMyAssigned;

    const result: DisplayRow[] = [];
    for (const parent of parents) {
      const children = (childrenByParent.get(parent.id) || []).slice().sort(sortAlpha);
      const hasChildren = children.length > 0;

      if (!isFiltering) {
        const isExpanded = !collapsedSet.has(parent.id);
        result.push({
          ...parent,
          _hasChildren: hasChildren,
          _childCount: children.length,
          _isExpanded: isExpanded
        });
        if (hasChildren && isExpanded) {
          for (const child of children) {
            result.push({ ...child, _isSub: true, _parentId: parent.id });
          }
        }
      } else {
        const parentMatches = matchesQuery(parent);
        const matchingChildren = children.filter(matchesQuery);
        if (parentMatches || matchingChildren.length > 0) {
          result.push({
            ...parent,
            _hasChildren: hasChildren,
            _childCount: children.length,
            _isExpanded: true
          });
          const childrenToShow = parentMatches && !onlyMyAssigned ? children : matchingChildren;
          for (const child of childrenToShow) {
            result.push({ ...child, _isSub: true, _parentId: parent.id });
          }
        }
      }
    }

    return result;
  }, [data, searchTerm, collapsedParentIds, onlyMyAssigned, userProfilId]);

  const myAssignedCount = useMemo(
    () => (userProfilId ? data.filter(d => d.assigned_pegawai_ids?.includes(userProfilId)).length : 0),
    [data, userProfilId]
  );

  // Export Spreadsheet CSV
  const handleExportCSV = () => {
    if (data.length === 0) return;
    const header = ['No', 'Indikator Makro', 'Tagging Tematik', 'Sumber Data', 'Satuan', ...years.map(y => `${y} (${viewMode})`)];
    const rows = filteredData.map((ind, idx) => {
      const vals = years.map(y => ind.nilai[`${y}_${viewMode}`] || '');
      return [
        idx + 1,
        `"${ind.nama_data.replace(/"/g, '""')}"`,
        `"${ind.tematik_nama || ''}"`,
        `"${ind.sumber_data || ''}"`,
        `"${ind.satuan_nama || ''}"`,
        ...vals.map(v => `"${v}"`)
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [header.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Data_Makro_Kabupaten_Bogor_${viewMode}_${startYear}-${endYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="w-full">
      {/* 1. SPREADSHEET APPLICATION WINDOW CONTAINER - FIXED FULL HEIGHT TO PREVENT PAGE SCROLL */}
      <div className="bg-white border border-slate-300 shadow-sm flex flex-col h-[calc(100vh-130px)] min-h-[520px] rounded-none overflow-hidden">
        
        {/* TOP RIBBON HEADER - SHARP EDGES, MULTI-COLOR GRADIENT, SILUET 'B' & ARTISTIC BRANDING */}
        <div 
          className="text-white px-4 sm:px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-black/15 shrink-0 transition-all duration-300 rounded-none relative overflow-hidden shadow-xs"
          style={{ 
            background: 'linear-gradient(135deg, var(--theme-color-4, #0069a3) 0%, #0284c7 50%, var(--theme-color-1, #0097fe) 100%)'
          }}
        >
          {/* 1. Subtle Multi-Color Ambient Glow Spots */}
          <div 
            className="absolute -top-12 -left-12 w-48 h-48 rounded-full pointer-events-none opacity-25 blur-2xl"
            style={{ backgroundColor: 'var(--theme-color-2, #009a19)' }}
          />
          <div 
            className="absolute -bottom-10 right-1/3 w-40 h-40 rounded-full pointer-events-none opacity-20 blur-xl"
            style={{ backgroundColor: 'var(--theme-color-3, #fe9600)' }}
          />

          {/* 2. Aesthetic Siluet Huruf 'b' Watermark (Subtle & Elegant) */}
          <div 
            className="absolute right-44 -bottom-6 pointer-events-none select-none opacity-[0.11] overflow-hidden hidden md:block"
            aria-hidden="true"
          >
            <img
              src="/bapperida-b-symbol.png"
              alt=""
              className="w-48 h-auto object-contain filter brightness-0 invert rotate-[-10deg]"
            />
          </div>

          {/* 3. Secondary Siluet 'b' Soft Watermark (Center Area) */}
          <div 
            className="absolute left-[340px] -top-6 pointer-events-none select-none opacity-[0.06] overflow-hidden hidden xl:block"
            aria-hidden="true"
          >
            <img
              src="/bapperida-b-symbol.png"
              alt=""
              className="w-32 h-auto object-contain filter brightness-0 invert rotate-[12deg]"
            />
          </div>

          {/* 4. Artistic Bapperida Multi-Color Waves on the Right Edge */}
          <BapperidaCurvesHeader className="opacity-40" />

          {/* 5. Signature Bottom 3.5px Multi-Color Accent Strip */}
          <div 
            className="absolute bottom-0 inset-x-0 h-[3.5px]"
            style={{
              background: 'linear-gradient(90deg, var(--theme-color-1, #0097fe) 0%, var(--theme-color-2, #009a19) 33%, var(--theme-color-3, #fe9600) 66%, var(--theme-color-4, #0069a3) 100%)'
            }}
          />

          {/* Left Title */}
          <div className="flex items-center gap-3 relative z-10">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-black tracking-wide text-white drop-shadow-xs">
                  Data Makro Kabupaten Bogor
                </h1>
                <span className="text-[9px] font-black px-1.5 py-0.5 rounded-xs bg-white/20 text-white border border-white/25 uppercase tracking-wider backdrop-blur-xs font-mono">
                  RPJMD MONITOR
                </span>
              </div>
              <p className="text-[11px] text-white/85 font-medium leading-tight">
                Lembar Kerja Indikator Makro Kabupaten Bogor • Bapperida
              </p>
            </div>
          </div>

          {/* Ribbon Toolbar Actions */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Search Filter in Ribbon */}
            <div className="relative w-36 sm:w-44">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/60 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari indikator..."
                className="w-full pl-8 pr-6 py-1 bg-black/20 hover:bg-black/30 focus:bg-white text-white focus:text-slate-800 placeholder:text-white/70 focus:placeholder:text-slate-400 border border-white/25 focus:border-white rounded-md text-xs outline-none transition-all shadow-inner"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-white/70 hover:text-white"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Tugas Saya Quick Filter */}
            {myAssignedCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyMyAssigned(prev => !prev)}
                className={`px-2.5 py-1 rounded-md text-[11px] flex items-center gap-1.5 transition-all cursor-pointer border ${
                  onlyMyAssigned
                    ? 'bg-white text-slate-800 border-white font-black shadow-2xs'
                    : 'bg-black/20 hover:bg-black/30 text-white border-white/25 font-bold'
                }`}
                style={onlyMyAssigned ? { color: 'var(--theme-color-1, #0097fe)' } : undefined}
                title="Tampilkan hanya indikator yang menjadi tanggung jawab saya"
              >
                <UserCheck size={12} />
                <span>Tugas Saya</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-black leading-tight ${
                    onlyMyAssigned ? 'bg-blue-100 text-blue-700' : 'bg-white/20 text-white'
                  }`}
                >
                  {myAssignedCount}
                </span>
              </button>
            )}

            {/* Period Range Dropdown */}
            <div className="relative">
              <select
                value={periodPreset}
                onChange={(e) => setPeriodPreset(e.target.value as 'rpjmd' | 'all')}
                className="bg-black/20 hover:bg-black/30 text-white font-bold text-xs py-1.5 pl-3 pr-8 rounded-md border border-white/25 outline-none cursor-pointer appearance-none shadow-inner transition-all"
                title="Pilih Rentang Periode Tahun"
              >
                <option value="rpjmd" className="text-slate-800 bg-white font-semibold">
                  2025–2030
                </option>
                <option value="all" className="text-slate-800 bg-white font-semibold">
                  {viewMode === 'realisasi'
                    ? `Semua Tahun (2016–${currentYear})`
                    : 'Semua Tahun (2016–2030)'}
                </option>
              </select>
              <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/70 pointer-events-none" />
            </div>

            {/* Target vs Realisasi Mode Toggle */}
            <div className="flex items-center bg-black/20 p-0.5 rounded-md border border-white/20 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setViewMode('realisasi')}
                className={`px-2.5 py-1 rounded-sm flex items-center gap-1 transition-all ${
                  viewMode === 'realisasi' ? 'bg-white text-slate-800 shadow-2xs font-black' : 'text-white/80 hover:text-white'
                }`}
              >
                <BarChart3 size={11} /> Realisasi
              </button>
              <button
                type="button"
                onClick={() => setViewMode('target')}
                className={`px-2.5 py-1 rounded-sm flex items-center gap-1 transition-all ${
                  viewMode === 'target' ? 'bg-white text-slate-800 shadow-2xs font-black' : 'text-white/80 hover:text-white'
                }`}
              >
                <Eye size={11} /> Target
              </button>
            </div>

            {/* Tambah Data Makro Button */}
            {isAuthorizedToAdd && (
              <button
                type="button"
                onClick={openAddModal}
                className="px-3 py-1 rounded-md bg-white hover:bg-slate-50 font-black text-[11px] flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                style={{ color: 'var(--theme-color-1, #0097fe)' }}
                title="Tambah data makro baru"
              >
                <Plus size={13} strokeWidth={2.5} />
                <span>Tambah Data Makro</span>
              </button>
            )}

            {/* Export CSV / Excel Button */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] flex items-center gap-1 transition-colors border border-white/25"
              title="Ekspor ke Berkas Spreadsheet CSV / Excel"
            >
              <Download size={12} />
              <span className="hidden sm:inline">Export Excel</span>
            </button>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => fetchData(true)}
              disabled={refreshing}
              className="p-1 rounded hover:bg-white/15 text-white transition-all"
              title="Segarkan data dari database"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* 2. SPREADSHEET TABLE GRID VIEW WITH FIXED FROZEN COLUMNS (NO BLEED/LEAK) */}
        <div className="flex-1 overflow-auto custom-scrollbar relative bg-white min-h-0">
          <table 
            className="border-separate border-spacing-0 text-xs font-mono w-full"
            style={{ tableLayout: 'fixed', minWidth: '100%' }}
          >
            {/* COMPACT & BALANCED COLUMN WIDTH SPECIFICATIONS (SHRINKS TO FIT SCREEN) */}
            <colgroup>
              <col style={{ width: '32px' }} />   {/* Col 0: # */}
              <col style={{ width: '265px' }} />  {/* Col 1: Indikator Kinerja Makro */}
              {showRumusCol && <col style={{ width: '240px' }} />} {/* Optional Col: Rumus & Definisi */}
              <col style={{ width: '58px' }} />   {/* Col 2: Satuan */}
              <col style={{ width: '80px' }} />   {/* Col 3: Sumber Data */}
              <col style={{ width: '56px' }} />   {/* Col 4: Tagging Tematik */}
              {years.map(y => (
                <col key={y} style={{ width: '76px' }} />
              ))}
              <col style={{ width: '72px' }} />   {/* Col Last: Aksi */}
            </colgroup>

            <thead>
              {/* STICKY THEME-BLENDED HEADER ROW */}
              <tr className="text-slate-700 text-xs font-bold sticky top-0 z-40 font-sans shadow-xs">
                {/* 1. # Row Number Header: sticky left-0, 32px */}
                <th 
                  className="border-r border-slate-300 py-2.5 text-center text-[10px] text-slate-500 sticky top-0 select-none"
                  style={{ 
                    position: 'sticky',
                    top: 0,
                    left: '0px', 
                    width: '32px', 
                    minWidth: '32px', 
                    maxWidth: '32px',
                    zIndex: 50,
                    backgroundColor: 'color-mix(in srgb, var(--theme-color-4, #0069a3) 8%, #ffffff)',
                    borderBottom: '2.5px solid var(--theme-color-4, #0069a3)'
                  }}
                >
                  <span className="font-mono font-bold text-slate-600">#</span>
                </th>

                {/* 2. Indikator Header: sticky left-[32px], 265px, with vertical divider shadow */}
                <th 
                  className="border-r-2 border-slate-300 py-2.5 px-2.5 text-left sticky top-0 shadow-[3px_0_5px_-2px_rgba(0,0,0,0.18)] select-none"
                  style={{ 
                    position: 'sticky',
                    top: 0,
                    left: '32px', 
                    width: '265px', 
                    minWidth: '265px', 
                    maxWidth: '265px',
                    zIndex: 50,
                    backgroundColor: 'color-mix(in srgb, var(--theme-color-1, #0097fe) 8%, #ffffff)',
                    borderBottom: '2.5px solid var(--theme-color-1, #0097fe)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-800 leading-tight">
                      Indikator Kinerja Makro
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRumusCol(prev => !prev)}
                      className={`p-1 rounded-md transition-all cursor-pointer shrink-0 border ${
                        showRumusCol
                          ? 'text-white border-transparent shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800 bg-white/70 hover:bg-white border-slate-200/80'
                      }`}
                      style={showRumusCol ? { backgroundColor: 'var(--theme-color-1, #0097fe)' } : undefined}
                      title={showRumusCol ? 'Tutup kolom Rumus & Definisi' : 'Tampilkan kolom Rumus & Definisi'}
                    >
                      <Sigma size={12} strokeWidth={2.5} />
                    </button>
                  </div>
                </th>

                {showRumusCol && (
                  <th
                    className="border-r border-slate-300 py-2.5 px-2.5 text-left sticky top-0 select-none"
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 40,
                      width: '240px',
                      minWidth: '240px',
                      maxWidth: '240px',
                      backgroundColor: 'color-mix(in srgb, var(--theme-color-1, #0097fe) 6%, #ffffff)',
                      borderBottom: '2.5px solid var(--theme-color-1, #0097fe)'
                    }}
                  >
                    <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-700">
                      Rumus & Definisi
                    </span>
                  </th>
                )}

                {/* 4. Satuan */}
                <th 
                  className="border-r border-slate-300 py-2.5 px-1 text-center sticky top-0 select-none"
                  style={{ 
                    position: 'sticky',
                    top: 0,
                    zIndex: 40,
                    width: '58px',
                    minWidth: '58px',
                    maxWidth: '58px',
                    backgroundColor: 'color-mix(in srgb, var(--theme-color-4, #0069a3) 6%, #ffffff)',
                    borderBottom: '2.5px solid var(--theme-color-4, #0069a3)'
                  }}
                >
                  <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-700">Satuan</span>
                </th>

                {/* 5. Sumber Data */}
                <th 
                  className="border-r border-slate-300 py-2.5 px-1.5 text-left sticky top-0 select-none"
                  style={{ 
                    position: 'sticky',
                    top: 0,
                    zIndex: 40,
                    width: '80px',
                    minWidth: '80px',
                    maxWidth: '80px',
                    backgroundColor: 'color-mix(in srgb, var(--theme-color-4, #0069a3) 6%, #ffffff)',
                    borderBottom: '2.5px solid var(--theme-color-4, #0069a3)'
                  }}
                >
                  <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-700">Sumber Data</span>
                </th>

                {/* 6. Tagging Tematik */}
                <th 
                  className="border-r border-slate-300 py-2.5 px-1 text-center sticky top-0 select-none"
                  style={{ 
                    position: 'sticky',
                    top: 0,
                    zIndex: 40,
                    width: '56px',
                    minWidth: '56px',
                    maxWidth: '56px',
                    backgroundColor: 'color-mix(in srgb, var(--theme-color-2, #009a19) 7%, #ffffff)',
                    borderBottom: '2.5px solid var(--theme-color-2, #009a19)'
                  }}
                >
                  <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-700">Tagging</span>
                </th>

                {/* 7. Dynamic Year Columns (Blend of Theme Accent by Mode) */}
                {years.map(year => {
                  const isThisYear = year === currentYear;
                  const isRealisasi = viewMode === 'realisasi';
                  const baseThemeColor = isRealisasi ? 'var(--theme-color-2, #009a19)' : 'var(--theme-color-3, #fe9600)';
                  const activeColor = isThisYear ? 'var(--theme-color-1, #0097fe)' : baseThemeColor;

                  return (
                    <th 
                      key={year} 
                      className="border-r border-slate-300 py-2.5 px-1.5 text-right sticky top-0 select-none"
                      style={{ 
                        position: 'sticky',
                        top: 0,
                        zIndex: 40,
                        width: '76px',
                        minWidth: '76px',
                        maxWidth: '76px',
                        backgroundColor: isThisYear 
                          ? 'color-mix(in srgb, var(--theme-color-1, #0097fe) 12%, #ffffff)'
                          : isRealisasi 
                            ? 'color-mix(in srgb, var(--theme-color-2, #009a19) 7%, #ffffff)' 
                            : 'color-mix(in srgb, var(--theme-color-3, #fe9600) 8%, #ffffff)',
                        borderBottom: `2.5px solid ${activeColor}`
                      }}
                    >
                      <span className={`text-[11px] font-black tabular-nums ${isThisYear ? 'text-blue-900' : 'text-slate-800'}`}>
                        {year}
                      </span>
                    </th>
                  );
                })}

                {/* 8. Aksi Header - NATURAL (NOT FROZEN RIGHT) */}
                <th 
                  className="border-r border-slate-300 py-2 px-0.5 text-center text-slate-700 font-extrabold text-[9.5px] uppercase sticky top-0 select-none"
                  style={{ 
                    position: 'sticky',
                    top: 0,
                    zIndex: 40,
                    width: '72px',
                    minWidth: '72px',
                    maxWidth: '72px',
                    backgroundColor: 'color-mix(in srgb, var(--theme-color-4, #0069a3) 8%, #ffffff)',
                    borderBottom: '2.5px solid var(--theme-color-4, #0069a3)'
                  }}
                >
                  Aksi
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={years.length + (showRumusCol ? 7 : 6)} className="p-12 text-center text-slate-400 font-sans border-b border-slate-200">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs font-bold">Memuat data lembar kerja spreadsheet...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredData.length === 0 ? (
                <tr>
                  <td colSpan={years.length + (showRumusCol ? 7 : 6)} className="p-12 text-center text-slate-400 italic font-sans border-b border-slate-200">
                    Tidak ada baris data yang ditemukan.
                  </td>
                </tr>
              ) : (
                filteredData.map((row, rowIdx) => {
                  const userCanEditDefinitions = canEditIndicator(row);
                  const userCanEditValues = canEditValue(row);
                  const isEditing = editingRowId === row.id;
                  const rowData = isEditing && editDraft ? editDraft : row;

                  const isHighlighted = highlightedRowId === row.id;
                  const isAssignedToMe = Boolean(userProfilId && row.assigned_pegawai_ids?.includes(userProfilId));

                  return (
                    <tr key={row._isSub ? `${row._parentId}-sub-${row.id}` : row.id} ref={(el) => { rowRefs.current[row.id] = el; }} 
                      className={`group/row ${
                        isEditing ? 'bg-amber-50' : isHighlighted ? 'makro-row-highlight' : 'bg-white'
                      }`}
                    >
                      {/* 1. EXCEL ROW NUMBER: sticky left-0, 32px - 100% OPAQUE BACKGROUND */}
                      <td 
                        className={`border-b border-r border-slate-300 text-slate-500 text-[10px] font-bold text-center py-2 sticky select-none ${
                          isEditing ? 'bg-[#fef3c7]' : isAssignedToMe ? 'bg-[#e0f2fe] text-blue-700' : row._isSub ? 'bg-[#f8fafc] group-hover/row:bg-[#e2e8f0]' : 'bg-[#f1f5f9] group-hover/row:bg-[#e2e8f0]'
                        }`}
                        style={{
                          left: '0px',
                          width: '32px',
                          minWidth: '32px',
                          maxWidth: '32px',
                          zIndex: 30,
                          ...(isAssignedToMe && !isEditing && !isHighlighted
                            ? { boxShadow: 'inset 3px 0 0 0 var(--theme-color-1, #0097fe)' }
                            : {})
                        }}
                        title={isAssignedToMe ? 'Indikator tanggung jawab Anda' : undefined}
                      >
                        {row._isSub ? '•' : filteredData.slice(0, rowIdx + 1).filter(r => !r._isSub).length}
                      </td>

                      {/* 2. FROZEN INDIKATOR NAME: sticky left-[32px], 265px - 100% OPAQUE, SHADOW SEPARATION */}
                      <td 
                        className={`border-b border-r-2 border-slate-300 px-2.5 py-1 font-sans text-slate-800 sticky shadow-[3px_0_5px_-2px_rgba(0,0,0,0.18)] ${
                          isEditing ? 'bg-[#fef3c7]' : isAssignedToMe ? 'bg-[#f0f9ff] group-hover/row:bg-[#e0f2fe]' : row._isSub ? 'bg-[#f8fafc] group-hover/row:bg-[#f1f5f9]' : 'bg-[#ffffff] group-hover/row:bg-[#f8fafc]'
                        }`}
                        style={{ left: '32px', width: '265px', minWidth: '265px', maxWidth: '265px', zIndex: 30 }}
                        title={`Rumus: ${row.rumus?.trim() || '-'}\nDefinisi/Keterangan: ${row.definisi?.trim() || '-'}`}
                      >
                        {isEditing && userCanEditDefinitions ? (
                          <textarea ref={(el) => { nameInputRefs.current[row.id] = el; }} rows={2}
                            value={rowData.nama_data}
                            onChange={(e) => handleDraftUpdate('nama_data', e.target.value)}
                            className="w-full p-1 bg-white border border-blue-400 rounded text-xs font-bold outline-none resize-none"
                          />
                        ) : (
                          <div className={`flex items-start justify-between gap-1.5 py-0.5 ${row._isSub ? 'pl-5' : ''}`}>
                            <div className="flex items-start gap-1.5 min-w-0 flex-1">
                              {!row._isSub && (
                                <span className="w-4 h-4 mt-0.5 flex items-center justify-center shrink-0">
                                  {row._hasChildren ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleCollapseParent(row.id);
                                      }}
                                      className="w-4 h-4 flex items-center justify-center rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 cursor-pointer transition-colors"
                                      title={row._isExpanded ? `Tutup sub-indikator (${row._childCount})` : `Buka sub-indikator (${row._childCount})`}
                                    >
                                      {row._isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                    </button>
                                  ) : null}
                                </span>
                              )}
                              {row._isSub && (
                                <CornerDownRight size={11} className="mt-1 text-slate-400 shrink-0" />
                              )}
                              <span className={`break-words leading-snug text-slate-800 ${row._isSub ? 'font-normal text-[12px]' : 'font-medium text-[13px]'}`}>
                                {formatIndicatorName(row)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 ml-auto mt-0.5">
                              {(userCanEditDefinitions || userCanEditValues) && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditMetaModal(row);
                                  }}
                                  className="p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                  title="Edit Indikator"
                                >
                                  <Edit2 size={11} />
                                </button>
                              )}
                              {row.assigned_pegawai_names && row.assigned_pegawai_names.length > 0 && (
                                <div
                                  className="flex items-center"
                                  title={`Penanggung Jawab: ${row.assigned_pegawai_names.join(', ')}`}
                                >
                                  <div className="flex items-center -space-x-3.5">
                                    {row.assigned_pegawai_names.slice(0, 2).map((name, idx) => {
                                      const isMe = Boolean(userProfilId && row.assigned_pegawai_ids?.[idx] === userProfilId);
                                      return (
                                        <span
                                          key={`${row.id}-pic-${idx}`}
                                          className={`w-[18px] h-[18px] rounded-full flex items-center justify-center text-[7.5px] font-black tracking-tighter shadow-2xs ${
                                            isMe ? 'ring-2 ring-[var(--theme-color-1,#0097fe)] z-10' : 'ring-1.5 ring-white'
                                          } ${AVATAR_PALETTE[idx % AVATAR_PALETTE.length]}`}
                                        >
                                          {getInitials(name)}
                                        </span>
                                      );
                                    })}
                                  </div>
                                  {row.assigned_pegawai_names.length > 2 && (
                                    <span className="-ml-1 z-10 w-[18px] h-[18px] rounded-full bg-slate-100 text-slate-600 ring-1.5 ring-white flex items-center justify-center text-[7.5px] font-black shadow-2xs">
                                      +{row.assigned_pegawai_names.length - 2}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* OPTIONAL EXPANDABLE COLUMN: RUMUS & DEFINISI */}
                      {showRumusCol && (
                        <td
                          className="border-b border-r border-slate-300 px-2.5 py-1.5 font-sans text-[11px] bg-white group-hover/row:bg-[#f8fafc] align-top"
                          style={{ width: '240px', minWidth: '240px', maxWidth: '240px' }}
                        >
                          {isEditing && userCanEditDefinitions ? (
                            <div className="space-y-1.5">
                              <textarea
                                rows={2}
                                placeholder="Rumus..."
                                value={rowData.rumus || ''}
                                onChange={(e) => handleDraftUpdate('rumus', e.target.value)}
                                className="w-full p-1 bg-white border border-blue-400 rounded text-[11px] outline-none resize-none"
                              />
                              <textarea
                                rows={2}
                                placeholder="Definisi / Keterangan..."
                                value={rowData.definisi || ''}
                                onChange={(e) => handleDraftUpdate('definisi', e.target.value)}
                                className="w-full p-1 bg-white border border-blue-400 rounded text-[11px] outline-none resize-none"
                              />
                            </div>
                          ) : (
                            <div className="space-y-1 leading-snug break-words">
                              <div>
                                <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 mr-1">Rumus:</span>
                                <span className="text-slate-700 font-medium">{row.rumus?.trim() || '-'}</span>
                              </div>
                              <div>
                                <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 mr-1">Definisi:</span>
                                <span className="text-slate-600">{row.definisi?.trim() || '-'}</span>
                              </div>
                            </div>
                          )}
                        </td>
                      )}

                      {/* 4. SATUAN */}
                      <td 
                        className="border-b border-r border-slate-300 px-1 py-1 text-center font-sans text-[11px] bg-white group-hover/row:bg-[#f8fafc]"
                        style={{ width: '58px', minWidth: '58px', maxWidth: '58px' }}
                      >
                        {isEditing && userCanEditDefinitions ? (
                          <select
                            value={rowData.satuan_id || ''}
                            onChange={(e) => handleDraftUpdate('satuan_id', e.target.value || null)}
                            className="w-full p-0.5 bg-white border border-blue-400 rounded text-xs outline-none"
                          >
                            <option value="">-</option>
                            {satuans.map(s => <option key={s.id} value={s.id}>{s.satuan}</option>)}
                          </select>
                        ) : (
                          <span className="text-slate-600 font-normal truncate block">{row.satuan_nama || '-'}</span>
                        )}
                      </td>

                      {/* 5. SUMBER DATA */}
                      <td 
                        className="border-b border-r border-slate-300 px-1 py-1 font-sans text-[10px] bg-white group-hover/row:bg-[#f8fafc] truncate"
                        style={{ width: '80px', minWidth: '80px', maxWidth: '80px' }}
                      >
                        {isEditing && userCanEditDefinitions ? (
                          <div className="space-y-1">
                            <input
                              type="text"
                              value={rowData.sumber_data || ''}
                              onChange={(e) => handleDraftUpdate('sumber_data', e.target.value)}
                              className="w-full p-0.5 bg-white border border-blue-400 rounded text-xs outline-none"
                              placeholder="Sumber"
                            />
                            <input
                              type="url"
                              value={rowData.sumber_url || ''}
                              onChange={(e) => handleDraftUpdate('sumber_url', e.target.value)}
                              className="w-full p-0.5 bg-white border border-blue-300 rounded text-[10px] outline-none"
                              placeholder="https://..."
                            />
                          </div>
                        ) : row.sumber_url ? (
                          <a
                            href={row.sumber_url.startsWith('http://') || row.sumber_url.startsWith('https://') ? row.sumber_url : `https://${row.sumber_url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline truncate block"
                            title={`${row.sumber_data || 'Sumber Data'} (${row.sumber_url})`}
                          >
                            {row.sumber_data || 'Link Sumber'}
                          </a>
                        ) : (
                          <span className="text-slate-500 truncate block">{row.sumber_data || '-'}</span>
                        )}
                      </td>

                      {/* 6. TAGGING TEMATIK (MULTI-SELECT) */}
                      <td 
                        className="border-b border-r border-slate-300 px-1 py-1 font-sans text-[10.5px] bg-white group-hover/row:bg-[#f8fafc] relative"
                        style={{ width: '56px', minWidth: '56px', maxWidth: '56px' }}
                      >
                        {isEditing && userCanEditDefinitions ? (
                          <div className="relative">
                            {(() => {
                              const activeTagIds = Array.from(new Set(
                                (editDraft?.tematik_ids || (editDraft?.tematik_id ? [editDraft.tematik_id] : [])).map(Number)
                              ));
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setOpenTematikPopoverId(openTematikPopoverId === row.id ? null : row.id)}
                                    className="w-full p-0.5 px-1 bg-white border border-blue-400 rounded text-[9px] font-bold text-left flex items-center justify-between gap-0.5 cursor-pointer shadow-xs"
                                    title="Pilih satu atau beberapa tematik"
                                  >
                                    <span className="truncate">
                                      {activeTagIds.length > 0
                                        ? `${activeTagIds.length} Tematik`
                                        : '(Pilih Tematik)'}
                                    </span>
                                    <ChevronDown size={10} className="shrink-0 text-slate-400" />
                                  </button>

                                  {openTematikPopoverId === row.id && (
                                    <div className="absolute left-0 top-full mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-xl p-2 w-52 max-h-52 overflow-y-auto custom-scrollbar text-left">
                                      <div className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1 px-1 flex items-center justify-between border-b border-slate-100 pb-1">
                                        <span>Pilih Tematik:</span>
                                        <button
                                          type="button"
                                          onClick={() => setOpenTematikPopoverId(null)}
                                          className="text-slate-400 hover:text-slate-600 p-0.5"
                                        >
                                          <X size={12} />
                                        </button>
                                      </div>
                                      <div className="space-y-0.5 mt-1">
                                        {tematiks.map(t => {
                                          const targetId = Number(t.id);
                                          const isChecked = activeTagIds.includes(targetId);
                                          return (
                                            <label key={t.id} className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded-lg cursor-pointer text-[10.5px] font-semibold text-slate-700">
                                              <input
                                                type="checkbox"
                                                checked={isChecked}
                                                onChange={(e) => {
                                                  const nextIds = e.target.checked
                                                    ? Array.from(new Set([...activeTagIds, targetId]))
                                                    : activeTagIds.filter(id => id !== targetId);
                                                  const nextNames = tematiks
                                                    .filter(tm => nextIds.includes(Number(tm.id)))
                                                    .map(tm => tm.nama);
                                                  setEditDraft(prev => prev ? ({
                                                    ...prev,
                                                    tematik_ids: nextIds,
                                                    tematik_id: nextIds.length > 0 ? nextIds[0] : null,
                                                    tematik_nama: nextNames.join(', ')
                                                  }) : null);
                                                }}
                                                className="rounded text-blue-600 focus:ring-0"
                                              />
                                              <span className="truncate">{t.nama}</span>
                                            </label>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        ) : (() => {
                          const tagCount = row.tematik_ids?.length || (row.tematik_nama ? row.tematik_nama.split(',').filter(Boolean).length : (row.tematik_id ? 1 : 0));
                          if (tagCount > 0) {
                            return (
                              <div className="flex items-center justify-center" title={`Tagging Tematik (${tagCount}):\n${row.tematik_nama}`}>
                                <div className="relative inline-flex items-center justify-center p-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-2xs hover:bg-emerald-100 transition-colors cursor-pointer">
                                  <Tag size={13} className="text-emerald-700" strokeWidth={2.2} />
                                  <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-emerald-600 text-white text-[8.5px] font-black flex items-center justify-center shadow-xs leading-none">
                                    {tagCount}
                                  </span>
                                </div>
                              </div>
                            );
                          }
                          return (
                            <div className="flex items-center justify-center text-slate-300 italic text-[11px]">-</div>
                          );
                        })()}
                      </td>

                      {/* 7. DYNAMIC YEAR SPREADSHEET CELLS */}
                      {years.map(year => {
                        const cellKey = `${year}_${viewMode}`;
                        const val = rowData.nilai?.[cellKey] || '';
                        const meta = row.nilai_meta?.[cellKey];

                        // Tooltip putih (native title): nilai, tanggal kapan diubah, siapa yang mengubah
                        let cellTooltip = `Tahun ${year} (${viewMode === 'realisasi' ? 'Realisasi' : 'Target'}): ${val ? `${val} ${row.satuan_nama || ''}` : '(Kosong)'}`;
                        if (val && meta) {
                          if (meta.updated_at) {
                            try {
                              const d = new Date(meta.updated_at);
                              const formattedDate = d.toLocaleString('id-ID', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                              });
                              cellTooltip += `\nTanggal Diubah: ${formattedDate}`;
                            } catch {
                              cellTooltip += `\nTanggal Diubah: ${meta.updated_at}`;
                            }
                          }
                          if (meta.updated_by_nama) {
                            cellTooltip += `\nDiubah Oleh: ${meta.updated_by_nama}`;
                          } else if (meta.updated_by) {
                            cellTooltip += `\nDiubah Oleh: Petugas #${meta.updated_by}`;
                          }
                        }

                        return (
                          <td
                            key={year}
                            className="border-b border-r border-slate-300 p-1 text-right tabular-nums text-xs bg-white hover:bg-slate-100 group-hover/row:bg-[#f8fafc]"
                            style={{ width: '76px', minWidth: '76px', maxWidth: '76px' }}
                            title={cellTooltip}
                          >
                            {isEditing && userCanEditValues ? (
                              <input
                                type="text"
                                value={val}
                                onChange={(e) => handleDraftNilaiUpdate(year, e.target.value)}
                                className="w-full text-right p-0.5 bg-blue-50/70 border border-blue-400 rounded text-xs font-bold outline-none font-mono"
                                placeholder="0"
                                title={cellTooltip}
                              />
                            ) : (
                              <span className={`block px-0.5 py-0.5 break-words leading-tight text-[12.5px] ${val ? 'font-medium text-slate-700' : 'text-slate-300'}`}>
                                {val || '-'}
                              </span>
                            )}
                          </td>
                        );
                      })}

                      {/* 8. AKSI CELL - NATURAL (NOT FROZEN) */}
                      <td 
                        className="border-b border-r border-slate-300 px-0.5 py-1 text-center bg-white group-hover/row:bg-[#f8fafc]"
                        style={{ width: '72px', minWidth: '72px', maxWidth: '72px' }}
                      >
                        <div className="flex items-center justify-center gap-0.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={handleSaveRow}
                                disabled={saving === `row-${row.id}`}
                                className="p-1 rounded text-emerald-600 hover:bg-emerald-50 font-bold transition-all"
                                title="Simpan Perubahan"
                              >
                                {saving === `row-${row.id}` ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelEdit}
                                disabled={saving === `row-${row.id}`}
                                className="p-1 rounded text-rose-500 hover:bg-rose-50 transition-all"
                                title="Batal Edit"
                              >
                                <X size={12} />
                              </button>
                            </>
                          ) : (
                            <>
                              {(userCanEditDefinitions || userCanEditValues) ? (
                                <button
                                  type="button"
                                  onClick={() => handleEditClick(row)}
                                  className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all cursor-pointer"
                                  title="Update Nilai Data Makro"
                                >
                                  <ClipboardEdit size={12} />
                                </button>
                              ) : (
                                <Lock size={11} className="text-slate-300" />
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenHistory(row)}
                                className="p-1 rounded text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-all cursor-pointer"
                                title="Riwayat Perubahan & Penanggung Jawab"
                              >
                                <History size={12} />
                              </button>

                              {userCanEditDefinitions && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRow(row.id)}
                                  className="p-1 rounded text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                                  title="Hapus Baris"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 3. SPREADSHEET STATUS BAR - SHARP EDGES (rounded-none) */}
        <div className="bg-slate-100 border-t border-slate-300 px-4 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 rounded-none text-[11px] text-slate-500 font-mono">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 font-bold" style={{ color: 'var(--theme-color-1, #0097fe)' }}>
              <ShieldCheck size={13} />
              <span>{isGlobalMacroEditor ? 'Izin Penuh (Admin Instansi / Sekretariat / Kepala Badan)' : 'Izin Update Pegawai Ditugaskan'}</span>
            </div>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-slate-600 uppercase">
              Mode: {viewMode === 'realisasi' ? 'Realisasi Capaian' : 'Target RPJMD'}
            </span>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            <span>TOTAL: {filteredData.length} BARIS</span>
            <span className="border-l border-slate-300 pl-3">RENTANG: {startYear}–{endYear}</span>
            <span className="border-l border-slate-300 pl-3 font-bold" style={{ color: 'var(--theme-color-1, #0097fe)' }}>
              100% SINKRON DB
            </span>
          </div>
        </div>
      </div>

      {/* Modal Tambah Data Makro (Isolated state for instant typing) */}
      <AddMacroIndicatorModal
        isOpen={showAddModal}
        isSubmitting={isCreatingMacro}
        satuans={satuans}
        tematiks={tematiks}
        pegawaiList={pegawaiList}
        indicators={data}
        fieldHeights={fieldHeights}
        onResizeField={handleResizeField}
        onClose={handleCloseAddModal}
        onSubmit={handleCreateMacro}
      />

      {/* Modal Edit Indikator Data Makro (Isolated state, Penanggung Jawab dikunci) */}
      <EditMacroIndicatorModal
        row={editModalRow}
        isSubmitting={isUpdatingMacroMeta}
        satuans={satuans}
        tematiks={tematiks}
        pegawaiList={pegawaiList}
        indicators={data}
        fieldHeights={fieldHeights}
        onResizeField={handleResizeField}
        onClose={handleCloseEditMetaModal}
        onSubmit={handleUpdateMacroMeta}
      />

      {/* CSS Animation for 3-second glowing row highlight */}
      <style>{`
        @keyframes makroRowGlowFade {
          0% {
            background-color: #e0f2fe;
            box-shadow: inset 0 2px 0 0 var(--theme-color-1, #0097fe), inset 0 -2px 0 0 var(--theme-color-1, #0097fe), 0 0 14px rgba(0, 151, 254, 0.45);
          }
          25% {
            background-color: #e0f2fe;
            box-shadow: inset 0 2px 0 0 var(--theme-color-1, #0097fe), inset 0 -2px 0 0 var(--theme-color-1, #0097fe), 0 0 12px rgba(0, 151, 254, 0.35);
          }
          100% {
            background-color: #ffffff;
            box-shadow: inset 0 0 0 0 transparent, inset 0 0 0 0 transparent, 0 0 0 transparent;
          }
        }
        @keyframes makroRowGlowEdgeLeft {
          0%, 25% {
            box-shadow: inset 2px 2px 0 0 var(--theme-color-1, #0097fe), inset 0 -2px 0 0 var(--theme-color-1, #0097fe), 0 0 14px rgba(0, 151, 254, 0.45);
          }
          100% {
            box-shadow: none;
          }
        }
        @keyframes makroRowGlowEdgeRight {
          0%, 25% {
            box-shadow: inset -2px 2px 0 0 var(--theme-color-1, #0097fe), inset 0 -2px 0 0 var(--theme-color-1, #0097fe), 0 0 14px rgba(0, 151, 254, 0.45);
          }
          100% {
            box-shadow: none;
          }
        }
        tr.makro-row-highlight td {
          animation: makroRowGlowFade 3s ease-out forwards;
        }
        tr.makro-row-highlight td:first-child {
          animation: makroRowGlowFade 3s ease-out forwards, makroRowGlowEdgeLeft 3s ease-out forwards;
        }
        tr.makro-row-highlight td:last-child {
          animation: makroRowGlowFade 3s ease-out forwards, makroRowGlowEdgeRight 3s ease-out forwards;
        }
      `}</style>

      {/* Modal Riwayat Perubahan & Penanggung Jawab */}
      {historyModalRow && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setHistoryModalRow(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50/70">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-xs"
                  style={{ backgroundColor: 'var(--theme-color-1, #0097fe)' }}
                >
                  <History size={17} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-slate-800 leading-snug">
                    Riwayat Perubahan & Penanggung Jawab
                  </h3>
                  <p className="text-xs font-semibold text-slate-500 truncate mt-0.5" title={formatIndicatorName(historyModalRow)}>
                    {formatIndicatorName(historyModalRow)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalRow(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* Penanggung Jawab Section */}
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">
                  <Users size={13} style={{ color: 'var(--theme-color-1, #0097fe)' }} />
                  <span>Penanggung Jawab Update Data</span>
                </div>
                {historyModalRow.assigned_pegawai_names && historyModalRow.assigned_pegawai_names.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {historyModalRow.assigned_pegawai_names.map((name, idx) => (
                      <div
                        key={`modal-pic-${idx}`}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-700"
                      >
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-black ${AVATAR_PALETTE[idx % AVATAR_PALETTE.length]}`}
                        >
                          {getInitials(name)}
                        </span>
                        <span>{name}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 italic bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100">
                    Belum ada pegawai ditugaskan khusus (hanya dapat diubah oleh Admin / Sekretariat / Kepala Badan).
                  </div>
                )}
              </div>

              {/* Riwayat Perubahan Timeline */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    <History size={13} style={{ color: 'var(--theme-color-1, #0097fe)' }} />
                    <span>Log Riwayat Perubahan</span>
                  </div>
                  {!historyLoading && historyItems.length > 0 && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                      {historyItems.length} catatan
                    </span>
                  )}
                </div>

                {historyLoading ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-400">
                    <Loader2 size={20} className="animate-spin" style={{ color: 'var(--theme-color-1, #0097fe)' }} />
                    <span className="text-xs font-semibold">Memuat riwayat perubahan...</span>
                  </div>
                ) : historyItems.length === 0 ? (
                  <div className="py-8 px-4 text-center bg-slate-50 rounded-2xl border border-slate-100">
                    <p className="text-xs font-bold text-slate-600">Belum ada riwayat perubahan tercatat</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Setiap perubahan nilai, info indikator, atau penanggung jawab setelah ini akan otomatis tercatat di sini.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {historyItems.map((item) => {
                      let formattedTime = item.created_at;
                      try {
                        formattedTime = new Date(item.created_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        });
                      } catch {}

                      return (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-slate-800">
                              {item.actor_name || 'Petugas'}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400 shrink-0 tabular-nums">
                              {formattedTime}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-slate-600 font-medium mt-0.5">
                            {item.keterangan || 'Memperbarui data'}
                          </p>
                          {item.action_type === 'nilai' && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-100 line-through">
                                {item.nilai_lama || '(kosong)'}
                              </span>
                              <span className="text-slate-400">→</span>
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                                {item.nilai_baru || '(kosong)'}
                              </span>
                            </div>
                          )}
                          {item.action_type === 'pegawai' && item.nilai_baru && (
                            <div className="mt-1.5 text-[11px] text-slate-600 bg-white px-2.5 py-1 rounded-lg border border-slate-200/70">
                              Ditugaskan: <span className="font-bold text-slate-800">{item.nilai_baru}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default DataMakro;
