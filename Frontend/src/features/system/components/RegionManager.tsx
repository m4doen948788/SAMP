import React, { useEffect, useState } from 'react';
import { MapPin, Plus, Edit2, Trash2, CheckCircle2, X, Power, Building2 } from 'lucide-react';
import { api } from '@/src/services/api';

interface RegionItem {
  id: number;
  provinsi_id: number | null;
  provinsi_nama: string;
  kota_kabupaten_id: number | null;
  kota_kabupaten_nama: string | null;
  tingkat: 'provinsi' | 'kabupaten_kota';
  keterangan: string | null;
  is_active: number;
}

export const RegionManager: React.FC<{ onStatus?: (type: 'success' | 'error', message: string) => void }> = ({ onStatus }) => {
  const [regions, setRegions] = useState<RegionItem[]>([]);
  const [provinsiList, setProvinsiList] = useState<{ id: number; nama: string }[]>([]);
  const [kotaList, setKotaList] = useState<{ id: number; nama: string }[]>([]);
  const [loading, setLoading] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [tingkat, setTingkat] = useState<'provinsi' | 'kabupaten_kota'>('kabupaten_kota');
  const [provinsiId, setProvinsiId] = useState<string>('');
  const [provinsiNama, setProvinsiNama] = useState<string>('');
  const [kotaId, setKotaId] = useState<string>('');
  const [kotaNama, setKotaNama] = useState<string>('');
  const [keterangan, setKeterangan] = useState<string>('');
  const [isActive, setIsActive] = useState<boolean>(false);

  const fetchRegions = async () => {
    setLoading(true);
    try {
      const res = await api.wilayah.getRegions();
      if (res?.success) setRegions(res.data || []);
    } catch (e: any) {
      onStatus?.('error', e?.message || 'Gagal memuat daftar region');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRegions();
    api.wilayah.getProvinsi().then((res) => {
      if (res?.success) setProvinsiList(res.data || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!provinsiId) {
      setKotaList([]);
      return;
    }
    api.wilayah.getKotaByProvinsi(provinsiId).then((res) => {
      if (res?.success) setKotaList(res.data || []);
    }).catch(() => {});
  }, [provinsiId]);

  const resetForm = () => {
    setShowForm(false);
    setEditId(null);
    setTingkat('kabupaten_kota');
    setProvinsiId('');
    setProvinsiNama('');
    setKotaId('');
    setKotaNama('');
    setKeterangan('');
    setIsActive(false);
  };

  const handleEdit = (item: RegionItem) => {
    setEditId(item.id);
    setTingkat(item.tingkat || 'kabupaten_kota');
    setProvinsiId(item.provinsi_id ? String(item.provinsi_id) : '');
    setProvinsiNama(item.provinsi_nama || '');
    setKotaId(item.kota_kabupaten_id ? String(item.kota_kabupaten_id) : '');
    setKotaNama(item.kota_kabupaten_nama || '');
    setKeterangan(item.keterangan || '');
    setIsActive(item.is_active === 1);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provinsiNama.trim()) {
      onStatus?.('error', 'Provinsi wajib dipilih atau diisi.');
      return;
    }
    if (tingkat === 'kabupaten_kota' && !kotaNama.trim()) {
      onStatus?.('error', 'Kabupaten/Kota wajib dipilih atau diisi.');
      return;
    }
    try {
      const payload = {
        provinsi_id: provinsiId ? Number(provinsiId) : null,
        provinsi_nama: provinsiNama.trim(),
        kota_kabupaten_id: tingkat === 'kabupaten_kota' && kotaId ? Number(kotaId) : null,
        kota_kabupaten_nama: tingkat === 'kabupaten_kota' ? kotaNama.trim() : null,
        tingkat,
        keterangan: keterangan.trim() || null,
        is_active: isActive,
      };
      const res = editId
        ? await api.wilayah.updateRegion(editId, payload)
        : await api.wilayah.createRegion(payload);
      if (res?.success) {
        onStatus?.('success', res.message || 'Region berhasil disimpan.');
        resetForm();
        fetchRegions();
      } else {
        onStatus?.('error', res?.message || 'Gagal menyimpan region.');
      }
    } catch (err: any) {
      onStatus?.('error', err?.message || 'Gagal menyimpan region.');
    }
  };

  const handleActivate = async (id: number) => {
    try {
      const res = await api.wilayah.activateRegion(id);
      if (res?.success) {
        onStatus?.('success', res.message || 'Region aktif berhasil diganti.');
        fetchRegions();
      } else {
        onStatus?.('error', res?.message || 'Gagal mengaktifkan region.');
      }
    } catch (err: any) {
      onStatus?.('error', err?.message || 'Gagal mengaktifkan region.');
    }
  };

  const handleDelete = async (item: RegionItem) => {
    if (item.is_active === 1) {
      onStatus?.('error', 'Region yang sedang aktif tidak bisa dihapus. Aktifkan region lain dulu.');
      return;
    }
    const label = item.kota_kabupaten_nama || item.provinsi_nama;
    if (!window.confirm(`Hapus region "${label}"?`)) return;
    try {
      const res = await api.wilayah.deleteRegion(item.id);
      if (res?.success) {
        onStatus?.('success', res.message || 'Region berhasil dihapus.');
        fetchRegions();
      } else {
        onStatus?.('error', res?.message || 'Gagal menghapus region.');
      }
    } catch (err: any) {
      onStatus?.('error', err?.message || 'Gagal menghapus region.');
    }
  };

  const activeRegion = regions.find((r) => r.is_active === 1);

  return (
    <div className="space-y-6">
      {/* Banner Region Aktif */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-600 text-white shrink-0">
            <MapPin size={20} />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
              Region Aktif Dashboard Saat Ini
            </p>
            <h3 className="text-base font-black text-slate-800 mt-0.5">
              {activeRegion
                ? (activeRegion.tingkat === 'provinsi'
                    ? `Provinsi ${activeRegion.provinsi_nama}`
                    : `${activeRegion.kota_kabupaten_nama}, Provinsi ${activeRegion.provinsi_nama}`)
                : 'Kabupaten Bogor, Provinsi Jawa Barat'}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Seluruh data internal dashboard (data makro & dinas/OPD) merujuk pada wilayah ini, dan Nayaxa memprioritaskan pencarian dashboard untuk wilayah ini.
            </p>
          </div>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ppm-primary text-white text-xs font-black uppercase tracking-wider hover:opacity-90 transition-all shrink-0 shadow-sm"
          >
            <Plus size={16} /> Tambah Region
          </button>
        )}
      </div>

      {showForm ? (
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border-2 border-slate-100 p-6 space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-slate-100">
            <h3 className="font-black text-ppm-slate uppercase tracking-tight flex items-center gap-2 text-sm">
              <Building2 size={18} className="text-ppm-primary" />
              {editId ? 'Edit Region' : 'Tambah Region Baru'}
            </h3>
            <button type="button" onClick={resetForm} className="p-1.5 hover:bg-slate-100 rounded-full text-slate-400">
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">Tingkat Wilayah</label>
              <select
                value={tingkat}
                onChange={(e) => setTingkat(e.target.value as 'provinsi' | 'kabupaten_kota')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700"
              >
                <option value="kabupaten_kota">Kabupaten / Kota</option>
                <option value="provinsi">Provinsi</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">Provinsi</label>
              <select
                value={provinsiId}
                onChange={(e) => {
                  const val = e.target.value;
                  setProvinsiId(val);
                  const found = provinsiList.find((p) => String(p.id) === val);
                  setProvinsiNama(found ? found.nama : '');
                  setKotaId('');
                  setKotaNama('');
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700"
              >
                <option value="">-- Pilih Provinsi --</option>
                {provinsiList.map((p) => (
                  <option key={p.id} value={p.id}>{p.nama}</option>
                ))}
              </select>
            </div>

            {tingkat === 'kabupaten_kota' && (
              <div>
                <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">Kabupaten / Kota</label>
                <select
                  value={kotaId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setKotaId(val);
                    const found = kotaList.find((k) => String(k.id) === val);
                    setKotaNama(found ? found.nama : '');
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700"
                >
                  <option value="">-- Pilih Kabupaten / Kota --</option>
                  {kotaList.map((k) => (
                    <option key={k.id} value={k.id}>{k.nama}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">Keterangan</label>
              <input
                type="text"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Contoh: Pemkab Bogor / Pemkot Bandar Lampung"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-ppm-primary"
            />
            Langsung jadikan sebagai Region Aktif
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={resetForm} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50">
              Batal
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-ppm-primary text-white text-xs font-black uppercase tracking-wider hover:opacity-90">
              Simpan Region
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Tingkat</th>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3">Provinsi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-400">Memuat daftar region...</td></tr>
              ) : regions.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-400">Belum ada region terdaftar.</td></tr>
              ) : regions.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 text-xs font-bold uppercase text-slate-500">
                    {item.tingkat === 'provinsi' ? 'Provinsi' : 'Kab/Kota'}
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-800">
                    {item.kota_kabupaten_nama || `Provinsi ${item.provinsi_nama}`}
                    {item.keterangan && <div className="text-[11px] font-normal text-slate-500">{item.keterangan}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{item.provinsi_nama}</td>
                  <td className="px-4 py-3">
                    {item.is_active === 1 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-700">
                        <CheckCircle2 size={12} /> Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-500">
                        Non-Aktif
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {item.is_active !== 1 && (
                        <button
                          type="button"
                          onClick={() => handleActivate(item.id)}
                          title="Aktifkan region ini"
                          className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
                        >
                          <Power size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        title="Edit region"
                        className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        disabled={item.is_active === 1}
                        title={item.is_active === 1 ? 'Region aktif tidak bisa dihapus' : 'Hapus region'}
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors disabled:opacity-30"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
