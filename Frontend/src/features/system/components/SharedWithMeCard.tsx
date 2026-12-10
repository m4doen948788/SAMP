import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Share2,
  Link as LinkIcon,
  FileText,
  Layers,
  ExternalLink,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Trash2,
  Building2,
  User as UserIcon,
  Search,
  X,
} from 'lucide-react';
import { api, API_URL } from '@/src/services/api';
import { openFileInNewTab } from '@/src/utils/fileViewer';

export interface SharedItem {
  id: number;
  item_type: 'link' | 'dokumen' | 'rpjmd' | 'menu';
  item_id: number;
  title: string;
  url?: string | null;
  action_page?: string | null;
  keterangan?: string | null;
  shared_by: number;
  sender_name: string;
  sender_bidang?: string | null;
  target_type: 'user' | 'bidang';
  target_id: number;
  target_bidang_label?: string | null;
  note?: string | null;
  is_read: boolean;
  created_at: string;
}

export const resolveSharedItemUrl = (itemType: string, rawUrl?: string | null): string | null => {
  if (!rawUrl) return null;
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  if (itemType === 'dokumen') {
    const cleanPath = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
    if (cleanPath.startsWith('/api/')) return cleanPath;
    return `${API_URL}${cleanPath}`;
  }
  return `${window.location.origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
};

export const SharedWithMeCard: React.FC = () => {
  const [items, setItems] = useState<SharedItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterType, setFilterType] = useState<'ALL' | 'link' | 'dokumen'>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    if (typeof window === 'undefined') return 'list';
    const saved = localStorage.getItem('qaf_view_mode_dibagikan');
    if (saved === 'grid' || saved === 'list') return saved;
    const isPwaOrMobile = window.innerWidth < 640 || window.matchMedia('(display-mode: standalone)').matches;
    return isPwaOrMobile ? 'grid' : 'list';
  });
  const handleChangeViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    localStorage.setItem('qaf_view_mode_dibagikan', mode);
  };
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showSearch, setShowSearch] = useState<boolean>(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    if (!showSearch) return;
    setTimeout(() => searchInputRef.current?.focus(), 30);
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSearch(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showSearch]);

  const itemsPerPage = viewMode === 'grid' ? 6 : 7;

  const fetchSharedItems = async () => {
    try {
      setLoading(true);
      const res = await api.qafShare.getReceived();
      if (res?.success && Array.isArray(res.data)) {
        setItems(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch shared items:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSharedItems();
    const handleRefresh = () => fetchSharedItems();
    window.addEventListener('qaf-share-updated', handleRefresh);
    return () => window.removeEventListener('qaf-share-updated', handleRefresh);
  }, []);

  const filteredItems = useMemo(() => {
    const byType =
      filterType === 'ALL'
        ? items
        : filterType === 'link'
        ? items.filter(i => i.item_type === 'link')
        : items.filter(i => i.item_type === 'dokumen');

    const q = searchQuery.trim().toLowerCase();
    if (!q) return byType;
    return byType.filter(i =>
      (i.title || '').toLowerCase().includes(q) ||
      (i.sender_name || '').toLowerCase().includes(q) ||
      (i.note || '').toLowerCase().includes(q) ||
      (i.target_bidang_label || '').toLowerCase().includes(q)
    );
  }, [items, filterType, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * itemsPerPage;
    return filteredItems.slice(start, start + itemsPerPage);
  }, [filteredItems, safePage, itemsPerPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterType, viewMode, searchQuery]);

  const handleOpenItem = async (item: SharedItem) => {
    if (!item.is_read) {
      setItems(prev => prev.map(x => (x.id === item.id ? { ...x, is_read: true } : x)));
      api.qafShare.markRead(item.id).catch(() => {});
    }

    if ((item.item_type === 'menu' || item.item_type === 'rpjmd') && item.action_page) {
      window.dispatchEvent(new CustomEvent('navigate-page', { detail: { page: item.action_page } }));
      return;
    }

    const targetUrl = resolveSharedItemUrl(item.item_type, item.url);
    if (targetUrl) {
      openFileInNewTab(targetUrl, item.title);
    }
  };

  const handleRemove = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setItems(prev => prev.filter(x => x.id !== id));
    try {
      await api.qafShare.remove(id);
    } catch {
      fetchSharedItems();
    }
  };

  const getItemBadge = (item: SharedItem) => {
    if (item.item_type === 'dokumen') {
      return { icon: <FileText size={14} />, cls: 'bg-rose-50 text-rose-600 border-rose-100', label: 'File' };
    }
    if (item.item_type === 'link') {
      return { icon: <LinkIcon size={14} />, cls: 'bg-blue-50 text-blue-600 border-blue-100', label: 'Link' };
    }
    return { icon: <Layers size={14} />, cls: 'bg-indigo-50 text-indigo-600 border-indigo-100', label: 'Modul' };
  };

  return (
    <div className={`card-modern h-full lg:h-[430px] flex flex-col justify-between shadow-xs border border-slate-100 hover:shadow-md transition-all duration-300 ${showSearch ? 'overflow-visible relative z-30' : 'overflow-hidden'}`}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100/80 bg-white shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-xs"
            style={{ backgroundColor: 'var(--theme-color-1, #0097fe)' }}
          >
            <Share2 size={16} strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-slate-800 tracking-tight uppercase truncate">
              Dibagikan ke Saya
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Filter Tipe */}
          <div className="flex items-center gap-0.5 bg-slate-100/80 p-0.5 rounded-xl border border-slate-200/60">
            {(['ALL', 'link', 'dokumen'] as const).map(t => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-1.5 py-1 rounded-lg text-[9px] font-extrabold transition-all cursor-pointer ${
                  filterType === t ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                {t === 'ALL' ? 'Semua' : t === 'link' ? 'Link' : 'File'}
              </button>
            ))}
          </div>

          {/* View Mode Toggle: Grid first, List second */}
          <div className="flex items-center gap-0.5 bg-slate-100/80 p-0.5 rounded-xl border border-slate-200/60">
            <button
              type="button"
              onClick={() => handleChangeViewMode('grid')}
              className={`p-1 sm:p-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-slate-800 shadow-2xs font-bold' : 'text-slate-400 hover:text-slate-700'
              }`}
              title="Tampilan Ubin Grid"
            >
              <LayoutGrid size={12} />
            </button>
            <button
              type="button"
              onClick={() => handleChangeViewMode('list')}
              className={`p-1 sm:p-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-slate-800 shadow-2xs font-bold' : 'text-slate-400 hover:text-slate-700'
              }`}
              title="Tampilan List Kompak"
            >
              <List size={12} />
            </button>
          </div>

          {/* Search Icon & Popover */}
          <div className="relative" ref={searchRef}>
            <button
              type="button"
              onClick={() => setShowSearch(prev => !prev)}
              className={`relative p-1.5 rounded-xl transition-all cursor-pointer border ${
                showSearch || searchQuery.trim()
                  ? 'bg-blue-50 text-blue-600 border-blue-200 shadow-2xs'
                  : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100 border-transparent'
              }`}
              title="Cari item dibagikan"
              aria-label="Cari item dibagikan"
            >
              <Search size={13} />
              {searchQuery.trim() && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-blue-600 ring-2 ring-white" />
              )}
            </button>

            {showSearch && (
              <div className="absolute right-0 top-full mt-2 w-64 sm:w-72 bg-white rounded-2xl shadow-xl border border-slate-200/90 p-3 z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setShowSearch(false);
                    }}
                    placeholder="Cari link, file, pengirim..."
                    className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-slate-700 placeholder:text-slate-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Bersihkan pencarian"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
                <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-400 px-0.5">
                  <span>
                    {searchQuery.trim()
                      ? `Menampilkan ${filteredItems.length} dari ${items.length} item`
                      : 'Ketik judul, nama pengirim, atau catatan'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSearch(false)}
                    className="font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-3.5 sm:p-4 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        {loading ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 size={22} className="animate-spin text-ppm-blue" />
            <span className="text-xs font-bold animate-pulse">Memuat kiriman...</span>
          </div>
        ) : paginatedItems.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-4 text-center text-slate-400">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
              <Share2 size={20} />
            </div>
            <p className="text-xs font-bold text-slate-600">Belum ada item dibagikan</p>
            <p className="text-[11px] text-slate-400 mt-1 max-w-[220px]">
              Link atau file yang dibagikan rekan kerja ke Anda atau bidang Anda akan tampil di sini.
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className={`grid grid-cols-2 gap-2.5 ${paginatedItems.length > 4 ? 'h-full auto-rows-fr' : 'content-start'}`}>
            {paginatedItems.map(item => {
              const badge = getItemBadge(item);
              return (
                <div
                  key={item.id}
                  onClick={() => handleOpenItem(item)}
                  className={`group relative p-2.5 rounded-2xl border bg-white hover:border-blue-200 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col justify-between ${
                    !item.is_read ? 'border-blue-200 bg-blue-50/20' : 'border-slate-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1 mb-1.5">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center border shrink-0 ${badge.cls}`}>
                      {badge.icon}
                    </div>
                    <div className="flex items-center gap-1">
                      {!item.is_read && <span className="w-2 h-2 rounded-full bg-blue-500" title="Baru" />}
                      <button
                        type="button"
                        onClick={(e) => handleRemove(e, item.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-50 text-slate-300 hover:text-rose-500 transition-all cursor-pointer"
                        title="Hapus dari daftar"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-slate-800 line-clamp-2 leading-snug">
                      {item.title}
                    </div>
                    <div className="text-[9px] text-slate-400 mt-1 truncate">
                      Dari {item.sender_name}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 overflow-hidden bg-white">
            {paginatedItems.map(item => {
              const badge = getItemBadge(item);
              return (
                <div
                  key={item.id}
                  onClick={() => handleOpenItem(item)}
                  className={`group px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer ${
                    !item.is_read ? 'bg-blue-50/30' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center border shrink-0 ${badge.cls}`}>
                      {badge.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {!item.is_read && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
                        <span className="text-xs font-bold text-slate-800 group-hover:text-ppm-blue truncate">
                          {item.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400 truncate mt-0.5">
                        <span className="inline-flex items-center gap-0.5">
                          {item.target_type === 'bidang' ? <Building2 size={9} /> : <UserIcon size={9} />}
                          {item.sender_name}
                        </span>
                        {item.note && (
                          <span className="text-slate-500 italic truncate">• "{item.note}"</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleRemove(e, item.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-50 text-slate-300 hover:text-rose-500 transition-all cursor-pointer"
                      title="Hapus dari daftar"
                    >
                      <Trash2 size={12} />
                    </button>
                    <ExternalLink size={12} className="text-slate-300 group-hover:text-blue-600" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 border-t border-slate-100 bg-white flex items-center justify-between shrink-0">
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
          {filteredItems.length} ITEM DIBAGIKAN
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold text-slate-400 mr-1">
            Hal {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default SharedWithMeCard;
