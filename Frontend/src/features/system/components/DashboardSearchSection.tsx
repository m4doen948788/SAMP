import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  X,
  FileText,
  Link2,
  BarChart3,
  StickyNote,
  Users,
  CalendarDays,
  ExternalLink,
  Eye,
  ArrowRight,
  Loader2,
  Sparkles,
  Mail,
  LayoutGrid
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useAuth } from '@/src/contexts/AuthContext';
import { DocumentViewerModal } from '@/src/components/modals/DocumentViewerModal';

interface PageSearchItem {
  id: string;
  title: string;
  group?: string;
  action_page: string | null;
  url?: string | null;
  keywords: string;
}

interface SearchResults {
  halaman: PageSearchItem[];
  dokumen: any[];
  links: any[];
  data_makro: any[];
  notulen: any[];
  surat: any[];
  pegawai: any[];
  kegiatan: any[];
}

const EMPTY_RESULTS: SearchResults = {
  halaman: [],
  dokumen: [],
  links: [],
  data_makro: [],
  notulen: [],
  surat: [],
  pegawai: [],
  kegiatan: []
};

const CORE_PAGE_ALIASES: Array<{ action_page: string; title: string; group: string; keywords: string }> = [
  { action_page: 'dashboard', title: 'Dashboard', group: 'Beranda', keywords: 'dashboard beranda home utama' },
  { action_page: 'kegiatan-per-orang', title: 'Logbook Kegiatan', group: 'Manajemen Kegiatan', keywords: 'logbook kegiatan per orang harian pegawai' },
  { action_page: 'rekap-kegiatan', title: 'Rekap Kegiatan', group: 'Manajemen Kegiatan', keywords: 'rekap kegiatan laporan' },
  { action_page: 'draft-jadwal', title: 'Draft Jadwal Kegiatan', group: 'Manajemen Kegiatan', keywords: 'draft jadwal kegiatan agenda' },
  { action_page: 'isi-kegiatan', title: 'Daftar Kegiatan', group: 'Manajemen Kegiatan', keywords: 'daftar isi kegiatan agenda' },
  { action_page: 'manajemen-dokumen', title: 'Manajemen Dokumen', group: 'Dokumen & Surat', keywords: 'dokumen file arsip' },
  { action_page: 'manajemen-surat', title: 'Manajemen Surat', group: 'Dokumen & Surat', keywords: 'surat masuk keluar' },
  { action_page: 'surat-maker', title: 'Buat Surat', group: 'Dokumen & Surat', keywords: 'buat surat maker' },
  { action_page: 'notulen-maker', title: 'Notulen & Laporan', group: 'Dokumen & Surat', keywords: 'notulen catatan laporan maker' },
  { action_page: 'skp', title: 'SKP & Kinerja', group: 'Kepegawaian', keywords: 'skp kinerja capaian' },
  { action_page: 'profil-saya', title: 'Profil Saya', group: 'Akun', keywords: 'profil saya akun pegawai' }
];

function searchPages(rawQuery: string): PageSearchItem[] {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return [];

  const aliasMap = new Map(CORE_PAGE_ALIASES.map(a => [a.action_page, a]));
  const itemsByKey = new Map<string, PageSearchItem>();

  try {
    const raw = sessionStorage.getItem('sidebar-menu-data');
    if (raw) {
      const menus = JSON.parse(raw) as Array<{
        id: number;
        nama_menu: string;
        action_page: string | null;
        parent_id: number | null;
        aplikasi_url?: string | null;
      }>;
      const nameById = new Map(menus.map(m => [m.id, m.nama_menu]));

      for (const m of menus) {
        if (!m.action_page && !m.aplikasi_url) continue;
        const key = m.action_page || `ext-${m.id}`;
        const alias = m.action_page ? aliasMap.get(m.action_page) : undefined;
        const parentName = m.parent_id ? nameById.get(m.parent_id) : undefined;
        const group = parentName || alias?.group || 'Menu Aplikasi';
        const keywords = [m.nama_menu, group, m.action_page, alias?.keywords].filter(Boolean).join(' ').toLowerCase();

        itemsByKey.set(key, {
          id: `menu-${m.id}`,
          title: m.nama_menu,
          group,
          action_page: m.action_page,
          url: m.aplikasi_url || null,
          keywords
        });
      }
    }
  } catch {
    // Ignore sessionStorage parse errors
  }

  for (const alias of CORE_PAGE_ALIASES) {
    if (!itemsByKey.has(alias.action_page)) {
      itemsByKey.set(alias.action_page, {
        id: `core-${alias.action_page}`,
        title: alias.title,
        group: alias.group,
        action_page: alias.action_page,
        url: null,
        keywords: `${alias.title} ${alias.group} ${alias.action_page} ${alias.keywords}`.toLowerCase()
      });
    }
  }

  return Array.from(itemsByKey.values())
    .filter(item => item.keywords.includes(q))
    .slice(0, 8);
}

interface TopBarSearchInputProps {
  value: string;
  onSearch: (val: string) => void;
  isLoading?: boolean;
}

export const TopBarSearchInput = React.memo(function TopBarSearchInput({
  value,
  onSearch,
  isLoading = false
}: TopBarSearchInputProps) {
  const [localQuery, setLocalQuery] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync external clears (e.g. navigating from a search result)
  useEffect(() => {
    setLocalQuery(value);
  }, [value]);

  // Keyboard shortcut Ctrl+K / Cmd+K to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleChange = (val: string) => {
    setLocalQuery(val);
    if (!val.trim()) {
      onSearch('');
    }
  };

  const handleSubmit = () => {
    const trimmed = localQuery.trim();
    if (trimmed.length >= 2) {
      onSearch(trimmed);
    }
  };

  const handleClear = () => {
    setLocalQuery('');
    onSearch('');
    inputRef.current?.focus();
  };

  return (
    <div className="flex-1 min-w-0 max-w-md xl:max-w-lg bg-white/80 hover:bg-white focus-within:bg-white rounded-xl border border-slate-200/80 shadow-2xs focus-within:border-[var(--theme-color-1)] focus-within:shadow-xs px-2.5 py-1.5 flex items-center gap-2 transition-all">
      <button
        type="button"
        onClick={handleSubmit}
        title="Cari (Enter)"
        className="w-6 h-6 rounded-lg flex items-center justify-center text-white shrink-0 shadow-2xs cursor-pointer hover:opacity-90 active:scale-95 transition-all"
        style={{ backgroundColor: 'var(--theme-color-1, #0097fe)' }}
      >
        {isLoading ? (
          <Loader2 size={13} className="animate-spin" />
        ) : (
          <Search size={13} strokeWidth={2.5} />
        )}
      </button>

      <input
        ref={inputRef}
        type="text"
        value={localQuery}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            handleSubmit();
          } else if (e.key === 'Escape' && localQuery) {
            handleClear();
          }
        }}
        placeholder="Cari dokumen, link, data makro... (Tekan Enter)"
        className="flex-1 bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 outline-none min-w-0"
      />

      <div className="flex items-center gap-1.5 shrink-0">
        {!localQuery && (
          <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-400 text-[9px] font-black tracking-wider border border-slate-200/70 select-none">
            Ctrl + K
          </span>
        )}
        {localQuery.trim().length >= 2 && (
          <button
            type="button"
            onClick={handleSubmit}
            className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200/80 text-slate-500 text-[9px] font-black tracking-wider border border-slate-200/70 cursor-pointer transition-colors"
            title="Tekan Enter untuk mencari"
          >
            Enter ↵
          </button>
        )}
        {localQuery && (
          <button
            type="button"
            onClick={handleClear}
            className="p-0.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Bersihkan pencarian"
          >
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
});

interface DashboardSearchSectionProps {
  query: string;
  onNavigate: (page: string) => void;
  onSearchActiveChange?: (isActive: boolean) => void;
  onLoadingChange?: (isLoading: boolean) => void;
}

type CategoryKey = 'all' | 'halaman' | 'dokumen' | 'links' | 'data_makro' | 'notulen' | 'surat' | 'pegawai' | 'kegiatan';

export function DashboardSearchSection({
  query,
  onNavigate,
  onSearchActiveChange,
  onLoadingChange
}: DashboardSearchSectionProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResults>(EMPTY_RESULTS);
  const [activeCategory, setActiveCategory] = useState<CategoryKey>('all');
  const [hasSearched, setHasSearched] = useState(false);

  // Document preview state
  const [previewDoc, setPreviewDoc] = useState<{
    url: string | null;
    name: string | null;
    isPrivate: boolean;
    uploadedBy: number | null;
  } | null>(null);

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  // Search immediately when debounced query changes
  useEffect(() => {
    const trimmed = query.trim();
    const active = trimmed.length >= 2;
    onSearchActiveChange?.(active);

    if (!active) {
      setResults(EMPTY_RESULTS);
      setHasSearched(false);
      setSearchError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const matchedPages = searchPages(trimmed);
    setLoading(true);
    setSearchError(null);
    (async () => {
      try {
        const res = await api.dashboard.search(trimmed);
        if (!cancelled) {
          if (res && res.success && res.data) {
            setResults({
              halaman: matchedPages,
              dokumen: res.data.dokumen || [],
              links: res.data.links || [],
              data_makro: res.data.data_makro || [],
              notulen: res.data.notulen || [],
              surat: res.data.surat || [],
              pegawai: res.data.pegawai || [],
              kegiatan: res.data.kegiatan || []
            });
            setHasSearched(true);
          } else {
            setResults({ ...EMPTY_RESULTS, halaman: matchedPages });
            if (matchedPages.length === 0) {
              setSearchError(res?.message || 'Endpoint pencarian belum merespons. Pastikan server backend sudah di-restart.');
            }
            setHasSearched(true);
          }
        }
      } catch (err: any) {
        console.error('Dashboard search error:', err);
        if (!cancelled) {
          setResults({ ...EMPTY_RESULTS, halaman: matchedPages });
          if (matchedPages.length === 0) {
            setSearchError(err?.message || 'Gagal menghubungi server pencarian. Pastikan server backend sudah di-restart.');
          }
          setHasSearched(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [query, onSearchActiveChange]);

  const isSearchActive = query.trim().length >= 2;
  const totalCount =
    results.halaman.length +
    results.dokumen.length +
    results.links.length +
    results.data_makro.length +
    results.notulen.length +
    results.surat.length +
    results.pegawai.length +
    results.kegiatan.length;

  const categories = [
    { key: 'halaman' as const, label: 'Halaman & Menu', count: results.halaman.length, icon: LayoutGrid, targetPage: 'dashboard' },
    { key: 'dokumen' as const, label: 'Dokumen & File', count: results.dokumen.length, icon: FileText, targetPage: 'manajemen-dokumen' },
    { key: 'links' as const, label: 'Link Kerja & Aplikasi', count: results.links.length, icon: Link2, targetPage: 'master-link-external' },
    { key: 'data_makro' as const, label: 'Data Makro', count: results.data_makro.length, icon: BarChart3, targetPage: 'data-makro' },
    { key: 'notulen' as const, label: 'Notulen & Catatan', count: results.notulen.length, icon: StickyNote, targetPage: 'notulen-maker' },
    { key: 'surat' as const, label: 'Surat', count: results.surat.length, icon: Mail, targetPage: 'manajemen-surat' },
    { key: 'pegawai' as const, label: 'Pegawai', count: results.pegawai.length, icon: Users, targetPage: 'manajemen-pegawai' },
    { key: 'kegiatan' as const, label: 'Kegiatan', count: results.kegiatan.length, icon: CalendarDays, targetPage: 'isi-kegiatan' }
  ];

  const visibleCategories = categories.filter(cat => {
    if (activeCategory !== 'all' && cat.key !== activeCategory) return false;
    return cat.count > 0;
  });

  return (
    <>
      {/* Hybrid Search Results Area (Appears above dashboard widgets when searching) */}
      {isSearchActive && (
        <div className="mb-6 bg-slate-50/80 rounded-3xl border border-slate-200/70 p-4 sm:p-5 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Result Summary & Category Filter Pills */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles size={15} style={{ color: 'var(--theme-color-1, #0097fe)' }} />
              <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                Hasil Pencarian
              </span>
              {!loading && hasSearched && (
                <span
                  className="text-[11px] font-black px-2.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--theme-color-1, #0097fe) 12%, #ffffff)',
                    color: 'var(--theme-color-1, #0097fe)'
                  }}
                >
                  {totalCount} ditemukan
                </span>
              )}
            </div>

            {totalCount > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveCategory('all')}
                  className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                    activeCategory === 'all'
                      ? 'text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                  style={activeCategory === 'all' ? { backgroundColor: 'var(--theme-color-1, #0097fe)' } : undefined}
                >
                  Semua ({totalCount})
                </button>
                {categories.filter(c => c.count > 0).map(cat => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setActiveCategory(cat.key)}
                    className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeCategory === cat.key
                        ? 'text-white shadow-2xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                    style={activeCategory === cat.key ? { backgroundColor: 'var(--theme-color-1, #0097fe)' } : undefined}
                  >
                    {cat.label} ({cat.count})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Loading or Error or Empty or Category Containers */}
          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 size={24} className="animate-spin" style={{ color: 'var(--theme-color-1, #0097fe)' }} />
              <span className="text-xs font-bold">Mencari "{query.trim()}"...</span>
            </div>
          ) : searchError ? (
            <div className="bg-rose-50 rounded-2xl border border-rose-200 p-6 text-center">
              <p className="text-xs font-bold text-rose-700">{searchError}</p>
            </div>
          ) : hasSearched && totalCount === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center">
              <p className="text-xs font-bold text-slate-700">Tidak ada hasil untuk "{query.trim()}"</p>
              <p className="text-[11px] text-slate-400 mt-1">
                Coba gunakan kata kunci lain yang lebih singkat atau umum.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleCategories.map(cat => {
                const Icon = cat.icon;
                const items = results[cat.key];

                return (
                  <div
                    key={cat.key}
                    className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden flex flex-col"
                  >
                    {/* Container Header */}
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-white">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--theme-color-1, #0097fe) 12%, #ffffff)',
                            color: 'var(--theme-color-1, #0097fe)'
                          }}
                        >
                          <Icon size={14} strokeWidth={2.4} />
                        </div>
                        <span className="text-xs font-black text-slate-800 uppercase tracking-tight truncate">
                          {cat.label}
                        </span>
                      </div>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                        {cat.count}
                      </span>
                    </div>

                    {/* Container Items */}
                    <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto custom-scrollbar flex-1">
                      {cat.key === 'halaman' &&
                        (items as PageSearchItem[]).map(page => (
                          <button
                            key={page.id}
                            type="button"
                            onClick={() => {
                              if (page.action_page) {
                                onNavigate(page.action_page);
                              } else if (page.url) {
                                window.open(page.url, '_blank', 'noopener,noreferrer');
                              }
                            }}
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 truncate group-hover:text-[var(--theme-color-1)]">
                                {page.title}
                              </p>
                              <p className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">
                                {page.group || page.action_page || 'Halaman'}
                              </p>
                            </div>
                            {page.action_page ? (
                              <ArrowRight size={13} className="text-slate-300 group-hover:text-[var(--theme-color-1)] shrink-0" />
                            ) : (
                              <ExternalLink size={13} className="text-slate-300 group-hover:text-[var(--theme-color-1)] shrink-0" />
                            )}
                          </button>
                        ))}

                      {cat.key === 'dokumen' &&
                        items.map(doc => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                url: doc.path,
                                name: doc.nama_file || doc.nama_asli_unggah,
                                isPrivate: doc.is_private === 1 || doc.is_private === true,
                                uploadedBy: doc.uploaded_by || null
                              })
                            }
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 truncate group-hover:text-[var(--theme-color-1)]">
                                {doc.nama_file || doc.nama_asli_unggah}
                              </p>
                              <p className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">
                                {[
                                  doc.tematik_names ? `Tag: ${doc.tematik_names}` : null,
                                  doc.uploaded_at
                                    ? new Date(doc.uploaded_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })
                                    : 'Dokumen'
                                ].filter(Boolean).join(' • ')}
                              </p>
                            </div>
                            <Eye size={13} className="text-slate-300 group-hover:text-[var(--theme-color-1)] shrink-0" />
                          </button>
                        ))}

                      {cat.key === 'links' &&
                        items.map(link => (
                          <button
                            key={link.id}
                            type="button"
                            onClick={() => link.url && window.open(link.url, '_blank', 'noopener,noreferrer')}
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 truncate group-hover:text-[var(--theme-color-1)]">
                                {link.nama_aplikasi}
                              </p>
                              <p className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">
                                {[link.tagging ? `Tag: ${link.tagging}` : null, link.tipe_link_nama || link.url].filter(Boolean).join(' • ')}
                              </p>
                            </div>
                            <ExternalLink size={13} className="text-slate-300 group-hover:text-[var(--theme-color-1)] shrink-0" />
                          </button>
                        ))}

                      {cat.key === 'data_makro' &&
                        items.map(dm => (
                          <button
                            key={dm.id}
                            type="button"
                            onClick={() => {
                              try {
                                sessionStorage.setItem('data_makro_focus_id', String(dm.id));
                              } catch {}
                              onNavigate(cat.targetPage);
                            }}
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 truncate group-hover:text-[var(--theme-color-1)]">
                                {dm.singkatan ? `${dm.nama_data} - ${dm.singkatan}` : dm.nama_data}
                              </p>
                              <p className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">
                                {[dm.kode, dm.tematik_nama, dm.satuan_nama].filter(Boolean).join(' • ') || 'Data Makro'}
                              </p>
                            </div>
                            <ArrowRight size={13} className="text-slate-300 group-hover:text-[var(--theme-color-1)] shrink-0" />
                          </button>
                        ))}

                      {cat.key === 'notulen' &&
                        items.map(n => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => onNavigate(cat.targetPage)}
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 truncate group-hover:text-[var(--theme-color-1)]">
                                {n.perihal || n.nomor_notulen || 'Notulen'}
                              </p>
                              <p className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">
                                {[n.nomor_notulen, n.tanggal_notulen ? new Date(n.tanggal_notulen).toLocaleDateString('id-ID', { dateStyle: 'medium' }) : null].filter(Boolean).join(' • ')}
                              </p>
                            </div>
                            <ArrowRight size={13} className="text-slate-300 group-hover:text-[var(--theme-color-1)] shrink-0" />
                          </button>
                        ))}

                      {cat.key === 'surat' &&
                        items.map(s => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => onNavigate(cat.targetPage)}
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 truncate group-hover:text-[var(--theme-color-1)]">
                                {s.perihal || s.nomor_surat || 'Surat'}
                              </p>
                              <p className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">
                                {[s.nomor_surat, s.asal_surat || s.tujuan_surat, s.tanggal_surat ? new Date(s.tanggal_surat).toLocaleDateString('id-ID', { dateStyle: 'medium' }) : null].filter(Boolean).join(' • ')}
                              </p>
                            </div>
                            <ArrowRight size={13} className="text-slate-300 group-hover:text-[var(--theme-color-1)] shrink-0" />
                          </button>
                        ))}

                      {cat.key === 'pegawai' &&
                        items.map(p => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onNavigate(cat.targetPage)}
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 truncate group-hover:text-[var(--theme-color-1)]">
                                {p.nama_lengkap || p.nama}
                              </p>
                              <p className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">
                                {[p.jabatan_nama, p.bidang_singkatan || p.nama_bidang].filter(Boolean).join(' • ') || p.nip || 'Pegawai'}
                              </p>
                            </div>
                            <ArrowRight size={13} className="text-slate-300 group-hover:text-[var(--theme-color-1)] shrink-0" />
                          </button>
                        ))}

                      {cat.key === 'kegiatan' &&
                        items.map(k => (
                          <button
                            key={`${k.sumber || 'Agenda'}-${k.id}`}
                            type="button"
                            onClick={() =>
                              window.dispatchEvent(
                                new CustomEvent('open-kegiatan-detail', {
                                  detail: { id: k.id, sumber: k.sumber || 'Agenda', item: k }
                                })
                              )
                            }
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 truncate group-hover:text-[var(--theme-color-1)]">
                                {k.nama_kegiatan || k.keterangan || 'Kegiatan'}
                              </p>
                              <p className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">
                                {[k.sumber, k.nama_lengkap, k.tanggal ? new Date(k.tanggal).toLocaleDateString('id-ID', { dateStyle: 'medium' }) : null].filter(Boolean).join(' • ')}
                              </p>
                            </div>
                            <Eye size={13} className="text-slate-300 group-hover:text-[var(--theme-color-1)] shrink-0" />
                          </button>
                        ))}
                    </div>

                    {/* Container Footer */}
                    {cat.key !== 'halaman' && (
                      <button
                        type="button"
                        onClick={() => onNavigate(cat.targetPage)}
                        className="px-4 py-2 bg-slate-50/80 hover:bg-slate-100 border-t border-slate-100 text-[11px] font-bold flex items-center justify-between transition-colors cursor-pointer"
                        style={{ color: 'var(--theme-color-1, #0097fe)' }}
                      >
                        <span>Buka modul {cat.label}</span>
                        <ArrowRight size={12} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Document Preview Modal */}
      <DocumentViewerModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        fileUrl={previewDoc?.url || null}
        fileName={previewDoc?.name || null}
        disableDownload={
          previewDoc?.isPrivate
            ? previewDoc.uploadedBy !== user?.id
            : false
        }
      />
    </>
  );
}
