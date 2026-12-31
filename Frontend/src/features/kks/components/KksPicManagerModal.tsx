import React, { useEffect, useMemo, useState } from 'react';
import { X, UserPlus, Users, ShieldCheck, AlertCircle, Search, CheckCircle2 } from 'lucide-react';
import { kksApi } from '../services/kksApi';
import { KksOpdPic } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  instansiId: number;
  instansiNama?: string;
  editingPic?: KksOpdPic | null;
  onSaved: (message: string) => void;
}

const ROLE_OPTIONS = ['Koordinator', 'PIC', 'Operator', 'Tim Teknis'];

export const KksPicManagerModal: React.FC<Props> = ({
  isOpen,
  onClose,
  instansiId,
  instansiNama,
  editingPic = null,
  onSaved
}) => {
  const [addMode, setAddMode] = useState<'existing' | 'new'>('existing');
  const [candidates, setCandidates] = useState<KksOpdPic[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);

  const [selectedProfilId, setSelectedProfilId] = useState<number | ''>('');
  const [candidateSearch, setCandidateSearch] = useState('');
  const [peran, setPeran] = useState<string>('PIC');

  // New SAMP employee fields
  const [namaLengkap, setNamaLengkap] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nip, setNip] = useState('');
  const [noHp, setNoHp] = useState('');
  const [email, setEmail] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (editingPic) {
      setPeran(editingPic.peran || 'PIC');
      return;
    }
    setAddMode('existing');
    setSelectedProfilId('');
    setCandidateSearch('');
    setPeran('PIC');
    setNamaLengkap('');
    setUsername('');
    setPassword('');
    setNip('');
    setNoHp('');
    setEmail('');

    setLoadingCandidates(true);
    kksApi.getOpdPicList(instansiId)
      .then((res) => {
        if (res.success && res.data) {
          setCandidates(res.data.candidates || []);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingCandidates(false));
  }, [isOpen, instansiId, editingPic]);

  const filteredCandidates = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c) =>
      `${c.nama_lengkap || ''} ${c.username || ''} ${c.jabatan_nama || ''}`.toLowerCase().includes(q)
    );
  }, [candidates, candidateSearch]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      if (editingPic && editingPic.penugasan_id) {
        const res = await kksApi.updateOpdPic(editingPic.penugasan_id, peran);
        if (res.success) {
          onSaved(res.message);
          onClose();
        } else {
          setErrorMsg(res.message || 'Gagal memperbarui PIC KKS.');
        }
        return;
      }

      if (addMode === 'existing') {
        if (!selectedProfilId) {
          setErrorMsg('Harap pilih pegawai terlebih dahulu.');
          return;
        }
        const res = await kksApi.addOpdPic({
          instansi_id: instansiId,
          profil_pegawai_id: Number(selectedProfilId),
          peran,
          create_new_user: false
        });
        if (res.success) {
          onSaved(res.message);
          onClose();
        } else {
          setErrorMsg(res.message || 'Gagal menambahkan PIC KKS.');
        }
      } else {
        const res = await kksApi.addOpdPic({
          instansi_id: instansiId,
          peran,
          create_new_user: true,
          nama_lengkap: namaLengkap,
          username,
          password,
          nip,
          no_hp: noHp,
          email
        });
        if (res.success) {
          onSaved(res.message);
          onClose();
        } else {
          setErrorMsg(res.message || 'Gagal mendaftarkan pegawai & PIC KKS.');
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Terjadi kesalahan saat menyimpan PIC KKS.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-black uppercase">
              {editingPic ? 'Edit Peran PIC KKS' : 'Tambah PIC KKS'}
            </span>
            <h3 className="text-xl font-black text-slate-900 mt-1">
              {editingPic ? (editingPic.nama_lengkap || editingPic.username) : (instansiNama || 'Kelola PIC Dinas')}
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">
              {editingPic
                ? 'Ubah peran personil dalam tim pengelola KKS.'
                : 'Terintegrasi dengan Master Pegawai & Akun SAMP.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto overscroll-contain p-6 space-y-5 text-[15px]">
            {errorMsg && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {!editingPic && (
              <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-2xl text-sm font-bold">
                <button
                  type="button"
                  onClick={() => setAddMode('existing')}
                  className={`py-2.5 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    addMode === 'existing' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Pilih Pegawai</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode('new')}
                  className={`py-2.5 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    addMode === 'new' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Daftarkan Pegawai Baru</span>
                </button>
              </div>
            )}

            {!editingPic && addMode === 'existing' && (
              <div className="space-y-2.5">
                <label className="block text-sm font-bold text-slate-700">
                  Pilih Pegawai *
                </label>
                {loadingCandidates ? (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-400 font-semibold">
                    Memuat daftar pegawai...
                  </div>
                ) : candidates.length === 0 ? (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                    Semua pegawai aktif di dinas ini sudah menjadi PIC KKS, atau belum ada pegawai terdaftar. Gunakan tab <strong>Daftarkan Pegawai Baru</strong> untuk menambahkannya sekaligus.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
                    <div className="p-2.5 border-b border-slate-100 bg-slate-50/70">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={candidateSearch}
                          onChange={(e) => setCandidateSearch(e.target.value)}
                          placeholder="Cari nama pegawai, username, atau jabatan..."
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                      {filteredCandidates.length === 0 ? (
                        <div className="p-4 text-center text-sm text-slate-400 font-medium">
                          Pegawai tidak ditemukan.
                        </div>
                      ) : (
                        filteredCandidates.map((c) => {
                          const isSelected = Number(selectedProfilId) === Number(c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedProfilId(c.id)}
                              className={`w-full text-left px-3.5 py-2.5 text-sm transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected ? 'bg-emerald-50 text-emerald-900' : 'hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-bold truncate">
                                  {c.nama_lengkap}
                                  {c.username && (
                                    <span className="ml-2 text-xs font-semibold text-emerald-700">@{c.username}</span>
                                  )}
                                </div>
                                {c.jabatan_nama && (
                                  <div className="text-xs text-slate-500 truncate">{c.jabatan_nama}</div>
                                )}
                              </div>
                              {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!editingPic && addMode === 'new' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200 text-blue-900 text-sm flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>
                    Pegawai ini akan otomatis didaftarkan ke <strong>Master Pegawai &amp; Akun Login SAMP</strong> pada dinas ini sekaligus ditugaskan sebagai PIC KKS.
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1.5">Nama Lengkap (dengan Gelar) *</label>
                  <input
                    type="text"
                    required
                    value={namaLengkap}
                    onChange={(e) => setNamaLengkap(e.target.value)}
                    placeholder="Contoh: dr. Budi Santoso, M.Kes"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] focus:bg-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1.5">Username Login SAMP *</label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="contoh: budi_dinkes"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] focus:bg-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-800 mb-1.5">Password Login *</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] focus:bg-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1">NIP (Opsional)</label>
                    <input
                      type="text"
                      value={nip}
                      onChange={(e) => setNip(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1">No. HP / WA</label>
                    <input
                      type="text"
                      value={noHp}
                      onChange={(e) => setNoHp(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Peran di KKS */}
            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Peran di Program KKS</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ROLE_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setPeran(r)}
                    className={`py-2.5 px-3 rounded-xl border text-sm font-bold transition-all cursor-pointer ${
                      peran === r
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-[15px] font-bold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || (!editingPic && addMode === 'existing' && candidates.length === 0)}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[15px] font-black shadow-md shadow-emerald-600/20 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editingPic ? 'Simpan Peran' : 'Simpan PIC KKS'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
