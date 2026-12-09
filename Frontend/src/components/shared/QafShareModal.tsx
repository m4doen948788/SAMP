import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Share2,
  X,
  Users,
  Building2,
  Search,
  Send,
  Link as LinkIcon,
  FileText,
  Layers,
  Loader2,
} from 'lucide-react';
import { api } from '@/src/services/api';
import { useAuth } from '@/src/contexts/AuthContext';

export interface QafSharePayload {
  itemType: 'link' | 'dokumen' | 'rpjmd' | 'menu';
  itemId: number;
  title: string;
  url?: string | null;
}

export const openQafShareModal = (payload: QafSharePayload) => {
  window.dispatchEvent(new CustomEvent('open-qaf-share', { detail: payload }));
};

interface SimpleUser {
  id: number;
  username: string;
  nama_lengkap?: string;
  bidang_id?: number;
  bidang_singkatan?: string;
  bidang_nama?: string;
}

interface BidangOption {
  id: number;
  nama_bidang?: string;
  singkatan?: string;
  singkatan_bidang?: string;
  nama?: string;
}

export const QafShareModal: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [payload, setPayload] = useState<QafSharePayload | null>(null);
  const [activeTab, setActiveTab] = useState<'users' | 'bidang'>('users');
  const [users, setUsers] = useState<SimpleUser[]>([]);
  const [bidangs, setBidangs] = useState<BidangOption[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(false);

  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [selectedBidangIds, setSelectedBidangIds] = useState<number[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [note, setNote] = useState('');

  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const handleOpen = (e: Event) => {
      const custom = e as CustomEvent<QafSharePayload>;
      if (custom.detail) {
        setPayload(custom.detail);
        setSelectedUserIds([]);
        setSelectedBidangIds([]);
        setSearchQuery('');
        setNote('');
        setFeedback(null);
      }
    };
    window.addEventListener('open-qaf-share', handleOpen);
    return () => window.removeEventListener('open-qaf-share', handleOpen);
  }, []);

  useEffect(() => {
    if (!payload) return;
    let mounted = true;
    const loadTargets = async () => {
      setLoadingTargets(true);
      try {
        const [resUsers, resBidangs] = await Promise.all([
          api.users.getSimpleList(),
          api.bidangInstansi.getAll(),
        ]);
        if (!mounted) return;
        if (resUsers?.success && Array.isArray(resUsers.data)) {
          setUsers(resUsers.data.filter((u: SimpleUser) => Number(u.id) !== Number(currentUser?.id)));
        }
        if (resBidangs?.success && Array.isArray(resBidangs.data)) {
          setBidangs(resBidangs.data);
        }
      } catch (err) {
        console.error('Failed to load share targets:', err);
      } finally {
        if (mounted) setLoadingTargets(false);
      }
    };
    loadTargets();
    return () => {
      mounted = false;
    };
  }, [payload, currentUser?.id]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(u =>
      (u.nama_lengkap || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.bidang_singkatan || u.bidang_nama || '').toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const filteredBidangs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bidangs;
    return bidangs.filter(b =>
      (b.nama_bidang || b.nama || '').toLowerCase().includes(q) ||
      (b.singkatan || b.singkatan_bidang || '').toLowerCase().includes(q)
    );
  }, [bidangs, searchQuery]);

  if (!payload) return null;

  const toggleUser = (id: number) => {
    setSelectedUserIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleBidang = (id: number) => {
    setSelectedBidangIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSubmitShare = async () => {
    if (selectedUserIds.length === 0 && selectedBidangIds.length === 0) {
      setFeedback({ type: 'error', text: 'Pilih minimal satu pegawai atau bidang tujuan.' });
      return;
    }
    setIsSending(true);
    setFeedback(null);
    try {
      const res = await api.qafShare.create({
        item_type: payload.itemType,
        item_id: payload.itemId,
        item_title: payload.title,
        item_url: payload.url || null,
        target_user_ids: selectedUserIds,
        target_bidang_ids: selectedBidangIds,
        note: note.trim() || undefined,
      });
      if (res?.success) {
        window.dispatchEvent(new CustomEvent('qaf-share-updated'));
        setFeedback({ type: 'success', text: 'Berhasil dibagikan! Penerima dapat melihatnya di kontainer Dibagikan ke Saya.' });
        setTimeout(() => {
          setPayload(null);
        }, 1100);
      } else {
        setFeedback({ type: 'error', text: res?.message || 'Gagal membagikan item.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Terjadi kesalahan saat membagikan item.' });
    } finally {
      setIsSending(false);
    }
  };

  const typeBadge =
    payload.itemType === 'dokumen'
      ? { label: 'File / Dokumen', icon: <FileText size={12} />, cls: 'bg-rose-50 text-rose-600 border-rose-200' }
      : payload.itemType === 'link'
      ? { label: 'Link / Aplikasi', icon: <LinkIcon size={12} />, cls: 'bg-blue-50 text-blue-600 border-blue-200' }
      : { label: 'Menu / Modul', icon: <Layers size={12} />, cls: 'bg-indigo-50 text-indigo-600 border-indigo-200' };

  return createPortal(
    <div
      className="fixed inset-0 z-[100010] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={() => setPayload(null)}
    >
      <div
        className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50/60">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-7 h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <Share2 size={14} />
              </span>
              <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                Bagikan Item
              </h3>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${typeBadge.cls}`}>
                {typeBadge.icon}
                {typeBadge.label}
              </span>
            </div>
            <p className="text-xs font-bold text-slate-600 truncate" title={payload.title}>
              {payload.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPayload(null)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto custom-scrollbar">
          {/* Target Switcher */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Share Internal (Pegawai / Bidang)
              </span>
              <span className="text-[10px] font-bold text-blue-600">
                {selectedUserIds.length + selectedBidangIds.length} dipilih
              </span>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl mb-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'users' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Users size={13} />
                <span>Pegawai ({selectedUserIds.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('bidang')}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'bidang' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Building2 size={13} />
                <span>Bidang ({selectedBidangIds.length})</span>
              </button>
            </div>

            {/* Search */}
            <div className="relative mb-2">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={activeTab === 'users' ? 'Cari nama pegawai / bidang...' : 'Cari nama bidang...'}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-400"
              />
            </div>

            {/* List */}
            <div className="border border-slate-200 rounded-xl max-h-40 overflow-y-auto divide-y divide-slate-100 custom-scrollbar bg-white">
              {loadingTargets ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 size={15} className="animate-spin" />
                  <span>Memuat daftar tujuan...</span>
                </div>
              ) : activeTab === 'users' ? (
                filteredUsers.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-400">Tidak ada pegawai ditemukan</div>
                ) : (
                  filteredUsers.map(u => {
                    const checked = selectedUserIds.includes(Number(u.id));
                    return (
                      <label
                        key={u.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-slate-50 transition-colors ${
                          checked ? 'bg-blue-50/50' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUser(Number(u.id))}
                            className="w-3.5 h-3.5 rounded text-blue-600 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-700 truncate">
                              {u.nama_lengkap || u.username}
                            </div>
                            {(u.bidang_singkatan || u.bidang_nama) && (
                              <div className="text-[10px] text-slate-400 truncate">
                                {u.bidang_singkatan || u.bidang_nama}
                              </div>
                            )}
                          </div>
                        </div>
                      </label>
                    );
                  })
                )
              ) : filteredBidangs.length === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400">Tidak ada bidang ditemukan</div>
              ) : (
                filteredBidangs.map(b => {
                  const checked = selectedBidangIds.includes(Number(b.id));
                  return (
                    <label
                      key={b.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-slate-50 transition-colors ${
                        checked ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBidang(Number(b.id))}
                          className="w-3.5 h-3.5 rounded text-blue-600 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-700 truncate">
                            {b.nama_bidang || b.nama}
                          </div>
                          {(b.singkatan || b.singkatan_bidang) && (
                            <div className="text-[10px] text-slate-400">{b.singkatan || b.singkatan_bidang}</div>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              Catatan (Opsional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Tolong direview sebelum rapat..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-400"
            />
          </div>

          {feedback && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-bold ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setPayload(null)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isSending || (selectedUserIds.length === 0 && selectedBidangIds.length === 0)}
            onClick={handleSubmitShare}
            className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
          >
            {isSending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            <span>Bagikan</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
