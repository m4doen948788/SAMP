import React, { useState, useEffect, useRef } from 'react';
import { KksLayout } from './KksLayout';
import { KksDashboardPage } from './KksDashboardPage';
import { KksWorkspacePage } from './KksWorkspacePage';
import { KksOpdProfilePage } from './KksOpdProfilePage';
import { KksLaporanKeterisianModal } from './KksLaporanKeterisianModal';
import { KksAdminSettings } from './KksAdminSettings';
import { KksLoginPage } from './KksLoginPage';
import { kksApi } from '../services/kksApi';
import { useAuth } from '../../../contexts/AuthContext';
import { Building2, CheckCircle2, Eye, X, FileText, Layers, FileSpreadsheet } from 'lucide-react';
import { KksLeaderboardOpd, KksIndikator } from '../types';

interface Props {
  onExitToSamp?: () => void;
  initialTab?: 'dashboard' | 'workspace' | 'opd-profile' | 'leaderboard' | 'admin' | 'login';
}

export const KksApp: React.FC<Props> = ({ onExitToSamp, initialTab = 'dashboard' }) => {
  const { isAuthenticated, user } = useAuth();
  const isBapperidaOrAdmin = isAuthenticated && (user?.tipe_user_id === 1 || user?.instansi_id === 2);

  // Helper untuk membaca parameter URL atau localStorage agar saat refresh halaman tidak berpindah
  const getInitialTab = (): 'dashboard' | 'workspace' | 'opd-profile' | 'leaderboard' | 'admin' | 'login' => {
    if (!isAuthenticated) {
      return 'dashboard';
    }
    const isValidTab = (t: string | null): t is 'dashboard' | 'workspace' | 'opd-profile' | 'leaderboard' | 'admin' => {
      if (t === 'dashboard' || t === 'workspace' || t === 'opd-profile') return true;
      if ((t === 'leaderboard' || t === 'admin') && (user?.tipe_user_id === 1 || user?.instansi_id === 2)) return true;
      return false;
    };
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const urlTab = p.get('tab');
      if (isValidTab(urlTab)) {
        return urlTab;
      }
      const savedTab = localStorage.getItem('kks_active_tab');
      if (isValidTab(savedTab)) {
        return savedTab;
      }
    }
    return initialTab === 'login' ? 'dashboard' : (initialTab || 'dashboard');
  };

  const getInitialTahun = (): number => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const urlTahun = p.get('tahun');
      if (urlTahun && !isNaN(Number(urlTahun))) {
        return Number(urlTahun);
      }
      const savedTahun = localStorage.getItem('kks_selected_tahun');
      if (savedTahun && !isNaN(Number(savedTahun))) {
        return Number(savedTahun);
      }
    }
    return 2026;
  };

  const getInitialTatanan = (): number | null => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const urlTat = p.get('tatanan');
      if (urlTat === 'all') return null;
      if (urlTat && !isNaN(Number(urlTat))) {
        return Number(urlTat);
      }
      const savedTat = localStorage.getItem('kks_active_tatanan_id');
      if (savedTat === 'all') return null;
      if (savedTat && !isNaN(Number(savedTat))) {
        return Number(savedTat);
      }
    }
    return null;
  };

  const [activeTab, setActiveTabState] = useState<'dashboard' | 'workspace' | 'opd-profile' | 'leaderboard' | 'admin' | 'login'>(getInitialTab);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const pendingPostLoginRef = useRef<(() => void) | null>(null);
  const [selectedTahun, setSelectedTahunState] = useState<number>(getInitialTahun);
  const [availableYears, setAvailableYears] = useState<number[]>([2026]);
  const [selectedTatananForWorkspace, setSelectedTatananForWorkspace] = useState<number | null>(getInitialTatanan);
  const [focusIndikatorId, setFocusIndikatorId] = useState<number | null>(null);

  // Sync perubahan tab, tahun, dan tatanan ke localStorage dan URL address bar
  const updateKksUrl = (newParams: { tab?: string; tahun?: number; tatanan?: number | string | null }) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (newParams.tab !== undefined) {
      url.searchParams.set('tab', newParams.tab);
    }
    if (newParams.tahun !== undefined) {
      url.searchParams.set('tahun', String(newParams.tahun));
    }
    if (newParams.tatanan !== undefined) {
      if (newParams.tatanan === null || newParams.tatanan === 'all') {
        url.searchParams.set('tatanan', 'all');
      } else {
        url.searchParams.set('tatanan', String(newParams.tatanan));
      }
    }
    window.history.replaceState({}, '', url.toString());
  };

  const setActiveTabDirect = (tab: 'dashboard' | 'workspace' | 'opd-profile' | 'leaderboard' | 'admin') => {
    setActiveTabState(tab);
    localStorage.setItem('kks_active_tab', tab);
    updateKksUrl({ tab });
  };

  const setActiveTab = (tab: 'dashboard' | 'workspace' | 'opd-profile' | 'leaderboard' | 'admin' | 'login') => {
    if (!isAuthenticated && tab !== 'dashboard') {
      pendingPostLoginRef.current = tab === 'login' ? null : () => setActiveTabDirect(tab);
      setIsLoginModalOpen(true);
      return;
    }
    if (tab === 'login') {
      setActiveTabDirect('dashboard');
      return;
    }
    if ((tab === 'leaderboard' || tab === 'admin') && !isBapperidaOrAdmin) {
      setActiveTabDirect('dashboard');
      return;
    }
    setActiveTabDirect(tab);
  };

  const prevAuthRef = useRef(isAuthenticated);
  useEffect(() => {
    if (!isAuthenticated) {
      localStorage.removeItem('kks_admin_expanded_tatanan');
      localStorage.removeItem('kks_opd_profile_expanded_tatanan');
      if (activeTab !== 'dashboard') {
        setActiveTabDirect('dashboard');
      }
    } else if (isAuthenticated && (activeTab === 'leaderboard' || activeTab === 'admin') && !isBapperidaOrAdmin) {
      setActiveTabDirect('dashboard');
    }
    prevAuthRef.current = isAuthenticated;
  }, [isAuthenticated, activeTab, isBapperidaOrAdmin]);

  const setSelectedTahun = (tahun: number) => {
    setSelectedTahunState(tahun);
    localStorage.setItem('kks_selected_tahun', String(tahun));
    updateKksUrl({ tahun });
  };

  const handleSelectTatanan = (tatananId: number | null) => {
    setSelectedTatananForWorkspace(tatananId);
    if (tatananId === null) {
      localStorage.setItem('kks_active_tatanan_id', 'all');
    } else {
      localStorage.setItem('kks_active_tatanan_id', String(tatananId));
    }
    updateKksUrl({ tatanan: tatananId === null ? 'all' : tatananId });
  };
  
  // Leaderboard data for full view
  const [leaderboardData, setLeaderboardData] = useState<KksLeaderboardOpd[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const [isLaporanModalOpen, setIsLaporanModalOpen] = useState(false);

  // Modal daftar indikator per OPD (hanya saat login)
  const [selectedOpdModal, setSelectedOpdModal] = useState<KksLeaderboardOpd | null>(null);
  const [opdIndicators, setOpdIndicators] = useState<KksIndikator[]>([]);
  const [loadingOpdIndicators, setLoadingOpdIndicators] = useState(false);

  // Lock body scroll when OPD indicators modal is open
  useEffect(() => {
    if (!selectedOpdModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedOpdModal]);

  const handleOpenOpdIndicators = async (opd: KksLeaderboardOpd) => {
    if (!isAuthenticated || !opd.instansi_id) return;
    setSelectedOpdModal(opd);
    setLoadingOpdIndicators(true);
    setOpdIndicators([]);
    try {
      const res = await kksApi.getIndikatorList({
        tahun: selectedTahun,
        opd_id: opd.instansi_id
      });
      if (res.success && res.data) {
        setOpdIndicators(res.data);
      }
    } catch (err) {
      console.error('Error loading OPD indicators:', err);
    } finally {
      setLoadingOpdIndicators(false);
    }
  };

  const fetchYears = async () => {
    try {
      const res = await kksApi.getPeriodeList();
      if (res.success && res.data && res.data.length > 0) {
        const years = res.data.map(p => p.tahun);
        setAvailableYears(years);
        if (!years.includes(selectedTahun)) {
          setSelectedTahun(years[0]);
        }
      }
    } catch (err) {
      console.error('Error load periode years:', err);
    }
  };

  useEffect(() => {
    fetchYears();
  }, []);

  const loadLeaderboard = async () => {
    setLoadingLeaderboard(true);
    try {
      const res = await kksApi.getLeaderboardOpd(selectedTahun);
      if (res.success && res.data) {
        setLeaderboardData(res.data);
      }
    } catch (err) {
      console.error('Error leaderboard:', err);
    } finally {
      setLoadingLeaderboard(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'leaderboard') {
      loadLeaderboard();
    }
  }, [activeTab, selectedTahun]);

  return (
    <KksLayout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      selectedTahun={selectedTahun}
      setSelectedTahun={setSelectedTahun}
      availableYears={availableYears}
      onExitToSamp={onExitToSamp}
    >
      {activeTab === 'dashboard' && (
        <KksDashboardPage
          selectedTahun={selectedTahun}
          setSelectedTahun={setSelectedTahun}
          availableYears={availableYears}
          onOpenTatanan={(tatananId) => {
            if (!isAuthenticated) {
              pendingPostLoginRef.current = () => {
                handleSelectTatanan(tatananId);
                setActiveTabDirect('workspace');
              };
              setIsLoginModalOpen(true);
              return;
            }
            handleSelectTatanan(tatananId);
            setActiveTabDirect('workspace');
          }}
          onGoToLeaderboard={() => {
            if (!isAuthenticated) {
              pendingPostLoginRef.current = () => {
                setActiveTabDirect('leaderboard');
              };
              setIsLoginModalOpen(true);
              return;
            }
            if (isBapperidaOrAdmin) {
              setActiveTabDirect('leaderboard');
            }
          }}
          onGoToOpdProfile={() => {
            if (!isAuthenticated) {
              pendingPostLoginRef.current = () => setActiveTabDirect('opd-profile');
              setIsLoginModalOpen(true);
              return;
            }
            setActiveTabDirect('opd-profile');
          }}
          onGoToLogin={() => {
            pendingPostLoginRef.current = null;
            setIsLoginModalOpen(true);
          }}
        />
      )}

      {activeTab === 'workspace' && (
        <KksWorkspacePage
          selectedTahun={selectedTahun}
          initialTatananId={selectedTatananForWorkspace}
          focusIndikatorId={focusIndikatorId}
          onFocusIndikatorHandled={() => setFocusIndikatorId(null)}
          onTatananChange={handleSelectTatanan}
        />
      )}

      {activeTab === 'opd-profile' && isAuthenticated && (
        <KksOpdProfilePage
          selectedTahun={selectedTahun}
          setSelectedTahun={setSelectedTahun}
          availableYears={availableYears}
          onOpenTatanan={(tatananId, indikatorId) => {
            handleSelectTatanan(tatananId);
            setFocusIndikatorId(indikatorId || null);
            setActiveTabDirect('workspace');
          }}
        />
      )}

      {activeTab === 'leaderboard' && isBapperidaOrAdmin && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                <Building2 className="w-6 h-6 text-blue-600" />
                <span>Peringkat &amp; Kinerja Upload Dokumen Bukti Dukung {leaderboardData.length > 0 ? `${leaderboardData.length} OPD` : 'OPD'}</span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Data evaluasi kepatuhan kelengkapan bukti fisik penilaian mandiri KKS Tahun {selectedTahun}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsLaporanModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer self-start sm:self-auto shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Laporan Keterisian</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black uppercase text-slate-400">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Nama Perangkat Daerah (OPD)</th>
                  <th className="py-3 px-4 text-center">Jml Indikator</th>
                  <th className="py-3 px-4 text-center">Berkas Terunggah</th>
                  <th className="py-3 px-4">Persentase Upload</th>
                  <th className="py-3 px-4 text-center">Perlu Revisi</th>
                  <th className="py-3 px-4 text-right">Rata-Rata Nilai</th>
                  {isAuthenticated && (
                    <th className="py-3 px-4 text-center">Indikator</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingLeaderboard ? (
                  <tr>
                    <td colSpan={isAuthenticated ? 8 : 7} className="py-8 text-center text-slate-400 font-bold">
                      Memuat data...
                    </td>
                  </tr>
                ) : leaderboardData.map((opd) => {
                  const pct = opd.persentase_upload;
                  const badgeColor =
                    pct >= 80
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : pct >= 50
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200';

                  return (
                    <tr key={opd.instansi_id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-4 font-black text-slate-400">
                        #{opd.rank}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 text-sm">{opd.singkatan_opd}</div>
                        <div className="text-[11px] text-slate-400 font-medium">{opd.nama_opd}</div>
                      </td>
                      <td className="py-3.5 px-4 text-center font-bold text-slate-700">
                        {opd.total_indikator}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className={`text-sm font-black tabular-nums leading-none ${opd.total_bukti > 0 ? 'text-emerald-700' : 'text-slate-300'}`}>
                          {opd.total_bukti}
                        </div>
                        <div className="inline-flex items-center divide-x divide-slate-200/80 mt-1.5 rounded-lg bg-slate-50 border border-slate-200/70 text-[10px] font-bold tabular-nums overflow-hidden">
                          <span className={`px-2 py-0.5 ${(opd.total_bukti_2025 ?? 0) > 0 ? 'bg-emerald-50/90 text-emerald-700' : 'text-slate-400'}`}>
                            2025: {opd.total_bukti_2025 ?? 0}
                          </span>
                          <span className={`px-2 py-0.5 ${(opd.total_bukti_2026 ?? 0) > 0 ? 'bg-teal-50/90 text-teal-700' : 'text-slate-400'}`}>
                            2026: {opd.total_bukti_2026 ?? 0}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 w-56">
                        <div className="flex items-center gap-2">
                          <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded border shrink-0 ${badgeColor}`}>
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center font-bold text-amber-600">
                        {opd.total_revisi}
                      </td>
                      <td className="py-3.5 px-4 text-right font-black text-slate-900 text-sm">
                        {opd.avg_skor}
                      </td>
                      {isAuthenticated && (
                        <td className="py-3.5 px-4 text-center">
                          {opd.instansi_id > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleOpenOpdIndicators(opd)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lihat Indikator</span>
                            </button>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL DAFTAR INDIKATOR PER OPD (HANYA SAAT LOGIN) */}
      {isAuthenticated && selectedOpdModal && (
        <div
          onClick={() => setSelectedOpdModal(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/70 text-xs font-bold">
                    {selectedOpdModal.singkatan_opd}
                  </span>
                  <span className="text-xs font-bold text-slate-400">
                    {opdIndicators.length} Indikator Tertaut
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  {selectedOpdModal.nama_opd}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOpdModal(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
              {loadingOpdIndicators ? (
                <div className="py-12 text-center text-sm font-bold text-slate-400">
                  Memuat daftar indikator...
                </div>
              ) : opdIndicators.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400 space-y-2">
                  <Layers className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="font-bold">Belum ada indikator yang tertaut ke dinas ini.</p>
                </div>
              ) : (
                opdIndicators.map((ind) => {
                  const isMainOpd = Number(ind.instansi_pengampu_id) === Number(selectedOpdModal.instansi_id);
                  const buktiCount = (ind.bukti_dukung_list || []).length;
                  return (
                    <div
                      key={ind.id}
                      className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-800 font-bold text-xs">
                            No. {ind.nomor_indikator}
                          </span>
                          <span className="text-xs font-semibold text-slate-500">
                            {ind.nama_tatanan}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            isMainOpd
                              ? 'bg-blue-50 text-blue-700 border border-blue-200/70'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
                          }`}>
                            {isMainOpd ? 'Pengampu Utama' : 'Lintas / Crosscutting'}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-900 leading-snug">
                          {ind.nama_indikator}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0 text-xs">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold ${
                          buktiCount > 0
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}>
                          <FileText className="w-3 h-3" />
                          {buktiCount} Berkas
                        </span>
                        {(ind.skor_provinsi !== null && ind.skor_provinsi !== undefined) && (
                          <span className="text-[11px] font-bold text-blue-700">
                            Prov: {ind.skor_provinsi}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setSelectedOpdModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'admin' && (
        <KksAdminSettings
          selectedTahun={selectedTahun}
          availableYears={availableYears}
          onRefreshYears={fetchYears}
        />
      )}

      <KksLaporanKeterisianModal
        isOpen={isLaporanModalOpen}
        onClose={() => setIsLaporanModalOpen(false)}
        selectedTahun={selectedTahun}
      />

      {!isAuthenticated && isLoginModalOpen && (
        <KksLoginPage
          onSuccess={() => {
            setIsLoginModalOpen(false);
            const nextAction = pendingPostLoginRef.current;
            pendingPostLoginRef.current = null;
            if (nextAction) {
              nextAction();
            }
          }}
          onCancel={() => {
            pendingPostLoginRef.current = null;
            setIsLoginModalOpen(false);
          }}
        />
      )}
    </KksLayout>
  );
};
export default KksApp;
