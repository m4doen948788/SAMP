import React, { useEffect, useMemo, useState } from 'react';
import {
  X, Download, FileSpreadsheet, Layers, Building2, Filter
} from 'lucide-react';
import { kksApi } from '../services/kksApi';
import { KksLaporanKeterisianData } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  selectedTahun: number;
  scopedInstansiId?: number | null;
  scopedInstansiNama?: string | null;
}

export const KksLaporanKeterisianModal: React.FC<Props> = ({
  isOpen,
  onClose,
  selectedTahun,
  scopedInstansiId = null,
  scopedInstansiNama = null
}) => {
  const isSingleDinas = Boolean(scopedInstansiId);
  const [mode, setMode] = useState<'all' | 'tatanan' | 'opd'>(isSingleDinas ? 'tatanan' : 'all');
  const [selectedTatananId, setSelectedTatananId] = useState<number | null>(null);
  const [selectedOpdId, setSelectedOpdId] = useState<number | null>(scopedInstansiId || null);
  const [data, setData] = useState<KksLaporanKeterisianData | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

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
    setMode(isSingleDinas ? 'tatanan' : 'all');
    setSelectedOpdId(scopedInstansiId || null);
    setSelectedTatananId(null);
  }, [isOpen, isSingleDinas, scopedInstansiId]);

  useEffect(() => {
    if (!isOpen) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await kksApi.getLaporanKeterisian({
          tahun: selectedTahun,
          tatanan_id: selectedTatananId,
          instansi_id: isSingleDinas ? scopedInstansiId : selectedOpdId
        });
        if (res.success && res.data) {
          setData(res.data);
        }
      } catch (err) {
        console.error('Error loading laporan keterisian:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [isOpen, selectedTahun, selectedTatananId, selectedOpdId, isSingleDinas, scopedInstansiId]);

  // Master filter options (unfiltered)
  const [allOptions, setAllOptions] = useState<{
    tatanan: Array<{ id: number; label: string }>;
    opd: Array<{ id: number; label: string }>;
  }>({ tatanan: [], opd: [] });

  useEffect(() => {
    if (!isOpen) return;
    kksApi.getLaporanKeterisian({
      tahun: selectedTahun,
      instansi_id: isSingleDinas ? scopedInstansiId : null
    }).then((res) => {
      if (res.success && res.data) {
        setAllOptions({
          tatanan: res.data.per_tatanan.map(t => ({
            id: t.tatanan_id,
            label: t.nomor_tatanan === 0 ? 'Kelembagaan' : `Tatanan ${t.nomor_tatanan} - ${t.nama_tatanan.replace(/^Tatanan \d+:\s*/i, '')}`
          })),
          opd: res.data.per_opd.map(o => ({
            id: o.instansi_id,
            label: o.singkatan_opd ? `${o.singkatan_opd} - ${o.nama_opd}` : o.nama_opd
          }))
        });
      }
    }).catch(() => {});
  }, [isOpen, selectedTahun, isSingleDinas, scopedInstansiId]);

  const handleDownloadExcel = async () => {
    setDownloading(true);
    try {
      await kksApi.downloadLaporanKeterisian({
        tahun: selectedTahun,
        mode,
        tatanan_id: selectedTatananId,
        instansi_id: isSingleDinas ? scopedInstansiId : selectedOpdId
      });
    } catch (err) {
      console.error('Download error:', err);
    } finally {
      setDownloading(false);
    }
  };

  const docYear1 = selectedTahun - 1;
  const docYear2 = selectedTahun;
  const periodeTitle = `Penilaian ${selectedTahun === 2026 ? 2027 : selectedTahun}`;

  const activeRowsCount = useMemo(() => {
    if (!data) return 0;
    if (mode === 'tatanan') return data.per_tatanan.length;
    if (mode === 'opd') return data.per_opd.length;
    return data.tatanan_x_opd.length;
  }, [data, mode]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200"
      >
        {/* HEADER */}
        <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-start justify-between gap-4 shrink-0 bg-white">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-black uppercase">
                Laporan Keterisian KKS
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                {periodeTitle}
              </span>
              {isSingleDinas && scopedInstansiNama && (
                <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80 text-xs font-bold">
                  Khusus: {scopedInstansiNama}
                </span>
              )}
            </div>
            <h3 className="text-xl font-black text-slate-900">
              {isSingleDinas
                ? `Laporan Keterisian Berkas ${scopedInstansiNama || 'Dinas'}`
                : 'Laporan Keterisian Berkas Per Tatanan & Per Dinas (OPD)'}
            </h3>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloading || loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Mengunduh...' : 'Download Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* FILTER & MODE BAR */}
        <div className="px-6 py-3.5 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Mode Tabs */}
          {!isSingleDinas ? (
            <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-sm font-bold">
              <button
                type="button"
                onClick={() => setMode('all')}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                  mode === 'all' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Semua (Tatanan & Dinas)</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('tatanan')}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                  mode === 'tatanan' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Per Tatanan</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('opd')}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                  mode === 'opd' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>Per Dinas</span>
              </button>
            </div>
          ) : (
            <div className="text-sm font-bold text-slate-600 flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              <span>Rekapitulasi Per Tatanan ({activeRowsCount} baris)</span>
            </div>
          )}

          {/* Dropdown Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={selectedTatananId || ''}
              onChange={(e) => setSelectedTatananId(e.target.value ? Number(e.target.value) : null)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 max-w-[260px] cursor-pointer"
            >
              <option value="">Semua Tatanan</option>
              {allOptions.tatanan.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>

            {!isSingleDinas && (
              <select
                value={selectedOpdId || ''}
                onChange={(e) => setSelectedOpdId(e.target.value ? Number(e.target.value) : null)}
                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 max-w-[260px] cursor-pointer"
              >
                <option value="">Semua Dinas (OPD)</option>
                {allOptions.opd.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* TABLE BODY */}
        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="py-16 text-center text-base font-bold text-slate-400">
              Memuat laporan keterisian...
            </div>
          ) : !data || activeRowsCount === 0 ? (
            <div className="py-16 text-center text-base font-semibold text-slate-400">
              Tidak ada data laporan untuk filter yang dipilih.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-black uppercase text-slate-400">
                  <th className="py-3 px-3 w-12">No</th>
                  {(mode === 'all' || mode === 'tatanan') && (
                    <th className="py-3 px-3">Tatanan</th>
                  )}
                  {(mode === 'all' || mode === 'opd') && !isSingleDinas && (
                    <th className="py-3 px-3">Perangkat Daerah (OPD)</th>
                  )}
                  <th className="py-3 px-3 text-center">Jml Indikator</th>
                  <th className="py-3 px-3 text-center">Indikator Terisi</th>
                  <th className="py-3 px-3 text-center">Berkas ({docYear1} / {docYear2})</th>
                  <th className="py-3 px-3 w-52">Persentase Keterisian</th>
                  <th className="py-3 px-3 text-right">Rata-Rata Skor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[15px]">
                {(mode === 'tatanan' ? data.per_tatanan : mode === 'opd' ? data.per_opd : data.tatanan_x_opd).map((row: any, idx: number) => {
                  const pct = row.persentase_upload || 0;
                  const badgeColor =
                    pct >= 80
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : pct >= 50
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200';

                  return (
                    <tr key={`${row.tatanan_id || ''}-${row.instansi_id || ''}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-3 font-bold text-slate-400">{idx + 1}</td>

                      {(mode === 'all' || mode === 'tatanan') && (
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-slate-900">
                            {row.nomor_tatanan === 0 ? 'Kelembagaan' : `Tatanan ${row.nomor_tatanan}`}
                          </div>
                          <div className="text-xs text-slate-500 line-clamp-1">{row.nama_tatanan}</div>
                        </td>
                      )}

                      {(mode === 'all' || mode === 'opd') && !isSingleDinas && (
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-slate-900">{row.singkatan_opd}</div>
                          <div className="text-xs text-slate-500 line-clamp-1">{row.nama_opd}</div>
                        </td>
                      )}

                      <td className="py-3.5 px-3 text-center font-bold text-slate-700">
                        {row.total_indikator}
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold text-slate-700">
                        {row.total_diisi}
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <div className={`font-black ${row.total_bukti > 0 ? 'text-emerald-700' : 'text-slate-300'}`}>
                          {row.total_bukti}
                        </div>
                        <div className="inline-flex items-center divide-x divide-slate-200 mt-1 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] font-bold overflow-hidden">
                          <span className={`px-2 py-0.5 ${row.total_bukti_2025 > 0 ? 'bg-emerald-50 text-emerald-700' : 'text-slate-400'}`}>
                            {docYear1}: {row.total_bukti_2025}
                          </span>
                          <span className={`px-2 py-0.5 ${row.total_bukti_2026 > 0 ? 'bg-teal-50 text-teal-700' : 'text-slate-400'}`}>
                            {docYear2}: {row.total_bukti_2026}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className={`text-xs font-black px-2 py-0.5 rounded border shrink-0 ${badgeColor}`}>
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-black text-slate-900">
                        {row.avg_skor}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
