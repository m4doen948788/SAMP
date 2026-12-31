import React, { useEffect, useState } from 'react';
import { 
  Award, CheckCircle2, AlertCircle, ArrowUpRight, 
  Layers, Upload, FileText, Check, Clock, TrendingUp,
  Building2, ChevronRight, Sparkles, Filter, ShieldCheck,
  HeartPulse, Home, GraduationCap, Store, Palmtree, Bus,
  Briefcase, AlertTriangle, Shield
} from 'lucide-react';
import { kksApi } from '../services/kksApi';
import { KksPeriode, KksStats, KksTatanan, KksLeaderboardOpd } from '../types';
import { useAuth } from '../../../contexts/AuthContext';

interface Props {
  selectedTahun: number;
  setSelectedTahun?: (tahun: number) => void;
  availableYears?: number[];
  onOpenTatanan: (tatananId: number) => void;
  onGoToLeaderboard: () => void;
  onGoToOpdProfile?: () => void;
  onGoToLogin: () => void;
}

const TATANAN_ICONS: Record<number, React.ReactNode> = {
  0: <Building2 className="w-5 h-5" />,
  1: <HeartPulse className="w-5 h-5" />,
  2: <Home className="w-5 h-5" />,
  3: <GraduationCap className="w-5 h-5" />,
  4: <Store className="w-5 h-5" />,
  5: <Briefcase className="w-5 h-5" />,
  6: <Palmtree className="w-5 h-5" />,
  7: <Bus className="w-5 h-5" />,
  8: <ShieldCheck className="w-5 h-5" />,
  9: <AlertTriangle className="w-5 h-5" />,
};

export const KksDashboardPage: React.FC<Props> = ({
  selectedTahun,
  setSelectedTahun,
  availableYears = [2026],
  onOpenTatanan,
  onGoToLeaderboard,
  onGoToOpdProfile,
  onGoToLogin
}) => {
  const { user, isAuthenticated } = useAuth();
  const isBapperida = isAuthenticated && (user?.tipe_user_id === 1 || user?.instansi_id === 2);
  const [loading, setLoading] = useState(true);
  const [periode, setPeriode] = useState<KksPeriode | null>(null);
  const [stats, setStats] = useState<KksStats | null>(null);
  const [tatananList, setTatananList] = useState<KksTatanan[]>([]);
  const [leaderboard, setLeaderboard] = useState<KksLeaderboardOpd[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [sumRes, leadRes] = await Promise.all([
          kksApi.getSummary(selectedTahun),
          kksApi.getLeaderboardOpd(selectedTahun)
        ]);

        if (sumRes.success && sumRes.data) {
          setPeriode(sumRes.data.periode);
          setStats(sumRes.data.stats);
          setTatananList(sumRes.data.tatananSummary || []);
        }

        if (leadRes.success && leadRes.data) {
          setLeaderboard(leadRes.data);
        }
      } catch (err) {
        console.error('Error fetching KKS dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [selectedTahun]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-3">
        <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-slate-500">Memuat data instrumen KKS...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      
      {/* 1. HERO BANNER: STATUS PREDIKAT SWASTI SABA */}
      <div className="max-w-4xl mx-auto relative overflow-hidden rounded-3xl bg-gradient-to-br from-white via-white to-slate-50/90 text-slate-900 p-6 sm:p-8 border border-slate-200/90 shadow-xs">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-10">
          {/* LEFT COLUMN */}
          <div className="flex flex-col justify-center gap-4">
            <p className="text-xs uppercase font-extrabold tracking-wider text-slate-400">
              Peringkat Capaian Kabupaten Saat Ini
            </p>

            <h1 className="m-0 text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-none text-slate-900 flex items-center gap-3.5">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6 sm:w-7 sm:h-7 text-amber-500" />
              </div>
              <span className="leading-none">{stats?.predikat || 'Belum Memenuhi Syarat'}</span>
            </h1>

            <div className="flex flex-wrap items-center gap-3">
              {isAuthenticated ? (
                <button
                  onClick={() => {
                    const kelembagaan = tatananList.find(t => t.nomor_tatanan === 0);
                    onOpenTatanan(kelembagaan ? (kelembagaan.id || (kelembagaan as any).tatanan_id) : 1);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Isi Bukti Dukung OPD Saya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={onGoToLogin}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  <span>Masuk untuk Melakukan Pengisian OPD</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}

              {isBapperida ? (
                <button
                  onClick={onGoToLeaderboard}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-200 transition-all cursor-pointer"
                >
                  Lihat Ranking Upload OPD
                </button>
              ) : (
                isAuthenticated && onGoToOpdProfile && (
                  <button
                    onClick={onGoToOpdProfile}
                    className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-200 transition-all cursor-pointer"
                  >
                    Profil Dinas Saya
                  </button>
                )
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: DROPDOWN + METRIC BOXES */}
          <div className="flex flex-col lg:items-end justify-between gap-3 lg:w-80 shrink-0">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-sm font-bold self-start lg:self-end shadow-2xs">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              {setSelectedTahun && availableYears.length > 0 ? (
                <select
                  value={selectedTahun}
                  onChange={(e) => setSelectedTahun(Number(e.target.value))}
                  className="bg-transparent text-slate-800 text-sm font-bold focus:outline-none cursor-pointer pr-1"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr} className="text-slate-900 bg-white">
                      Penilaian {yr === 2026 ? 2027 : yr}
                    </option>
                  ))}
                </select>
              ) : (
                <span>Penilaian {selectedTahun === 2026 ? 2027 : selectedTahun}</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 w-full">
              <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Skor Rata-Rata</span>
                <span className="text-2xl font-black text-slate-900 mt-1 block">{stats?.rataRataSkor || 0}</span>
                <span className="text-xs text-slate-500 font-medium block mt-1">Target: ≥ 90</span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Keterisian Bukti</span>
                <span className="text-2xl font-black text-emerald-600 mt-1 block">{stats?.persentaseKeterisian || 0}%</span>
                <span className="text-xs text-slate-500 font-medium block mt-1">{stats?.totalDiisi} / {stats?.totalIndikator} Indikator</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. TINGKAT KETERISIAN INDIKATOR PER TATANAN */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-600" />
              <span>Tingkat Keterisian per Tatanan Penilaian</span>
            </h2>
            <p className="text-[13px] text-slate-500 font-medium">
              {tatananList.length} Komponen Evaluasi ({tatananList.some(t => t.nomor_tatanan === 0) ? `Kelembagaan & ${tatananList.filter(t => t.nomor_tatanan > 0).length} Tatanan` : `${tatananList.length} Tatanan`})
            </p>
          </div>
          <span className="text-[13px] font-bold text-slate-500 self-start sm:self-auto">
            Klik kartu untuk mengisi atau melihat indikator
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {tatananList.map((tatanan) => {
            const pct = tatanan.persentase || 0;
            const isCompleted = pct === 100;
            const targetId = tatanan.id ?? (tatanan as any).tatanan_id;

            return (
              <div
                key={targetId || tatanan.nomor_tatanan}
                onClick={() => onOpenTatanan(targetId)}
                className="group relative bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-sm">
                      {TATANAN_ICONS[tatanan.nomor_tatanan] || <Layers className="w-5 h-5" />}
                    </div>
                    <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {tatanan.nomor_tatanan === 0 ? 'Kelembagaan' : `Tatanan ${tatanan.nomor_tatanan}`}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-800 leading-snug line-clamp-2 min-h-[40px] group-hover:text-emerald-700 transition-colors">
                    {tatanan.nama_tatanan}
                  </h3>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-[13px] font-semibold text-slate-600">
                    <span>Keterisian</span>
                    <span className="font-bold text-slate-900">{tatanan.total_diisi || 0} / {tatanan.total_indikator || 0}</span>
                  </div>

                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-slate-300'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-slate-500 font-medium">Skor: {tatanan.avg_skor || 0}</span>
                    <span className="font-bold text-emerald-600 flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                      Buka <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. LEADERBOARD KINERJA UPLOAD OPD */}
      <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span>Kinerja Upload Bukti Dukung Perangkat Daerah (OPD)</span>
            </h2>
            <p className="text-[13px] text-slate-500 font-medium">
              Pemantauan kepatuhan dan keaktifan {leaderboard.length > 0 ? `${leaderboard.length} dinas` : 'dinas'} pengampu indikator KKS {selectedTahun === 2026 ? 2027 : selectedTahun}
            </p>
          </div>

          {isBapperida && (
            <button
              onClick={onGoToLeaderboard}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[13px] font-bold transition-all flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <span>Tabel Lengkap</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11.5px] font-black uppercase text-slate-400">
                <th className="py-2.5 px-3">Peringkat</th>
                <th className="py-2.5 px-3">Perangkat Daerah (OPD)</th>
                <th className="py-2.5 px-3 text-center">Jml Indikator</th>
                <th className="py-2.5 px-3 text-center">Berkas Terunggah</th>
                <th className="py-2.5 px-3">Progres Upload Bukti</th>
                <th className="py-2.5 px-3 text-right">Rata-Rata Skor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {leaderboard.slice(0, 8).map((opd) => {
                const pct = opd.persentase_upload;
                const badgeColor =
                  pct >= 80
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : pct >= 50
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200';

                return (
                  <tr key={opd.instansi_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-3 font-bold text-slate-400">
                      #{opd.rank}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-800">{opd.singkatan_opd}</div>
                      <div className="text-[11px] text-slate-400 font-medium truncate max-w-xs">{opd.nama_opd}</div>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-700">
                      {opd.total_indikator}
                    </td>
                    <td className="py-3 px-3 text-center">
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
                    <td className="py-3 px-3 w-48">
                      <div className="flex items-center gap-2">
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className={`text-[11px] font-black px-1.5 py-0.5 rounded border shrink-0 ${badgeColor}`}>
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-black text-slate-900">
                      {opd.avg_skor}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
};
