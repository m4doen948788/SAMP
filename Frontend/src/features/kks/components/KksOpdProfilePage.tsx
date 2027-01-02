import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2, Users, ClipboardList, FileText, CheckCircle2,
  Calendar, Search, ArrowRight, Phone, Mail,
  Layers, Award, PieChart, FileSpreadsheet, Plus, Pencil, Trash2, ChevronDown, ChevronRight
} from 'lucide-react';
import { kksApi } from '../services/kksApi';
import { KksOpdProfileData, KksOpdPic } from '../types';
import { KksLaporanKeterisianModal } from './KksLaporanKeterisianModal';
import { KksPicManagerModal } from './KksPicManagerModal';
import { useAuth } from '../../../contexts/AuthContext';

interface Props {
  selectedTahun: number;
  setSelectedTahun: (tahun: number) => void;
  availableYears: number[];
  onOpenTatanan: (tatananId: number, indikatorId?: number) => void;
}

export const KksOpdProfilePage: React.FC<Props> = ({
  selectedTahun,
  setSelectedTahun,
  availableYears,
  onOpenTatanan
}) => {
  const { user } = useAuth();
  const isBapperidaOrAdmin = user?.tipe_user_id === 1 || user?.instansi_id === 2;
  const [instansiList, setInstansiList] = useState<Array<{ id: number; instansi: string; singkatan?: string }>>([]);
  const [selectedInstansiId, setSelectedInstansiId] = useState<number | null>(user?.instansi_id || null);
  const [isOpdDropdownOpen, setIsOpdDropdownOpen] = useState(false);
  const [opdSearchQuery, setOpdSearchQuery] = useState('');
  const opdDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpdDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (opdDropdownRef.current && !opdDropdownRef.current.contains(e.target as Node)) {
        setIsOpdDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpdDropdownOpen]);

  const filteredInstansiList = useMemo(() => {
    const q = opdSearchQuery.trim().toLowerCase();
    if (!q) return instansiList;
    return instansiList.filter((inst) =>
      `${inst.singkatan || ''} ${inst.instansi}`.toLowerCase().includes(q)
    );
  }, [instansiList, opdSearchQuery]);

  const [profile, setProfile] = useState<KksOpdProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'utama' | 'crosscutting'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'filled' | 'empty'>('all');
  const [isLaporanOpen, setIsLaporanOpen] = useState(false);
  const [isPicModalOpen, setIsPicModalOpen] = useState(false);
  const [editingPic, setEditingPic] = useState<KksOpdPic | null>(null);

  const OPD_EXPANDED_KEY = 'kks_opd_profile_expanded_tatanan';
  const [expandedTatananIds, setExpandedTatananIds] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(OPD_EXPANDED_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(Number).filter((n) => !isNaN(n)) : [];
    } catch {
      return [];
    }
  });

  const toggleTatananExpand = (tatananId: number) => {
    setExpandedTatananIds((prev) => {
      const next = prev.includes(tatananId)
        ? prev.filter((id) => id !== tatananId)
        : [...prev, tatananId];
      try {
        localStorage.setItem(OPD_EXPANDED_KEY, JSON.stringify(next));
      } catch { /* ignore */ }
      return next;
    });
  };

  useEffect(() => {
    if (!isBapperidaOrAdmin) return;
    kksApi.getLeaderboardOpd(selectedTahun)
      .then((res) => {
        if (res.success && Array.isArray(res.data)) {
          const kksOpds = res.data
            .filter((opd) => Number(opd.instansi_id) > 0)
            .map((opd) => ({
              id: Number(opd.instansi_id),
              instansi: opd.nama_opd,
              singkatan: opd.singkatan_opd
            }))
            .sort((a, b) => (a.singkatan || a.instansi).localeCompare(b.singkatan || b.instansi));
          setInstansiList(kksOpds);
          if (!selectedInstansiId && kksOpds.length > 0) {
            setSelectedInstansiId(kksOpds[0].id);
          }
        }
      })
      .catch(() => {});
  }, [isBapperidaOrAdmin, selectedTahun]);

  const fetchProfile = async (tahun: number, instId?: number | null) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await kksApi.getOpdProfile(tahun, isBapperidaOrAdmin ? (instId ?? selectedInstansiId) : null);
      if (res.success && res.data) {
        setProfile(res.data);
      } else {
        setErrorMsg(res.message || 'Gagal memuat profil dinas.');
      }
    } catch (err) {
      console.error('Error fetching OPD profile:', err);
      setErrorMsg('Terjadi kesalahan saat memuat profil dinas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile(selectedTahun, selectedInstansiId);
  }, [selectedTahun, selectedInstansiId]);

  const filteredIndikator = useMemo(() => {
    if (!profile) return [];
    const q = searchQuery.trim().toLowerCase();
    return profile.indikator.filter((ind) => {
      if (roleFilter === 'utama' && Number(ind.is_pengampu_utama) !== 1) return false;
      if (roleFilter === 'crosscutting' && Number(ind.is_pengampu_utama) === 1) return false;
      if (statusFilter === 'filled' && Number(ind.total_bukti) === 0) return false;
      if (statusFilter === 'empty' && Number(ind.total_bukti) > 0) return false;
      if (q) {
        const hay = `${ind.nomor_indikator} ${ind.nama_indikator} ${ind.nama_tatanan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [profile, searchQuery, roleFilter, statusFilter]);

  const tatananBreakdown = useMemo(() => {
    if (!profile) return [];
    const map = new Map<number, { tatananId: number; nomor: number; label: string; total: number; filled: number }>();
    for (const ind of profile.indikator) {
      const key = ind.tatanan_id;
      const existing = map.get(key) || {
        tatananId: ind.tatanan_id,
        nomor: ind.nomor_tatanan,
        label: ind.nomor_tatanan === 0 ? 'Kelembagaan' : `Tatanan ${ind.nomor_tatanan}`,
        total: 0,
        filled: 0
      };
      existing.total += 1;
      if (Number(ind.total_bukti) > 0) existing.filled += 1;
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.nomor - b.nomor);
  }, [profile]);

  const tatananGroups = useMemo(() => {
    const map = new Map<number, { tatananId: number; nomor: number; nama: string; items: typeof filteredIndikator }>();
    for (const ind of filteredIndikator) {
      const existing = map.get(ind.tatanan_id) || {
        tatananId: ind.tatanan_id,
        nomor: ind.nomor_tatanan,
        nama: ind.nama_tatanan,
        items: []
      };
      existing.items.push(ind);
      map.set(ind.tatanan_id, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.nomor - b.nomor);
  }, [filteredIndikator]);

  const setAllExpanded = (expand: boolean) => {
    const next = expand ? tatananGroups.map((g) => g.tatananId) : [];
    setExpandedTatananIds(next);
    try {
      localStorage.setItem(OPD_EXPANDED_KEY, JSON.stringify(next));
    } catch { /* ignore */ }
  };

  const periodeLabel = (yr: number) => `Penilaian ${yr === 2026 ? 2027 : yr}`;

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'P';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  if (loading && !profile) {
    return (
      <div className="bg-white rounded-3xl p-12 border border-slate-200/80 shadow-xs text-center text-base font-bold text-slate-400">
        Memuat profil dinas...
      </div>
    );
  }

  if (errorMsg && !profile) {
    return (
      <div className="bg-white rounded-3xl p-10 border border-rose-200 shadow-xs text-center space-y-2">
        <p className="text-lg font-bold text-rose-600">{errorMsg}</p>
        <p className="text-[15px] text-slate-500">Pastikan akun Anda terhubung dengan perangkat daerah (OPD).</p>
      </div>
    );
  }

  if (!profile) return null;

  const { instansi, pics, summary } = profile;
  const pct = Math.max(0, Math.min(100, summary.persentase_keterisian || 0));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* TOP COMPACT ROW: 1. PROFIL & KPI RINGKAS, 2. GRAFIK KETERISIAN, 3. LIST MODERN PIC */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* PANEL 1: PROFIL DINAS, DROPDOWN PERIODE & KPI RINGKAS */}
        <section className="lg:col-span-5 bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            {/* Baris Kontrol: Pilih Dinas (Bapperida), Periode Penilaian, Laporan */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {isBapperidaOrAdmin && instansiList.length > 0 && (
                  <div className="relative shrink-0" ref={opdDropdownRef}>
                    <button
                      type="button"
                      onClick={() => setIsOpdDropdownOpen((o) => !o)}
                      className="inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-blue-50/70 hover:bg-blue-100/70 border border-blue-200/80 text-slate-900 text-sm font-bold cursor-pointer max-w-[230px] transition-colors"
                      title="Pilih Dinas (OPD)"
                    >
                      <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="truncate">
                        {(() => {
                          const found = instansiList.find((i) => Number(i.id) === Number(selectedInstansiId || instansi.id));
                          return found?.singkatan || found?.instansi || instansi.singkatan || instansi.nama;
                        })()}
                      </span>
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>

                    {isOpdDropdownOpen && (
                      <div className="absolute left-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-3rem)] bg-white rounded-2xl border border-slate-200 shadow-xl z-40 overflow-hidden animate-in fade-in duration-150">
                        <div className="p-2.5 border-b border-slate-100 bg-slate-50/70">
                          <div className="relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              autoFocus
                              value={opdSearchQuery}
                              onChange={(e) => setOpdSearchQuery(e.target.value)}
                              placeholder="Cari nama / singkatan dinas..."
                              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                        </div>
                        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                          {filteredInstansiList.length === 0 ? (
                            <div className="p-4 text-center text-sm text-slate-400 font-medium">
                              Dinas tidak ditemukan
                            </div>
                          ) : (
                            filteredInstansiList.map((inst) => {
                              const isSelected = Number(inst.id) === Number(selectedInstansiId || instansi.id);
                              return (
                                <button
                                  key={inst.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedInstansiId(inst.id);
                                    setIsOpdDropdownOpen(false);
                                    setOpdSearchQuery('');
                                  }}
                                  className={`w-full text-left px-3.5 py-2.5 text-sm transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                                    isSelected ? 'bg-emerald-50 text-emerald-800 font-bold' : 'hover:bg-slate-50 text-slate-700'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold truncate">{inst.singkatan || inst.instansi}</div>
                                    {inst.singkatan && (
                                      <div className="text-xs text-slate-500 truncate">{inst.instansi}</div>
                                    )}
                                  </div>
                                  {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-sm font-bold shrink-0">
                  <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                  <select
                    value={selectedTahun}
                    onChange={(e) => setSelectedTahun(Number(e.target.value))}
                    className="bg-transparent text-slate-900 text-sm font-bold focus:outline-none cursor-pointer"
                  >
                    {(availableYears.length > 0 ? availableYears : [2026]).map((yr) => (
                      <option key={yr} value={yr} className="bg-white text-slate-900">
                        {periodeLabel(yr)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsLaporanOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-2xs transition-colors cursor-pointer shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Laporan</span>
              </button>
            </div>

            {/* Identitas Dinas */}
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-black uppercase">
                    Profil Dinas
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-bold">
                    {instansi.singkatan}
                  </span>
                </div>
                <h1 className="text-xl font-black text-slate-900 tracking-tight leading-snug mt-1 break-words">
                  {instansi.nama}
                </h1>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-slate-100">
            <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/70">
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-slate-400" />
                Indikator
              </span>
              <div className="text-xl font-black text-slate-900 mt-0.5">{summary.total_indikator}</div>
              <div className="text-[11px] text-slate-500 font-medium truncate">
                {summary.total_pengampu_utama} Utama • {summary.total_crosscutting} Lintas
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/70">
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                Berkas
              </span>
              <div className="text-xl font-black text-slate-900 mt-0.5">{summary.total_bukti}</div>
              <div className="text-[11px] font-bold text-slate-500 truncate">
                <span className={summary.total_bukti_2025 > 0 ? 'text-emerald-700' : ''}>25: {summary.total_bukti_2025}</span>
                {' · '}
                <span className={summary.total_bukti_2026 > 0 ? 'text-teal-700' : ''}>26: {summary.total_bukti_2026}</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/70">
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-amber-500" />
                Skor
              </span>
              <div className="text-xl font-black text-slate-900 mt-0.5">{summary.avg_skor}</div>
              <div className="text-[11px] text-slate-500 font-medium truncate">
                Rata-rata
              </div>
            </div>
          </div>
        </section>

        {/* PANEL 2: GRAFIK KETERISIAN BERKAS */}
        <section className="lg:col-span-4 bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-emerald-600" />
              <span>Grafik Keterisian</span>
            </h2>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 rounded-full">
              {summary.total_terisi_berkas} / {summary.total_indikator} Terisi
            </span>
          </div>

          <div className="flex items-center gap-4">
            {/* Donut SVG */}
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 88 88">
                <circle
                  cx="44"
                  cy="44"
                  r={radius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="9"
                />
                <circle
                  cx="44"
                  cy="44"
                  r={radius}
                  fill="none"
                  stroke="#059669"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-black text-slate-900 leading-none">{pct}%</span>
                <span className="text-[10px] font-bold text-slate-400 uppercase mt-0.5">Terisi</span>
              </div>
            </div>

            {/* Bar Chart per Tatanan */}
            <div className="flex-1 min-w-0 space-y-2 max-h-[120px] overflow-y-auto overflow-x-hidden pr-1">
              {tatananBreakdown.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada data tatanan.</p>
              ) : (
                tatananBreakdown.map((item) => {
                  const barPct = item.total > 0 ? Math.round((item.filled / item.total) * 100) : 0;
                  return (
                    <div key={item.tatananId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold gap-2">
                        <span className="text-slate-700 truncate">{item.label}</span>
                        <span className="text-slate-600 tabular-nums shrink-0">
                          {item.filled}/{item.total}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            barPct >= 80 ? 'bg-emerald-500' : barPct > 0 ? 'bg-teal-500' : 'bg-slate-200'
                          }`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* PANEL 3: LIST MODERN PIC DINAS */}
        <section className="lg:col-span-3 bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              <h2 className="text-base font-black text-slate-900">PIC Dinas</h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-black">
                {pics.length}
              </span>
            </div>

            {profile.can_manage_pic && (
              <button
                type="button"
                onClick={() => {
                  setEditingPic(null);
                  setIsPicModalOpen(true);
                }}
                title="Tambah PIC KKS"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            )}
          </div>

          {pics.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-4 text-center text-sm text-slate-400 font-medium gap-2">
              <span>Belum ada PIC KKS ditunjuk.</span>
              {profile.can_manage_pic && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPic(null);
                    setIsPicModalOpen(true);
                  }}
                  className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  + Tambah PIC sekarang
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-y-auto overflow-x-hidden max-h-[155px] pr-1 mt-1">
              {pics.map((pic) => {
                const displayName = pic.nama_lengkap || pic.username || 'Pegawai';
                const roleText = pic.jabatan_nama || pic.bidang_singkatan || pic.bidang_nama;

                return (
                  <div
                    key={pic.penugasan_id || pic.id}
                    className="py-2.5 first:pt-1.5 last:pb-1 flex items-center gap-2.5 min-w-0 group"
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                      {getInitials(displayName)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate" title={displayName}>
                          {displayName}
                        </p>
                        {pic.peran && (
                          <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200/70 px-1.5 py-0.5 rounded shrink-0">
                            {pic.peran}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2 text-xs text-slate-500 truncate min-w-0">
                          {pic.username && (
                            <span className="font-semibold text-emerald-700 shrink-0">@{pic.username}</span>
                          )}
                          {roleText && <span className="truncate">{roleText}</span>}
                          {pic.no_hp && (
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {pic.no_hp}
                            </span>
                          )}
                          {!pic.no_hp && pic.email && (
                            <span className="inline-flex items-center gap-0.5 truncate">
                              <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{pic.email}</span>
                            </span>
                          )}
                        </div>

                        {profile.can_manage_pic && pic.penugasan_id && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPic(pic);
                                setIsPicModalOpen(true);
                              }}
                              title="Edit Peran PIC"
                              className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Hapus ${displayName} dari daftar PIC KKS? (Akun SAMP tetap aktif)`)) return;
                                try {
                                  const res = await kksApi.deleteOpdPic(pic.penugasan_id!);
                                  if (res.success) {
                                    fetchProfile(selectedTahun, selectedInstansiId);
                                  }
                                } catch (e) {
                                  console.error(e);
                                }
                              }}
                              title="Hapus dari PIC KKS"
                              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* DAFTAR INDIKATOR YANG DIAMPU DINAS (KONTEN UTAMA) */}
      <section className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-blue-600" />
              <span>Daftar Indikator Dinas ({filteredIndikator.length})</span>
            </h2>
            <p className="text-[15px] text-slate-500 font-medium mt-0.5">
              Indikator yang menjadi tanggung jawab {instansi.singkatan} pada {periodeLabel(selectedTahun)}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor / nama indikator..."
                className="pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] text-slate-800 focus:bg-white focus:outline-none focus:border-emerald-500 w-64"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | 'utama' | 'crosscutting')}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="all">Semua Peran</option>
              <option value="utama">Pengampu Utama</option>
              <option value="crosscutting">Crosscutting</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'filled' | 'empty')}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="all">Semua Status Berkas</option>
              <option value="filled">Sudah Ada Berkas</option>
              <option value="empty">Belum Ada Berkas</option>
            </select>

            <button
              type="button"
              onClick={() => setAllExpanded(true)}
              className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[13px] transition-colors cursor-pointer"
            >
              Buka Semua
            </button>
            <button
              type="button"
              onClick={() => setAllExpanded(false)}
              className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[13px] transition-colors cursor-pointer"
            >
              Tutup Semua
            </button>
          </div>
        </div>

        {tatananGroups.length === 0 ? (
          <div className="py-12 text-center text-slate-400 font-semibold text-[15px]">
            Tidak ada indikator yang cocok dengan filter.
          </div>
        ) : (
          <div className="space-y-3">
            {tatananGroups.map((group) => {
              const isExpanded = expandedTatananIds.includes(group.tatananId);
              const filledCount = group.items.filter((ind) => Number(ind.total_bukti) > 0).length;

              return (
                <div
                  key={group.tatananId}
                  className="rounded-2xl border border-slate-200/90 overflow-hidden bg-white shadow-2xs"
                >
                  {/* Accordion Header Per Tatanan */}
                  <div
                    onClick={() => toggleTatananExpand(group.tatananId)}
                    className={`px-5 py-4 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                      isExpanded ? 'bg-emerald-50/70 border-b border-emerald-200/70' : 'bg-slate-50/70 hover:bg-slate-100/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        isExpanded ? 'bg-emerald-600 text-white' : 'bg-white text-slate-500 border border-slate-200'
                      }`}>
                        {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </div>

                      <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                        <span className="px-2.5 py-0.5 rounded-lg bg-slate-800 text-white text-xs font-black shrink-0">
                          {group.nomor === 0 ? 'Kelembagaan' : `Tatanan ${group.nomor}`}
                        </span>
                        <h3 className="text-base font-black text-slate-900 truncate">
                          {group.nama}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-3 py-1 rounded-full border text-[13px] font-bold ${
                        filledCount > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-white text-slate-500 border-slate-200'
                      }`}>
                        {filledCount}/{group.items.length} Terisi
                      </span>
                    </div>
                  </div>

                  {/* Accordion Body */}
                  {isExpanded && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-[13px] font-black uppercase text-slate-400 bg-slate-50/40">
                            <th className="py-3 px-4 w-20">No.</th>
                            <th className="py-3 px-4">Indikator</th>
                            <th className="py-3 px-4 w-40 text-center">Peran</th>
                            <th className="py-3 px-4 w-48 text-center">Berkas Terunggah</th>
                            <th className="py-3 px-4 w-24 text-center">Skor</th>
                            <th className="py-3 px-4 w-36 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-[15px]">
                          {group.items.map((ind) => {
                            const isUtama = Number(ind.is_pengampu_utama) === 1;
                            const skor = ind.skor_provinsi ?? ind.skor_nasional;
                            return (
                              <tr key={ind.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-4 px-4 font-black text-slate-700 align-top">
                                  {ind.nomor_indikator}
                                </td>
                                <td className="py-4 px-4 align-top">
                                  <p className="font-medium text-slate-900 leading-relaxed">{ind.nama_indikator}</p>
                                </td>
                                <td className="py-4 px-4 text-center align-top">
                                  <span className={`inline-block px-3 py-1 rounded-lg text-[13px] font-bold whitespace-nowrap ${
                                    isUtama
                                      ? 'bg-blue-50 text-blue-700 border border-blue-200/80'
                                      : 'bg-indigo-50 text-indigo-700 border border-indigo-200/80'
                                  }`}>
                                    {isUtama ? 'Pengampu Utama' : 'Crosscutting'}
                                  </span>
                                </td>
                                <td className="py-4 px-4 text-center align-top">
                                  <div className={`text-[15px] font-black ${ind.total_bukti > 0 ? 'text-emerald-700' : 'text-slate-300'}`}>
                                    {ind.total_bukti} Berkas
                                  </div>
                                  <div className="inline-flex items-center divide-x divide-slate-200 mt-1.5 rounded-lg bg-slate-50 border border-slate-200/70 text-xs font-bold overflow-hidden">
                                    <span className={`px-2.5 py-0.5 ${ind.total_bukti_2025 > 0 ? 'bg-emerald-50 text-emerald-700' : 'text-slate-400'}`}>
                                      2025: {ind.total_bukti_2025}
                                    </span>
                                    <span className={`px-2.5 py-0.5 ${ind.total_bukti_2026 > 0 ? 'bg-teal-50 text-teal-700' : 'text-slate-400'}`}>
                                      2026: {ind.total_bukti_2026}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-4 px-4 text-center align-top font-black text-slate-800">
                                  {skor !== null && skor !== undefined ? skor : <span className="text-slate-300">-</span>}
                                </td>
                                <td className="py-4 px-4 text-right align-top">
                                  <button
                                    type="button"
                                    onClick={() => onOpenTatanan(ind.tatanan_id, ind.id)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <span>Isi Bukti</span>
                                    <ArrowRight className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      <KksLaporanKeterisianModal
        isOpen={isLaporanOpen}
        onClose={() => setIsLaporanOpen(false)}
        selectedTahun={selectedTahun}
        scopedInstansiId={instansi.id}
        scopedInstansiNama={instansi.nama}
      />

      <KksPicManagerModal
        isOpen={isPicModalOpen}
        onClose={() => {
          setIsPicModalOpen(false);
          setEditingPic(null);
        }}
        instansiId={instansi.id}
        instansiNama={instansi.nama}
        editingPic={editingPic}
        onSaved={() => fetchProfile(selectedTahun, selectedInstansiId)}
      />
    </div>
  );
};
