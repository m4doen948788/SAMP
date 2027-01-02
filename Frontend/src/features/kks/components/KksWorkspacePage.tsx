import React, { useState, useEffect } from 'react';
import { 
  Layers, Search, Upload, FileText, CheckCircle2, 
  AlertCircle, Link as LinkIcon, Trash2, ExternalLink,
  Check, Building2, MessageSquare, AlertTriangle, ShieldCheck, 
  Info, X, ChevronRight, FileCheck, HelpCircle, Edit, Database, Users, Pencil,
  Plus, FolderOpen
} from 'lucide-react';
import { kksApi } from '../services/kksApi';
import { KksTatanan, KksIndikator, KksBuktiDukung, KksPustakaItem } from '../types';
import { useAuth } from '../../../contexts/AuthContext';
import { rawApiUrl, api } from '../../../services/api';
import { CrosscuttingSelect } from './CrosscuttingSelect';
import { KksLibraryPickerModal } from './KksLibraryPickerModal';
import { DocumentViewerModal } from '../../../components/modals/DocumentViewerModal';

interface Props {
  selectedTahun: number;
  initialTatananId?: number | null;
  focusIndikatorId?: number | null;
  onFocusIndikatorHandled?: () => void;
  onTatananChange?: (tatananId: number | null) => void;
}

export const KksWorkspacePage: React.FC<Props> = ({
  selectedTahun,
  initialTatananId,
  focusIndikatorId,
  onFocusIndikatorHandled,
  onTatananChange
}) => {
  const { user, isAuthenticated } = useAuth();
  const [tatananList, setTatananList] = useState<KksTatanan[]>([]);

  // Baca tatanan terakhir dari props, URL params, atau localStorage agar tidak ter-reset saat refresh
  const getInitialTatananId = (): number | null => {
    if (initialTatananId !== undefined && initialTatananId !== null) return initialTatananId;
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const urlTat = p.get('tatanan');
      if (urlTat === 'all') return null;
      if (urlTat && !isNaN(Number(urlTat))) return Number(urlTat);
      const saved = localStorage.getItem('kks_active_tatanan_id');
      if (saved === 'all') return null;
      if (saved && !isNaN(Number(saved))) return Number(saved);
    }
    return null;
  };

  const [activeTatananId, setActiveTatananId] = useState<number | null>(getInitialTatananId);
  const [indicators, setIndicators] = useState<KksIndikator[]>([]);
  const [instansiList, setInstansiList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatusState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('kks_filter_status');
      if (saved && ['all', 'belum', 'diisi'].includes(saved)) {
        return saved;
      }
    }
    return 'all';
  });

  const setFilterStatus = (status: string) => {
    setFilterStatusState(status);
    localStorage.setItem('kks_filter_status', status);
  };
  const [onlyMyOpd, setOnlyMyOpd] = useState(false);

  // Penilaian KKS 2 tahunan: Dokumen yang dievaluasi (2025 & 2026 untuk periode 2027)
  const docYears = selectedTahun >= 2027 ? [selectedTahun - 2, selectedTahun - 1] : [2025, 2026];

  // Modal Info Indikator Bulat (i) State
  const [infoIndikator, setInfoIndikator] = useState<KksIndikator | null>(null);

  // Modal Edit Rincian Indikator (Definisi Operasional, Sumber Data, Bukti Dukung & Skala)
  const [isEditingIndikator, setIsEditingIndikator] = useState(false);
  const [editNomor, setEditNomor] = useState('');
  const [editNama, setEditNama] = useState('');
  const [editDO, setEditDO] = useState('');
  const [editSumberData, setEditSumberData] = useState('');
  const [editBukti, setEditBukti] = useState('');
  const [editOpdId, setEditOpdId] = useState<number | null>(null);
  const [editCrosscuttingIds, setEditCrosscuttingIds] = useState<number[]>([]);
  const [editKriteriaList, setEditKriteriaList] = useState<{ skor: number; kriteria: string }[]>([]);
  const [isSavingIndEdit, setIsSavingIndEdit] = useState(false);

  // Upload modal state
  const [activeIndForUpload, setActiveIndForUpload] = useState<KksIndikator | null>(null);
  const [uploadTahunList, setUploadTahunList] = useState<number[]>([docYears[0]]);
  const [uploadTipe, setUploadTipe] = useState<'file' | 'link'>('file');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadLinkUrl, setUploadLinkUrl] = useState('');
  const [uploadNamaBerkas, setUploadNamaBerkas] = useState('');
  const [uploadFileExt, setUploadFileExt] = useState('');
  const [uploadKeterangan, setUploadKeterangan] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Perpustakaan Picker modal state
  const [libraryPicker, setLibraryPicker] = useState<{ indicator: KksIndikator; tahunDokumen: number } | null>(null);

  // Document Viewer preview modal state
  const [viewingDoc, setViewingDoc] = useState<{ url: string; name: string } | null>(null);

  // Modal Catatan State (Menggantikan Status & Verifikasi)
  const [activeIndForCatatan, setActiveIndForCatatan] = useState<KksIndikator | null>(null);
  const [catatanText, setCatatanText] = useState<string>('');
  const [isSavingCatatan, setIsSavingCatatan] = useState(false);

  // Verifikasi modal state (opsional untuk Bapperida)
  const [activeIndForVerif, setActiveIndForVerif] = useState<KksIndikator | null>(null);
  const [verifSkor, setVerifSkor] = useState<number>(100);
  const [verifStatus, setVerifStatus] = useState<string>('disetujui');
  const [verifCatatan, setVerifCatatan] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState(false);

  // Alert message
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const isBapperida = user?.tipe_user_id === 1 || user?.instansi_id === 2;

  // Cek hak akses ke dinas pengampu atau crosscutting dinas terkait:
  // "hak akses catatan adalah semua user di dinasnya"
  const checkUserCanAccessDinas = (ind: KksIndikator) => {
    if (!isAuthenticated || !user) return false;
    // Superadmin dan Bapperida (Tim Pembina KKS) selalu memiliki akses
    if (isBapperida) return true;
    // Semua user di dinas pengampu indikator ini
    if (user.instansi_id && ind.instansi_pengampu_id && Number(user.instansi_id) === Number(ind.instansi_pengampu_id)) {
      return true;
    }
    // Semua user di dinas terkait / crosscutting
    if (user.instansi_id && ind.crosscutting_instansi_ids) {
      const crossIds = ind.crosscutting_instansi_ids.split(',').map(s => Number(s.trim())).filter(n => !isNaN(n));
      if (crossIds.includes(Number(user.instansi_id))) {
        return true;
      }
    }
    return false;
  };

  const getPengampuShortName = (ind: KksIndikator) => {
    if (ind.instansi_pengampu_id) {
      const found = instansiList.find(i => Number(i.id) === Number(ind.instansi_pengampu_id));
      if (found?.singkatan) return found.singkatan;
    }
    return ind.instansi_pengampu_nama || 'Pengampu OPD';
  };

  // Helper untuk mendapatkan daftar nama OPD crosscutting
  const getCrosscuttingNames = (idsStr?: string | null) => {
    if (!idsStr) return [];
    const ids = idsStr.split(',').map(s => Number(s.trim())).filter(n => !isNaN(n) && n > 0);
    return ids.map(id => {
      const found = instansiList.find(i => i.id === id);
      return found ? (found.singkatan || found.instansi) : null;
    }).filter(Boolean) as string[];
  };

  // 1. Fetch Instansi List from Master
  useEffect(() => {
    const fetchInstansi = async () => {
      try {
        const res = await api.instansiDaerah.getAll();
        if (res.success && res.data) {
          setInstansiList(res.data);
        }
      } catch (err) {
        console.error('Error load master instansi:', err);
      }
    };
    fetchInstansi();
  }, []);

  // 2. Load Tatanan List & Sinkronisasi Tatanan Aktif
  useEffect(() => {
    const fetchTatanan = async () => {
      try {
        const res = await kksApi.getTatananList(selectedTahun, user?.instansi_id);
        if (res.success && res.data && res.data.length > 0) {
          setTatananList(res.data);
          
          // Jika activeTatananId null (Semua Tatanan), biarkan tetap null
          if (activeTatananId === null) {
            return;
          }

          let targetId: number | null = activeTatananId;
          if (initialTatananId !== undefined && initialTatananId !== null) {
            const match = res.data.find((t: KksTatanan) => t.id === initialTatananId || t.nomor_tatanan === initialTatananId);
            targetId = match ? match.id : null;
          } else if (activeTatananId !== null) {
            const match = res.data.find((t: KksTatanan) => t.id === activeTatananId || t.nomor_tatanan === activeTatananId);
            targetId = match ? match.id : null;
          }
          setActiveTatananId(targetId);
        }
      } catch (err) {
        console.error('Error load tatanan:', err);
      }
    };
    fetchTatanan();
  }, [selectedTahun, initialTatananId, user?.instansi_id]);

  const [highlightedIndId, setHighlightedIndId] = useState<number | null>(null);
  const [isHighlightFading, setIsHighlightFading] = useState(false);

  // Sinkronisasi activeTatananId saat initialTatananId berubah dari navigasi luar
  useEffect(() => {
    if (initialTatananId !== undefined && initialTatananId !== null && tatananList.length > 0) {
      const match = tatananList.find(t => t.id === initialTatananId || t.nomor_tatanan === initialTatananId);
      if (match) {
        setActiveTatananId(match.id);
      } else {
        setActiveTatananId(initialTatananId);
      }
    }
  }, [initialTatananId, tatananList]);

  // Scroll ke indikator target & beri highlight yang menghilang perlahan
  useEffect(() => {
    if (!focusIndikatorId || loading || indicators.length === 0) return;
    const existsInIndicators = indicators.some((i) => i.id === focusIndikatorId);
    if (!existsInIndicators) return;

    if (filterStatus !== 'all') setFilterStatusState('all');
    if (searchTerm) setSearchTerm('');

    const scrollTimer = setTimeout(() => {
      const el = document.getElementById(`kks-indikator-row-${focusIndikatorId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setHighlightedIndId(focusIndikatorId);
      setIsHighlightFading(false);
    }, 120);

    const fadeTimer = setTimeout(() => {
      setIsHighlightFading(true);
    }, 1800);

    const clearTimer = setTimeout(() => {
      setHighlightedIndId(null);
      setIsHighlightFading(false);
      onFocusIndikatorHandled?.();
    }, 3100);

    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(fadeTimer);
      clearTimeout(clearTimer);
    };
  }, [focusIndikatorId, loading, indicators]);

  const handleSelectTatanan = (id: number | null) => {
    setActiveTatananId(id);
    if (id === null) {
      localStorage.setItem('kks_active_tatanan_id', 'all');
    } else {
      localStorage.setItem('kks_active_tatanan_id', String(id));
    }
    if (onTatananChange) {
      onTatananChange(id);
    }
  };

  // 3. Load Indicators
  const fetchIndicators = async () => {
    setLoading(true);
    try {
      const opdParam = onlyMyOpd && user?.instansi_id ? user.instansi_id : undefined;
      const res = await kksApi.getIndikatorList({
        tahun: selectedTahun,
        tatanan_id: activeTatananId || undefined,
        opd_id: opdParam,
        search: searchTerm || undefined
      });
      if (res.success && res.data) {
        setIndicators(res.data);
      } else {
        setIndicators([]);
        showToast('error', (res as any).message || 'Gagal memuat indikator penilaian');
      }
    } catch (err) {
      console.error('Error load indicators:', err);
      showToast('error', 'Gagal memuat indikator penilaian');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIndicators();
  }, [selectedTahun, activeTatananId, onlyMyOpd, searchTerm, user?.instansi_id]);

  // Lock body scroll when any modal is open to prevent background scrolling (scroll chaining)
  useEffect(() => {
    const isAnyModalOpen = Boolean(infoIndikator || isEditingIndikator || activeIndForUpload || activeIndForVerif || activeIndForCatatan || libraryPicker || viewingDoc);
    if (isAnyModalOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [infoIndikator, isEditingIndikator, activeIndForUpload, activeIndForVerif, activeIndForCatatan, libraryPicker, viewingDoc]);

  // 4a. Handle Skor Provinsi Change
  const handleSaveSkorProvinsi = async (ind: KksIndikator, skor: number | null) => {
    if (!isAuthenticated) {
      showToast('error', 'Silakan login terlebih dahulu untuk mengisi penilaian');
      return;
    }
    if (!isBapperida) {
      showToast('error', 'Hanya user Bapperida yang dapat mengubah Skor Provinsi');
      return;
    }

    try {
      const res = await kksApi.savePenilaian({
        tahun: selectedTahun,
        indikator_id: ind.id,
        skor_provinsi: skor,
        instansi_id: ind.instansi_pengampu_id || user?.instansi_id || 2,
      });

      if (res.success) {
        showToast('success', `Skor Provinsi ${skor !== null ? skor : '-'} tersimpan (${ind.nomor_indikator})`);
        setIndicators(prev => prev.map(item => item.id === ind.id ? {
          ...item,
          skor_provinsi: skor,
          penilaian_id: res.data?.penilaian_id || item.penilaian_id
        } : item));
      } else {
        showToast('error', res.message || 'Gagal menyimpan skor provinsi');
      }
    } catch (err) {
      showToast('error', 'Terjadi kesalahan saat menyimpan skor provinsi');
    }
  };

  // 4b. Handle Skor Nasional Change
  const handleSaveSkorNasional = async (ind: KksIndikator, skor: number | null) => {
    if (!isAuthenticated) {
      showToast('error', 'Silakan login terlebih dahulu untuk mengisi penilaian');
      return;
    }
    if (!isBapperida) {
      showToast('error', 'Hanya user Bapperida yang dapat mengubah Skor Nasional');
      return;
    }

    try {
      const res = await kksApi.savePenilaian({
        tahun: selectedTahun,
        indikator_id: ind.id,
        skor_nasional: skor,
        instansi_id: ind.instansi_pengampu_id || user?.instansi_id || 2,
      });

      if (res.success) {
        showToast('success', `Skor Nasional ${skor !== null ? skor : '-'} tersimpan (${ind.nomor_indikator})`);
        setIndicators(prev => prev.map(item => item.id === ind.id ? {
          ...item,
          skor_nasional: skor,
          penilaian_id: res.data?.penilaian_id || item.penilaian_id
        } : item));
      } else {
        showToast('error', res.message || 'Gagal menyimpan skor nasional');
      }
    } catch (err) {
      showToast('error', 'Terjadi kesalahan saat menyimpan skor nasional');
    }
  };

  // 4c. Handle Buka Modal Catatan Indikator
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  const canManageNote = (note: { is_bapperida: number; instansi_id?: number | null }) => {
    if (!isAuthenticated || !user) return false;
    if (isBapperida) return Number(note.is_bapperida) === 1;
    return Number(note.is_bapperida) === 0 && Number(note.instansi_id) === Number(user.instansi_id);
  };

  const handleOpenCatatanModal = (ind: KksIndikator) => {
    setActiveIndForCatatan(ind);
    setCatatanText('');
    setEditingNoteId(null);
    setEditingNoteText('');
  };

  // 4d. Handle Tambah Catatan Indikator
  const handleSaveCatatan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeIndForCatatan) return;

    if (!isAuthenticated) {
      showToast('error', 'Silakan login terlebih dahulu untuk mengisi catatan');
      return;
    }
    if (!checkUserCanAccessDinas(activeIndForCatatan)) {
      showToast('error', `Hak akses catatan hanya untuk dinas ${activeIndForCatatan.instansi_pengampu_nama || 'pengampu'} atau Tim Pembina`);
      return;
    }
    if (!catatanText.trim()) {
      showToast('error', 'Isi catatan tidak boleh kosong');
      return;
    }

    setIsSavingCatatan(true);
    try {
      const res = await kksApi.addCatatan({
        tahun: selectedTahun,
        indikator_id: activeIndForCatatan.id,
        catatan: catatanText.trim(),
      });

      if (res.success && res.data) {
        showToast('success', `Catatan indikator ${activeIndForCatatan.nomor_indikator} berhasil ditambahkan`);
        const newNote = res.data;
        const updateList = (list?: any[]) => [...(list || []), newNote];
        setIndicators(prev => prev.map(item => item.id === activeIndForCatatan.id ? {
          ...item,
          catatan_list: updateList(item.catatan_list)
        } : item));
        setActiveIndForCatatan(prev => prev ? { ...prev, catatan_list: updateList(prev.catatan_list) } : null);
        setCatatanText('');
      } else {
        showToast('error', res.message || 'Gagal menyimpan catatan');
      }
    } catch (err) {
      showToast('error', 'Terjadi kesalahan saat menyimpan catatan');
    } finally {
      setIsSavingCatatan(false);
    }
  };

  const handleUpdateNoteItem = async (noteId: number) => {
    if (!activeIndForCatatan || !editingNoteText.trim()) return;
    try {
      const res = await kksApi.updateCatatan(noteId, editingNoteText.trim());
      if (res.success) {
        showToast('success', 'Catatan berhasil diperbarui');
        const mapUpdated = (list?: any[]) => (list || []).map(n => n.id === noteId ? { ...n, catatan: editingNoteText.trim() } : n);
        setIndicators(prev => prev.map(item => item.id === activeIndForCatatan.id ? { ...item, catatan_list: mapUpdated(item.catatan_list) } : item));
        setActiveIndForCatatan(prev => prev ? { ...prev, catatan_list: mapUpdated(prev.catatan_list) } : null);
        setEditingNoteId(null);
        setEditingNoteText('');
      } else {
        showToast('error', res.message || 'Gagal memperbarui catatan');
      }
    } catch {
      showToast('error', 'Gagal memperbarui catatan');
    }
  };

  const handleDeleteNoteItem = async (noteId: number) => {
    if (!activeIndForCatatan) return;
    if (!window.confirm('Hapus catatan ini?')) return;
    try {
      const res = await kksApi.deleteCatatan(noteId);
      if (res.success) {
        showToast('success', 'Catatan dihapus');
        const filterList = (list?: any[]) => (list || []).filter(n => n.id !== noteId);
        setIndicators(prev => prev.map(item => item.id === activeIndForCatatan.id ? { ...item, catatan_list: filterList(item.catatan_list) } : item));
        setActiveIndForCatatan(prev => prev ? { ...prev, catatan_list: filterList(prev.catatan_list) } : null);
      } else {
        showToast('error', res.message || 'Gagal menghapus catatan');
      }
    } catch {
      showToast('error', 'Gagal menghapus catatan');
    }
  };

  // 5. Handle Start Edit Indikator (dari tombol pensil)
  const handleStartEdit = (ind: KksIndikator) => {
    setInfoIndikator(ind);
    setEditNomor(ind.nomor_indikator);
    setEditNama(ind.nama_indikator);
    setEditDO(ind.definisi_operasional || '');
    setEditSumberData(ind.sumber_data || '');
    setEditBukti(ind.bukti_dukung_dibutuhkan || '');
    setEditOpdId(ind.instansi_pengampu_id || null);

    const crossIds = ind.crosscutting_instansi_ids
      ? ind.crosscutting_instansi_ids.split(',').map(s => Number(s.trim())).filter(n => !isNaN(n) && n > 0)
      : [];
    setEditCrosscuttingIds(crossIds);

    const standardScores = [100, 75, 50, 25, 0];
    const kriteriaMap: { [key: number]: string } = {};
    if (ind.kriteria_skala) {
      ind.kriteria_skala.forEach(k => {
        kriteriaMap[k.skor] = k.kriteria;
      });
    }

    const list = standardScores.map(s => ({
      skor: s,
      kriteria: kriteriaMap[s] || ''
    }));

    setEditKriteriaList(list);
    setIsEditingIndikator(true);
  };

  // 6. Handle Save Indikator Edit (DO, Sumber Data, Bukti, Skala, Crosscutting)
  const handleSaveIndikatorEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!infoIndikator) return;

    setIsSavingIndEdit(true);
    try {
      const selectedOpd = instansiList.find(i => i.id === editOpdId);
      const crosscuttingStr = editCrosscuttingIds.length > 0 ? editCrosscuttingIds.join(',') : null;

      const res = await kksApi.updateIndikator(infoIndikator.id, {
        nomor_indikator: editNomor,
        nama_indikator: editNama,
        definisi_operasional: editDO,
        sumber_data: editSumberData,
        bukti_dukung_dibutuhkan: editBukti,
        instansi_pengampu_id: editOpdId,
        instansi_pengampu_nama: selectedOpd ? (selectedOpd.singkatan || selectedOpd.instansi) : infoIndikator.instansi_pengampu_nama,
        crosscutting_instansi_ids: crosscuttingStr,
        kriteria_skala: editKriteriaList.filter(k => k.kriteria && k.kriteria.trim().length > 0)
      });

      if (res.success) {
        showToast('success', 'Rincian indikator, pengampu, dan skala penilaian berhasil diperbarui!');
        setIsEditingIndikator(false);
        setInfoIndikator(null);
        fetchIndicators();
      } else {
        showToast('error', res.message || 'Gagal menyimpan perubahan indikator');
      }
    } catch (err) {
      showToast('error', 'Terjadi kesalahan saat menyimpan perubahan');
    } finally {
      setIsSavingIndEdit(false);
    }
  };

  // 7. Handle Submit Upload Bukti Dukung
  const handleUploadBukti = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeIndForUpload) return;

    let penilaianId = activeIndForUpload.penilaian_id;

    if (!penilaianId) {
      try {
        const initRes = await kksApi.savePenilaian({
          tahun: selectedTahun,
          indikator_id: activeIndForUpload.id,
          skor_provinsi: activeIndForUpload.skor_provinsi !== null && activeIndForUpload.skor_provinsi !== undefined ? activeIndForUpload.skor_provinsi : null,
          skor_nasional: activeIndForUpload.skor_nasional !== null && activeIndForUpload.skor_nasional !== undefined ? activeIndForUpload.skor_nasional : null,
          instansi_id: activeIndForUpload.instansi_pengampu_id || user?.instansi_id || 2,
        });
        if (initRes.success && initRes.data) {
          penilaianId = initRes.data.penilaian_id;
        } else {
          showToast('error', 'Gagal inisialisasi penilaian mandiri');
          return;
        }
      } catch (err) {
        showToast('error', 'Gagal inisialisasi penilaian mandiri');
        return;
      }
    }

    if (uploadTipe === 'file' && uploadFile) {
      if (!uploadFile.name.toLowerCase().endsWith('.pdf')) {
        showToast('error', 'Khusus penilaian KKS, berkas bukti dukung fisik wajib berupa format PDF!');
        return;
      }
    }

    setIsUploading(true);
    try {
      const targetYears = uploadTahunList.length > 0 ? uploadTahunList : [docYears[0]];
      const formData = new FormData();
      formData.append('penilaian_id', String(penilaianId));
      formData.append('tipe_sumber', uploadTipe === 'file' ? 'file_upload' : 'link_url');
      formData.append('tahun_dokumen', String(targetYears[0]));
      formData.append('tahun_dokumen_list', JSON.stringify(targetYears));
      const cleanBaseName = uploadNamaBerkas.trim();
      const finalNamaBerkas =
        uploadTipe === 'file' && uploadFileExt && !cleanBaseName.toLowerCase().endsWith(uploadFileExt.toLowerCase())
          ? `${cleanBaseName}${uploadFileExt}`
          : cleanBaseName;
      formData.append('nama_berkas', finalNamaBerkas);
      formData.append('keterangan', uploadKeterangan);

      if (uploadTipe === 'file' && uploadFile) {
        formData.append('file', uploadFile);
      } else if (uploadTipe === 'link') {
        formData.append('url_external', uploadLinkUrl);
      }

      const res = await kksApi.uploadBuktiDukung(formData);
      if (res.success) {
        showToast('success', `Bukti dukung tahun ${targetYears.join(' & ')} berhasil diunggah!`);
        setActiveIndForUpload(null);
        setUploadFile(null);
        setUploadFileExt('');
        setUploadLinkUrl('');
        setUploadNamaBerkas('');
        setUploadKeterangan('');
        fetchIndicators();
      } else {
        showToast('error', res.message || 'Gagal mengunggah bukti');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Terjadi kesalahan saat mengunggah');
    } finally {
      setIsUploading(false);
    }
  };

  // 7b. Handle Select & Link Dokumen dari Perpustakaan SAMP
  const handleSelectPustakaDoc = async (pustakaDoc: KksPustakaItem) => {
    if (!libraryPicker) return;
    try {
      const { indicator, tahunDokumen } = libraryPicker;

      // Pastikan ada penilaian_id
      let penilaianId = indicator.penilaian_id;
      if (!penilaianId) {
        const initRes = await kksApi.savePenilaian({
          tahun: selectedTahun,
          indikator_id: indicator.id,
          skor_provinsi: indicator.skor_provinsi !== null && indicator.skor_provinsi !== undefined ? indicator.skor_provinsi : null,
          skor_nasional: indicator.skor_nasional !== null && indicator.skor_nasional !== undefined ? indicator.skor_nasional : null,
          instansi_id: indicator.instansi_pengampu_id || user?.instansi_id || 2,
        });
        if (initRes.success && initRes.data) {
          penilaianId = initRes.data.penilaian_id;
        } else {
          showToast('error', 'Gagal inisialisasi penilaian mandiri');
          return;
        }
      }

      const res = await kksApi.linkLibraryDoc({
        penilaian_id: penilaianId,
        dokumen_id: pustakaDoc.id,
        tahun_dokumen: tahunDokumen,
        keterangan: `Ditautkan dari Perpustakaan SAMP (${pustakaDoc.nama_file})`,
      });

      if (res.success) {
        showToast('success', res.message || 'Berkas perpustakaan berhasil ditautkan sebagai bukti dukung KKS!');
        fetchIndicators();
      } else {
        showToast('error', res.message || 'Gagal menautkan berkas');
      }
    } catch (err: any) {
      console.error('Error linking pustaka doc:', err);
      showToast('error', err.message || 'Terjadi kesalahan saat menautkan berkas perpustakaan');
    }
  };

  // 8. Handle Delete Bukti Dukung
  const handleDeleteBukti = async (buktiId: number) => {
    if (!window.confirm('Yakin ingin menghapus berkas bukti dukung ini?')) return;
    try {
      const res = await kksApi.deleteBuktiDukung(buktiId);
      if (res.success) {
        showToast('success', 'Bukti dukung dihapus');
        fetchIndicators();
      } else {
        showToast('error', res.message || 'Gagal menghapus bukti');
      }
    } catch (err) {
      showToast('error', 'Gagal menghapus bukti');
    }
  };

  // 9. Handle Save Verifikasi
  const handleSaveVerif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeIndForVerif || !activeIndForVerif.penilaian_id) return;

    setIsVerifying(true);
    try {
      const res = await kksApi.saveVerifikasi({
        penilaian_id: activeIndForVerif.penilaian_id,
        skor_verifikasi: verifSkor,
        status_verifikasi: verifStatus,
        catatan_rekomendasi: verifCatatan
      });
      if (res.success) {
        showToast('success', 'Hasil verifikasi berhasil disahkan');
        setActiveIndForVerif(null);
        fetchIndicators();
      } else {
        showToast('error', res.message || 'Gagal menyimpan verifikasi');
      }
    } catch (err) {
      showToast('error', 'Terjadi kesalahan saat memverifikasi');
    } finally {
      setIsVerifying(false);
    }
  };

  // Filter local by status
  const filteredIndicators = indicators.filter(ind => {
    const hasAnyScore = (ind.skor_provinsi !== null && ind.skor_provinsi !== undefined) ||
                        (ind.skor_nasional !== null && ind.skor_nasional !== undefined);
    if (filterStatus === 'belum') return !hasAnyScore;
    if (filterStatus === 'diisi') return hasAnyScore;
    return true;
  });

  // Helper filter bukti dukung per tahun
  const getBuktiByYear = (ind: KksIndikator, year: number) => {
    return (ind.bukti_dukung_list || []).filter(b => {
      if (b.tahun_dokumen) return Number(b.tahun_dokumen) === year;
      return year === docYears[0];
    });
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      
      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 p-4 rounded-2xl shadow-xl flex items-center gap-3 text-xs font-bold text-white transition-all animate-in slide-in-from-bottom-5 ${
          toast.type === 'success' ? 'bg-emerald-600 shadow-emerald-600/30' : 'bg-rose-600 shadow-rose-600/30'
        }`}>
          {toast.type === 'success' ? <Check className="w-5 h-5 shrink-0" /> : <AlertCircle className="w-5 h-5 shrink-0" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* 1. HORIZONTAL PILLS FOR TATANAN */}
      <div className="bg-slate-100/80 rounded-2xl p-1.5 border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            onClick={() => handleSelectTatanan(null)}
            className={`px-3 py-2 rounded-xl text-xs font-bold shrink-0 lg:shrink lg:flex-1 flex items-center justify-center whitespace-nowrap transition-all duration-200 active:scale-[0.98] cursor-pointer ${
              activeTatananId === null
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/20 font-extrabold'
                : 'bg-white/80 text-slate-600 border border-slate-200/60 hover:bg-white hover:text-emerald-700 hover:border-emerald-200 hover:shadow-2xs'
            }`}
          >
            Semua Tatanan
          </button>

          {tatananList.map((t) => {
            const hasMyTask = isAuthenticated && Boolean(user?.instansi_id) && Number(t.total_tugas_opd || 0) > 0;
            const isActive = activeTatananId === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleSelectTatanan(t.id)}
                title={hasMyTask ? `Ada ${t.total_tugas_opd} indikator tugas pengisian dinas Anda di tatanan ini` : undefined}
                className={`group px-2.5 py-2 rounded-xl text-xs font-bold shrink-0 lg:shrink lg:flex-1 transition-all duration-200 active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/20 font-extrabold'
                    : 'bg-white/80 text-slate-600 border border-slate-200/60 hover:bg-white hover:text-emerald-700 hover:border-emerald-200 hover:shadow-2xs'
                }`}
              >
                {hasMyTask && (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isActive
                        ? 'bg-amber-300 ring-2 ring-amber-300/30'
                        : 'bg-amber-500 ring-2 ring-amber-500/20'
                    }`}
                  />
                )}
                <span>{t.nomor_tatanan === 0 ? 'Kelembagaan' : `Tatanan ${t.nomor_tatanan}`}</span>
                {t.total_indikator !== undefined && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums leading-none transition-colors ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-500 group-hover:bg-emerald-50 group-hover:text-emerald-700'
                  }`}>
                    {t.total_indikator}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. FILTER & SEARCH CONTROLS */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari indikator, nomor, atau kata kunci..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[13px] font-medium focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[13px] font-bold text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="all">Semua Status</option>
            <option value="belum">Belum Diisi</option>
            <option value="diisi">Sudah Diisi</option>
          </select>
        </div>

        {isAuthenticated && user?.instansi_id && (
          <label className="flex items-center gap-2 text-[13px] font-bold text-slate-700 cursor-pointer self-start md:self-auto bg-emerald-50/80 px-3 py-2 rounded-xl border border-emerald-100">
            <input
              type="checkbox"
              checked={onlyMyOpd}
              onChange={(e) => setOnlyMyOpd(e.target.checked)}
              className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
            />
            <span>Hanya Indikator Pengampu Saya ({user.instansi_singkatan || 'OPD'})</span>
          </label>
        )}
      </div>

      {/* 3. TABEL INSTRUMEN PENGISIAN RAMPING */}
      {loading ? (
        <div className="py-20 text-center text-[13px] font-bold text-slate-400 bg-white rounded-3xl border border-slate-200">
          Memuat butir indikator...
        </div>
      ) : filteredIndicators.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-3xl border border-slate-200 p-8 space-y-2">
          <Layers className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-[15px] font-bold text-slate-700">Tidak ada indikator ditemukan</h3>
          <p className="text-[13px] text-slate-400">Coba ubah kata kunci pencarian atau filter tatanan di atas.</p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left border-collapse min-w-[1100px]">
              <colgroup>
                <col className="w-14" />
                <col className="w-[300px]" />
                <col className="w-28" />
                <col className="w-28" />
                <col className="w-56" />
                <col className="w-56" />
                <col className="w-64" />
              </colgroup>
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11.5px] font-black text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-2 w-14 text-center">No</th>
                  <th className="py-3.5 px-4 w-[300px]">Indikator Penilaian & Pengampu</th>
                  <th className="py-3.5 px-2 w-28 text-center bg-blue-50/40 border-l border-r border-slate-200/70">
                    <span className="text-blue-900 block truncate" title="Skor Provinsi">Skor Provinsi</span>
                  </th>
                  <th className="py-3.5 px-2 w-28 text-center bg-indigo-50/40 border-r border-slate-200/70">
                    <span className="text-indigo-900 block truncate" title="Skor Nasional">Skor Nasional</span>
                  </th>
                  <th className="py-3.5 px-3 w-56 bg-emerald-50/30 border-r border-slate-200/70">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-emerald-900 truncate" title={`Dokumen ${docYears[0]}`}>Dokumen {docYears[0]}</span>
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-100/70 px-1 py-0.5 rounded shrink-0">PDF/Link</span>
                    </div>
                  </th>
                  <th className="py-3.5 px-3 w-56 bg-teal-50/30 border-r border-slate-200/70">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-teal-900 truncate" title={`Dokumen ${docYears[1]}`}>Dokumen {docYears[1]}</span>
                      <span className="text-[10px] font-bold text-teal-600 bg-teal-100/70 px-1 py-0.5 rounded shrink-0">PDF/Link</span>
                    </div>
                  </th>
                  <th className="py-3.5 px-4 w-64 text-center">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {filteredIndicators.map((ind) => {
                  const canAccess = checkUserCanAccessDinas(ind);
                  const hasSkorProv = ind.skor_provinsi !== null && ind.skor_provinsi !== undefined;
                  const hasSkorNas = ind.skor_nasional !== null && ind.skor_nasional !== undefined;
                  const buktiYear1 = getBuktiByYear(ind, docYears[0]);
                  const buktiYear2 = getBuktiByYear(ind, docYears[1]);

                  const isHighlighted = highlightedIndId === ind.id;

                  return (
                    <tr 
                      key={ind.id} 
                      id={`kks-indikator-row-${ind.id}`}
                      className={`transition-all duration-1000 ${
                        isHighlighted
                          ? (isHighlightFading ? 'bg-amber-50/0' : 'bg-amber-100/90 ring-2 ring-inset ring-amber-400/80')
                          : `hover:bg-slate-50/60 ${hasSkorProv || hasSkorNas ? 'bg-blue-50/5' : ''}`
                      }`}
                    >
                      {/* 1. NOMOR INDIKATOR */}
                      <td className="py-4 px-2 text-center align-top">
                        <span 
                          className="inline-flex items-center justify-center min-w-[2.25rem] px-2 py-1 rounded-xl bg-slate-100 text-slate-800 font-black text-[13px] border border-slate-200/70 shadow-2xs"
                          title={`Indikator ${ind.nomor_indikator}`}
                        >
                          {ind.nomor_indikator}
                        </span>
                      </td>

                      {/* 2. NAMA INDIKATOR + TOMBOL BULAT (i) + PENGAMPU */}
                      <td className="py-4 px-4 align-top space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h4 
                            className="text-[13.5px] md:text-[14px] font-medium text-slate-900 leading-snug tracking-tight break-words line-clamp-3 hover:line-clamp-none transition-all flex-1 cursor-default"
                            title={ind.nama_indikator}
                          >
                            {ind.nama_indikator}
                          </h4>

                          <div className="flex items-center gap-1 shrink-0 mt-0.5">
                            {/* TOMBOL (i) BULAT MODAL INFO */}
                            <button
                              type="button"
                              onClick={() => {
                                setInfoIndikator(ind);
                                setIsEditingIndikator(false);
                              }}
                              title="Klik untuk melihat Definisi Operasional, Sumber Data, Bukti Dukung & Panduan Skor"
                              className="w-5 h-5 rounded-full bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white border border-blue-200 hover:border-blue-600 flex items-center justify-center shrink-0 transition-all shadow-2xs hover:scale-105 cursor-pointer"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>

                            {/* TOMBOL PENSIL EDIT INDIKATOR */}
                            {isBapperida && (
                              <button
                                type="button"
                                onClick={() => handleStartEdit(ind)}
                                title="Edit Rincian Indikator (Definisi Operasional, Pengampu, Sumber Data, Bukti Dukung, & Skala)"
                                className="w-5 h-5 rounded-full bg-amber-50 hover:bg-amber-600 text-amber-600 hover:text-white border border-amber-200 hover:border-amber-600 flex items-center justify-center shrink-0 transition-all shadow-2xs hover:scale-105 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* BADGES METADATA */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span 
                            className="inline-flex items-center gap-1 font-bold text-[11px] px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/70 shadow-2xs truncate max-w-[160px]"
                            title={`Dinas Pengampu: ${ind.instansi_pengampu_nama || 'Pengampu OPD'}`}
                          >
                            <Building2 className="w-3 h-3 text-blue-600 shrink-0" />
                            <span className="truncate">{getPengampuShortName(ind)}</span>
                          </span>

                          {getCrosscuttingNames(ind.crosscutting_instansi_ids).length > 0 && (
                            <span 
                              className="inline-flex items-center gap-1 font-semibold text-[10.5px] px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/70 shadow-2xs truncate max-w-[200px]"
                              title={`Dinas Terkait (Crosscutting): ${getCrosscuttingNames(ind.crosscutting_instansi_ids).join(', ')}`}
                            >
                              <Users className="w-3 h-3 text-indigo-600 shrink-0" />
                              <span className="truncate">Lintas: {getCrosscuttingNames(ind.crosscutting_instansi_ids).slice(0, 2).join(', ')}{getCrosscuttingNames(ind.crosscutting_instansi_ids).length > 2 ? ` +${getCrosscuttingNames(ind.crosscutting_instansi_ids).length - 2}` : ''}</span>
                            </span>
                          )}

                          {activeTatananId === null && (
                            <span className="inline-block font-semibold text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200/60 truncate max-w-[150px]" title={ind.nama_tatanan}>
                              {ind.nama_tatanan}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 3. SKOR PROVINSI */}
                      <td className="py-4 px-2 align-top text-center bg-blue-50/10 border-l border-r border-slate-200/70">
                        <select
                          value={hasSkorProv ? String(ind.skor_provinsi) : ''}
                          disabled={!isBapperida}
                          onChange={(e) => {
                            const val = e.target.value;
                            handleSaveSkorProvinsi(ind, val !== '' ? Number(val) : null);
                          }}
                          title={isBapperida ? `Skor Provinsi: ${ind.skor_provinsi ?? 'Belum dipilih'}` : 'Hanya user Bapperida yang dapat mengubah Skor Provinsi'}
                          className={`w-full py-1.5 px-1 rounded-xl text-[13px] font-black border transition-all text-center shadow-2xs ${
                            !isBapperida ? 'opacity-70 cursor-not-allowed ' : 'cursor-pointer '
                          }${
                            hasSkorProv
                              ? 'bg-blue-50 text-blue-800 border-blue-300 hover:bg-blue-100'
                              : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <option value="">-</option>
                          <option value="100">100</option>
                          <option value="75">75</option>
                          <option value="50">50</option>
                          <option value="25">25</option>
                          <option value="0">0</option>
                        </select>
                      </td>

                      {/* 4. SKOR NASIONAL */}
                      <td className="py-4 px-2 align-top text-center bg-indigo-50/10 border-r border-slate-200/70">
                        <select
                          value={hasSkorNas ? String(ind.skor_nasional) : ''}
                          disabled={!isBapperida}
                          onChange={(e) => {
                            const val = e.target.value;
                            handleSaveSkorNasional(ind, val !== '' ? Number(val) : null);
                          }}
                          title={isBapperida ? `Skor Nasional: ${ind.skor_nasional ?? 'Belum dipilih'}` : 'Hanya user Bapperida yang dapat mengubah Skor Nasional'}
                          className={`w-full py-1.5 px-1 rounded-xl text-[13px] font-black border transition-all text-center shadow-2xs ${
                            !isBapperida ? 'opacity-70 cursor-not-allowed ' : 'cursor-pointer '
                          }${
                            hasSkorNas
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100'
                              : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <option value="">-</option>
                          <option value="100">100</option>
                          <option value="75">75</option>
                          <option value="50">50</option>
                          <option value="25">25</option>
                          <option value="0">0</option>
                        </select>
                      </td>

                      {/* 5. DOKUMEN TAHUN 1 (MISAL 2025) */}
                      <td className="py-4 px-3 align-top bg-emerald-50/15 border-r border-slate-200/70 space-y-2">
                        <div className={buktiYear1.length > 0 ? 'flex items-center justify-between gap-2' : 'flex items-center justify-center gap-2 pt-1'}>
                          {buktiYear1.length > 0 && (
                            <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                              {buktiYear1.length} Berkas
                            </span>
                          )}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveIndForUpload(ind);
                                setUploadTahunList([docYears[0]]);
                                setUploadFile(null);
                                setUploadFileExt('');
                                setUploadNamaBerkas('');
                              }}
                              title={`Unggah Dokumen / Tautan Baru (${docYears[0]})`}
                              aria-label={`Unggah Dokumen Baru (${docYears[0]})`}
                              className={`bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 transition-all shadow-2xs cursor-pointer flex items-center justify-center ${
                                buktiYear1.length > 0 ? 'p-1.5 rounded-lg' : 'p-2 rounded-xl hover:scale-105 active:scale-95'
                              }`}
                            >
                              <Plus className={buktiYear1.length > 0 ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setLibraryPicker({ indicator: ind, tahunDokumen: docYears[0] });
                              }}
                              title={`Pilih dari Perpustakaan SAMP / Ruang Tematik KKS (${docYears[0]})`}
                              aria-label={`Pilih dari Perpustakaan SAMP (${docYears[0]})`}
                              className={`bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200 hover:border-amber-600 transition-all shadow-2xs cursor-pointer flex items-center justify-center ${
                                buktiYear1.length > 0 ? 'p-1.5 rounded-lg' : 'p-2 rounded-xl hover:scale-105 active:scale-95'
                              }`}
                            >
                              <FolderOpen className={buktiYear1.length > 0 ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                            </button>
                          </div>
                        </div>

                        {buktiYear1.length > 0 && (
                          <div className="space-y-1.5">
                            {buktiYear1.map((bukti) => (
                              <div 
                                key={bukti.id} 
                                className="bg-white px-2.5 py-1.5 rounded-xl border border-slate-200/90 flex items-center justify-between gap-1 text-[11px] shadow-2xs hover:border-emerald-300 transition-colors"
                              >
                                <div 
                                  className="flex items-center gap-1.5 truncate flex-1 cursor-pointer"
                                  onClick={() => {
                                    if (bukti.file_path) {
                                      setViewingDoc({ url: bukti.file_path, name: bukti.nama_berkas });
                                    } else if (bukti.url_external) {
                                      window.open(bukti.url_external, '_blank');
                                    }
                                  }}
                                  title={`Klik untuk melihat: ${bukti.nama_berkas}`}
                                >
                                  {bukti.tipe_sumber === 'link_url' ? (
                                    <LinkIcon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                  )}
                                  <span className="font-semibold text-slate-800 hover:text-emerald-700 transition-colors truncate block max-w-[130px]" title={bukti.nama_berkas}>
                                    {bukti.nama_berkas}
                                  </span>
                                </div>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (bukti.file_path) {
                                        setViewingDoc({ url: bukti.file_path, name: bukti.nama_berkas });
                                      } else if (bukti.url_external) {
                                        window.open(bukti.url_external, '_blank');
                                      }
                                    }}
                                    className="p-1 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                    title="Lihat Berkas"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteBukti(bukti.id)}
                                    className="p-1 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                    title="Hapus Berkas"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* 6. DOKUMEN TAHUN 2 (MISAL 2026) */}
                      <td className="py-4 px-3 align-top bg-teal-50/15 border-r border-slate-200/70 space-y-2">
                        <div className={buktiYear2.length > 0 ? 'flex items-center justify-between gap-2' : 'flex items-center justify-center gap-2 pt-1'}>
                          {buktiYear2.length > 0 && (
                            <span className="text-[11px] font-bold text-teal-800 bg-teal-100/80 px-2 py-0.5 rounded-md">
                              {buktiYear2.length} Berkas
                            </span>
                          )}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveIndForUpload(ind);
                                setUploadTahunList([docYears[1]]);
                                setUploadFile(null);
                                setUploadFileExt('');
                                setUploadNamaBerkas('');
                              }}
                              title={`Unggah Dokumen / Tautan Baru (${docYears[1]})`}
                              aria-label={`Unggah Dokumen Baru (${docYears[1]})`}
                              className={`bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white border border-teal-200 hover:border-teal-600 transition-all shadow-2xs cursor-pointer flex items-center justify-center ${
                                buktiYear2.length > 0 ? 'p-1.5 rounded-lg' : 'p-2 rounded-xl hover:scale-105 active:scale-95'
                              }`}
                            >
                              <Plus className={buktiYear2.length > 0 ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setLibraryPicker({ indicator: ind, tahunDokumen: docYears[1] });
                              }}
                              title={`Pilih dari Perpustakaan SAMP / Ruang Tematik KKS (${docYears[1]})`}
                              aria-label={`Pilih dari Perpustakaan SAMP (${docYears[1]})`}
                              className={`bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200 hover:border-amber-600 transition-all shadow-2xs cursor-pointer flex items-center justify-center ${
                                buktiYear2.length > 0 ? 'p-1.5 rounded-lg' : 'p-2 rounded-xl hover:scale-105 active:scale-95'
                              }`}
                            >
                              <FolderOpen className={buktiYear2.length > 0 ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                            </button>
                          </div>
                        </div>

                        {buktiYear2.length > 0 && (
                          <div className="space-y-1.5">
                            {buktiYear2.map((bukti) => (
                              <div 
                                key={bukti.id} 
                                className="bg-white px-2.5 py-1.5 rounded-xl border border-slate-200/90 flex items-center justify-between gap-1 text-[11px] shadow-2xs hover:border-teal-300 transition-colors"
                              >
                                <div 
                                  className="flex items-center gap-1.5 truncate flex-1 cursor-pointer"
                                  onClick={() => {
                                    if (bukti.file_path) {
                                      setViewingDoc({ url: bukti.file_path, name: bukti.nama_berkas });
                                    } else if (bukti.url_external) {
                                      window.open(bukti.url_external, '_blank');
                                    }
                                  }}
                                  title={`Klik untuk melihat: ${bukti.nama_berkas}`}
                                >
                                  {bukti.tipe_sumber === 'link_url' ? (
                                    <LinkIcon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                  )}
                                  <span className="font-semibold text-slate-800 hover:text-teal-700 transition-colors truncate block max-w-[130px]" title={bukti.nama_berkas}>
                                    {bukti.nama_berkas}
                                  </span>
                                </div>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (bukti.file_path) {
                                        setViewingDoc({ url: bukti.file_path, name: bukti.nama_berkas });
                                      } else if (bukti.url_external) {
                                        window.open(bukti.url_external, '_blank');
                                      }
                                    }}
                                    className="p-1 rounded-lg text-slate-400 hover:text-teal-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                    title="Lihat Berkas"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteBukti(bukti.id)}
                                    className="p-1 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                    title="Hapus Berkas"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* 7. CATATAN DINAS & BAPPERIDA */}
                      <td className="py-4 px-3 align-top space-y-2">
                        {(ind.catatan_list && ind.catatan_list.length > 0) ? (
                          <div className="space-y-1.5">
                            {ind.catatan_list.slice(0, 2).map((note) => {
                              const isNoteBapperida = Number(note.is_bapperida) === 1;
                              return (
                                <div
                                  key={note.id}
                                  onClick={() => handleOpenCatatanModal(ind)}
                                  className={`p-2.5 rounded-xl border transition-all cursor-pointer text-left shadow-2xs ${
                                    isNoteBapperida
                                      ? 'bg-amber-50/70 border-amber-200/90 hover:border-amber-400'
                                      : 'bg-slate-50 border-slate-200/90 hover:border-blue-300'
                                  }`}
                                  title={`${note.penulis_nama} (${note.penulis_instansi || ''}): ${note.catatan}`}
                                >
                                  <div className="flex items-center justify-between gap-1 mb-1">
                                    <span className={`text-[11px] font-black px-1.5 py-0.5 rounded ${
                                      isNoteBapperida ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                                    }`}>
                                      {isNoteBapperida ? 'Bapperida' : (note.penulis_instansi || 'Dinas')}
                                    </span>
                                    <span className="text-[11px] font-semibold text-slate-500 truncate max-w-[110px]">
                                      {note.penulis_nama}
                                    </span>
                                  </div>
                                  <p className="text-[13px] text-slate-800 leading-snug break-words line-clamp-2 font-medium">
                                    {note.catatan}
                                  </p>
                                </div>
                              );
                            })}
                            {ind.catatan_list.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleOpenCatatanModal(ind)}
                                className="text-xs font-bold text-blue-700 hover:underline cursor-pointer block"
                              >
                                +{ind.catatan_list.length - 2} catatan lainnya
                              </button>
                            )}
                            {canAccess && (
                              <button
                                type="button"
                                onClick={() => handleOpenCatatanModal(ind)}
                                className="w-full py-1.5 px-2.5 rounded-lg border border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/50 text-slate-600 hover:text-blue-700 transition-all text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Tambah Catatan</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          canAccess ? (
                            <button
                              type="button"
                              onClick={() => handleOpenCatatanModal(ind)}
                              className="w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/50 text-slate-600 hover:text-blue-700 transition-all text-[13px] font-bold flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                              title="Klik untuk menambahkan catatan"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Tambah Catatan</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic block py-2 text-center" title="Belum ada catatan">
                              -
                            </span>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL INFO BULAT (i) INDIKATOR */}
      {infoIndikator && !isEditingIndikator && (
        <div 
          onClick={() => setInfoIndikator(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
          >
            {/* Header Modal */}
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 gap-4 shrink-0 bg-white">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-black text-sm">
                    Indikator {infoIndikator.nomor_indikator}
                  </span>
                  <span className="text-[13px] font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                    {infoIndikator.nama_tatanan}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 text-xl leading-snug">
                  {infoIndikator.nama_indikator}
                </h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <p className="text-sm text-blue-700 font-bold flex items-center gap-1.5">
                    <Building2 className="w-4 h-4" />
                    <span>Pengampu: {infoIndikator.instansi_pengampu_nama || 'OPD Terkait'}</span>
                  </p>

                  {getCrosscuttingNames(infoIndikator.crosscutting_instansi_ids).length > 0 && (
                    <p className="text-sm text-indigo-700 font-bold flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-indigo-600" />
                      <span>Crosscutting: {getCrosscuttingNames(infoIndikator.crosscutting_instansi_ids).join(', ')}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button 
                  type="button"
                  onClick={() => setInfoIndikator(null)}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Content Details: 2 Panel */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* PANEL KIRI: DEFINISI OPERASIONAL, SUMBER DATA, BUKTI DUKUNG */}
                <div className="lg:col-span-7 space-y-4 text-[15px]">
                  {/* 1. Definisi Operasional */}
                  {infoIndikator.definisi_operasional && (
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1.5">
                      <span className="font-black text-slate-800 flex items-center gap-1.5">
                        <Info className="w-4 h-4 text-blue-600" />
                        <span>Definisi Operasional:</span>
                      </span>
                      <p className="text-slate-700 leading-relaxed font-medium">
                        {infoIndikator.definisi_operasional}
                      </p>
                    </div>
                  )}

                  {/* 2. Sumber Data */}
                  {infoIndikator.sumber_data && (
                    <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 space-y-1.5">
                      <span className="font-black text-blue-900 flex items-center gap-1.5">
                        <Database className="w-4 h-4 text-blue-700" />
                        <span>Sumber Data:</span>
                      </span>
                      <p className="text-blue-800 leading-relaxed font-medium">
                        {infoIndikator.sumber_data}
                      </p>
                    </div>
                  )}

                  {/* 3. Bukti Dukung yang Dibutuhkan */}
                  {infoIndikator.bukti_dukung_dibutuhkan && (
                    <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 space-y-1.5">
                      <span className="font-black text-amber-900 flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-amber-700" />
                        <span>Bukti Dukung yang Dibutuhkan (Wajib PDF / Link):</span>
                      </span>
                      <p className="text-amber-800 leading-relaxed font-medium">
                        {infoIndikator.bukti_dukung_dibutuhkan}
                      </p>
                    </div>
                  )}
                </div>

                {/* PANEL KANAN: PANDUAN SKALA KRITERIA PENILAIAN */}
                <div className="lg:col-span-5 bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-3">
                  <span className="font-black text-slate-800 text-[15px] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Panduan Skala Kriteria Penilaian:</span>
                  </span>
                  
                  <div className="grid grid-cols-1 gap-2.5">
                    {infoIndikator.kriteria_skala.map((k) => {
                      const isProv = infoIndikator.skor_provinsi === k.skor;
                      const isNas = infoIndikator.skor_nasional === k.skor;
                      return (
                        <div
                          key={k.id}
                          className={`p-3 rounded-2xl border transition-all flex items-start gap-3 ${
                            isProv || isNas
                              ? 'bg-white border-blue-300 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          <span className={`px-3 py-1 rounded-xl text-sm font-black shrink-0 w-14 text-center ${
                            isProv || isNas ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-800'
                          }`}>
                            {k.skor}
                          </span>
                          <div className="flex-1">
                            <p className="text-sm sm:text-[15px] leading-relaxed font-medium pt-0.5">
                              {k.kriteria}
                            </p>
                            {(isProv || isNas) && (
                              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                {isProv && (
                                  <span className="inline-block text-xs font-bold text-blue-700 bg-blue-100 px-2.5 py-0.5 rounded">
                                    ✓ Skor Provinsi: {k.skor}
                                  </span>
                                )}
                                {isNas && (
                                  <span className="inline-block text-xs font-bold text-indigo-700 bg-indigo-100 px-2.5 py-0.5 rounded">
                                    ✓ Skor Nasional: {k.skor}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end px-6 py-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
              <button
                type="button"
                onClick={() => setInfoIndikator(null)}
                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white font-black text-sm hover:bg-slate-800 transition-colors"
              >
                Tutup Informasi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT RINCIAN INDIKATOR (DEFINISI OPERASIONAL, SUMBER DATA, BUKTI DUKUNG & SKALA) */}
      {infoIndikator && isEditingIndikator && (
        <div 
          onClick={() => {
            setIsEditingIndikator(false);
            setInfoIndikator(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 text-[15px]"
          >
            {/* Header Modal Edit */}
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 gap-4 shrink-0 bg-white">
              <div>
                <span className="px-2.5 py-1 rounded-md bg-amber-100 text-amber-800 font-black text-xs uppercase tracking-wide">
                  Mode Pengaturan Master
                </span>
                <h3 className="font-black text-slate-900 text-xl mt-1.5">
                  Edit Indikator Penilaian KKS
                </h3>
                <p className="text-[15px] text-slate-500 mt-0.5">
                  Ubah definisi operasional, sumber data, bukti dukung, dan skala penilaian.
                </p>
              </div>

              <button 
                type="button"
                onClick={() => {
                  setIsEditingIndikator(false);
                  setInfoIndikator(null);
                }}
                className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveIndikatorEdit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto overscroll-contain p-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* PANEL KIRI: INFORMASI UTAMA & DOKUMEN INDIKATOR */}
                  <div className="lg:col-span-6 space-y-4 font-medium">
                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                      <div className="w-full sm:w-44 shrink-0">
                        <label className="block text-[15px] font-bold text-slate-800 mb-1.5 whitespace-nowrap">Nomor Indikator *</label>
                        <input
                          type="text"
                          required
                          value={editNomor}
                          onChange={(e) => setEditNomor(e.target.value)}
                          className="w-full h-[46px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500 transition-colors"
                        />
                      </div>
                      <div className="w-full flex-1 min-w-0">
                        <label className="block text-[15px] font-bold text-slate-800 mb-1.5 whitespace-nowrap">Dinas Pengampu (OPD)</label>
                        <select
                          value={editOpdId || ''}
                          onChange={(e) => setEditOpdId(Number(e.target.value) || null)}
                          className="w-full h-[46px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500 transition-colors"
                        >
                          <option value="">-- Pilih Dinas Pengampu --</option>
                          {instansiList.map((inst) => (
                            <option key={inst.id} value={inst.id}>
                              {inst.singkatan ? `${inst.singkatan} - ${inst.instansi}` : inst.instansi}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* DROPDOWN CROSSCUTTING DINAS */}
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                        <label className="text-[15px] font-bold text-slate-800">
                          Crosscutting Dinas (Lintas Sektor)
                        </label>
                        <span className="text-[13px] text-slate-400 font-normal">Bisa pilih beberapa dinas pendukung</span>
                      </div>
                      <CrosscuttingSelect
                        instansiList={instansiList}
                        selectedIds={editCrosscuttingIds}
                        onChange={setEditCrosscuttingIds}
                        pengampuId={editOpdId}
                        placeholder="Pilih satu atau beberapa dinas crosscutting..."
                      />
                    </div>

                    <div>
                      <label className="block text-[15px] font-bold text-slate-800 mb-1.5">Nama Indikator *</label>
                      <textarea
                        rows={2}
                        required
                        value={editNama}
                        onChange={(e) => setEditNama(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] text-slate-800 leading-relaxed focus:bg-white focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-[15px] font-bold text-slate-800 mb-1.5">Definisi Operasional</label>
                      <textarea
                        rows={4}
                        value={editDO}
                        onChange={(e) => setEditDO(e.target.value)}
                        placeholder="Ketik definisi operasional..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] text-slate-800 leading-relaxed focus:bg-white focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-[15px] font-bold text-slate-800 mb-1.5">Sumber Data</label>
                      <textarea
                        rows={2}
                        value={editSumberData}
                        onChange={(e) => setEditSumberData(e.target.value)}
                        placeholder="Contoh: Aplikasi MPDN Kemenkes / Laporan Resmi Dinas Kesehatan..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] text-slate-800 leading-relaxed focus:bg-white focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-[15px] font-bold text-slate-800 mb-1.5">Bukti Dukung yang Dibutuhkan</label>
                      <textarea
                        rows={3}
                        value={editBukti}
                        onChange={(e) => setEditBukti(e.target.value)}
                        placeholder="Contoh: SK Tim, Laporan Monev dengan timestamp, tangkapan layar sistem..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[15px] text-slate-800 leading-relaxed focus:bg-white focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                  </div>

                  {/* PANEL KANAN: EDITOR SKALA KATEGORI / PENILAIAN */}
                  <div className="lg:col-span-6 bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-3.5">
                    <div>
                      <label className="block text-base font-black text-slate-800">
                        Panduan Skala Penilaian & Kriteria Capaian
                      </label>
                      <p className="text-[13px] text-slate-500 mt-0.5">
                        Sesuaikan deskripsi kriteria untuk setiap level skor.
                      </p>
                    </div>

                    <div className="space-y-3">
                      {editKriteriaList.map((item, idx) => (
                        <div key={item.skor} className="flex items-start gap-3 bg-white p-3 rounded-xl border border-slate-200/90 shadow-2xs">
                          <span className="px-3 py-2 rounded-lg bg-emerald-600 text-white font-black text-[15px] shrink-0 w-14 text-center">
                            {item.skor}
                          </span>
                          <textarea
                            rows={3}
                            value={item.kriteria}
                            onChange={(e) => {
                              const updated = [...editKriteriaList];
                              updated[idx].kriteria = e.target.value;
                              setEditKriteriaList(updated);
                            }}
                            placeholder={`Kriteria jika capaian bernilai ${item.skor}...`}
                            className="w-full px-3 py-2 rounded-lg bg-slate-50/70 border border-slate-200 text-[15px] text-slate-800 leading-relaxed focus:bg-white focus:outline-none focus:border-emerald-500 transition-colors"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingIndikator(false);
                    setInfoIndikator(null);
                  }}
                  className="px-5 py-2.5 rounded-xl text-[15px] font-bold text-slate-600 hover:bg-slate-200/70 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingIndEdit}
                  className="px-6 py-2.5 rounded-xl bg-amber-600 text-white hover:bg-amber-700 text-[15px] font-black shadow-md shadow-amber-600/20 disabled:opacity-50 transition-all"
                >
                  {isSavingIndEdit ? 'Menyimpan...' : 'Simpan Pembaruan Indikator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL UPLOAD BUKTI DUKUNG DENGAN PILIHAN TAHUN DOKUMEN & ANTI-DUPLIKASI HASH */}
      {activeIndForUpload && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 gap-3 shrink-0 bg-white">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-black text-[11px]">
                    Indikator {activeIndForUpload.nomor_indikator}
                  </span>
                  <h3 className="font-black text-slate-900 text-base sm:text-lg">Unggah Bukti Dukung KKS</h3>
                </div>
                <p className="text-[13px] text-slate-500 font-medium leading-snug line-clamp-2">
                  {activeIndForUpload.nama_indikator}
                </p>
              </div>
              <button 
                type="button"
                onClick={() => setActiveIndForUpload(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadBukti} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto overscroll-contain p-6 space-y-4 text-sm">
                {/* Pilihan Tahun Dokumen (Ceklis 2025, 2026, atau keduanya) */}
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                    <label className="block text-sm font-bold text-slate-700">
                      Tahun Dokumen Evaluasi
                    </label>
                    <span className="text-xs text-slate-400 font-medium">
                      Centang satu atau kedua tahun
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {docYears.map((yr) => {
                      const isSelected = uploadTahunList.includes(yr);
                      return (
                        <label
                          key={yr}
                          className={`py-2.5 px-3.5 rounded-xl border text-sm font-bold transition-all flex items-center gap-2.5 cursor-pointer select-none ${
                            isSelected
                              ? 'bg-emerald-50/90 text-emerald-800 border-emerald-400'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              setUploadTahunList((prev) => {
                                if (prev.includes(yr)) {
                                  return prev.length > 1 ? prev.filter((y) => y !== yr) : prev;
                                }
                                return [...prev, yr].sort((a, b) => a - b);
                              });
                            }}
                            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500/30 cursor-pointer accent-emerald-600 shrink-0"
                          />
                          <span>Dokumen Tahun {yr}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Tipe Sumber Switcher (PDF vs Link URL) */}
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl text-sm font-bold">
                  <button
                    type="button"
                    onClick={() => setUploadTipe('file')}
                    className={`py-2 rounded-lg transition-all cursor-pointer ${uploadTipe === 'file' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-800'}`}
                  >
                    File Berkas PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadTipe('link')}
                    className={`py-2 rounded-lg transition-all cursor-pointer ${uploadTipe === 'link' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-800'}`}
                  >
                    Tautan Link / Aplikasi
                  </button>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">Nama / Keterangan Berkas</label>
                  <div className="flex items-stretch rounded-xl bg-slate-50 border border-slate-200 focus-within:bg-white focus-within:border-emerald-500 transition-colors overflow-hidden">
                    <input
                      type="text"
                      required
                      value={uploadNamaBerkas}
                      onChange={(e) => setUploadNamaBerkas(e.target.value)}
                      placeholder="Otomatis mengikuti nama file yang diunggah (bisa diedit)"
                      className="flex-1 min-w-0 px-4 py-2.5 bg-transparent text-sm font-medium text-slate-800 focus:outline-none"
                    />
                    {uploadTipe === 'file' && uploadFileExt && (
                      <span
                        className="px-3.5 flex items-center bg-slate-200/80 text-slate-600 text-sm font-mono font-bold border-l border-slate-200 select-none shrink-0"
                        title="Ekstensi file tidak dapat diubah"
                      >
                        {uploadFileExt}
                      </span>
                    )}
                  </div>
                </div>

                {uploadTipe === 'file' ? (
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1.5">
                      Pilih File PDF Dokumen (<span className="text-emerald-700 font-black">Khusus .PDF</span>)
                    </label>
                    <input
                      type="file"
                      required
                      accept=".pdf,application/pdf"
                      onChange={(e) => {
                        const file = e.target.files ? e.target.files[0] : null;
                        setUploadFile(file);
                        if (file) {
                          const dotIdx = file.name.lastIndexOf('.');
                          if (dotIdx > 0) {
                            setUploadNamaBerkas(file.name.slice(0, dotIdx));
                            setUploadFileExt(file.name.slice(dotIdx).toLowerCase());
                          } else {
                            setUploadNamaBerkas(file.name);
                            setUploadFileExt('.pdf');
                          }
                        } else {
                          setUploadFileExt('');
                        }
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 hover:border-emerald-400 text-sm font-medium text-slate-700 cursor-pointer file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-100 file:text-emerald-800 hover:file:bg-emerald-200 transition-colors"
                    />
                    
                    {/* Anti-Duplikasi Hash Notice */}
                    <div className="mt-3 p-3.5 rounded-xl bg-blue-50/80 border border-blue-200 text-xs text-blue-900 flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-xs">Proteksi Hash Anti-Duplikasi SAMP</span>
                        <p className="text-xs text-blue-700 mt-0.5 leading-snug">
                          Sistem secara otomatis menghitung hash file untuk mencegah pengunggahan dokumen yang sama. File identik akan ditolak sistem.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1.5">Alamat Tautan URL (Google Drive / Web Dinas)</label>
                    <input
                      type="url"
                      required
                      value={uploadLinkUrl}
                      onChange={(e) => setUploadLinkUrl(e.target.value)}
                      placeholder="https://drive.google.com/... atau https://dinkes.magelangkota.go.id"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-emerald-500 transition-colors"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveIndForUpload(null)}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-sm font-black shadow-md shadow-emerald-600/20 disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isUploading ? 'Memeriksa & Mengunggah...' : 'Simpan Bukti'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL VERIFIKASI TIM PEMBINA */}
      {activeIndForVerif && (
        <div 
          onClick={() => setActiveIndForVerif(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto overscroll-contain p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-slate-900 text-sm">Verifikasi Tim Pembina KKS</h3>
                <p className="text-[11px] text-slate-500">{activeIndForVerif.nomor_indikator} - {activeIndForVerif.nama_indikator}</p>
              </div>
              <button 
                onClick={() => setActiveIndForVerif(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVerif} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Skor Verifikasi</label>
                  <select
                    value={verifSkor}
                    onChange={(e) => setVerifSkor(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800"
                  >
                    <option value={100}>100</option>
                    <option value={75}>75</option>
                    <option value={50}>50</option>
                    <option value={25}>25</option>
                    <option value={0}>0</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status Verifikasi</label>
                  <select
                    value={verifStatus}
                    onChange={(e) => setVerifStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800"
                  >
                    <option value="disetujui">Disetujui</option>
                    <option value="perlu_perbaikan">Perlu Perbaikan</option>
                    <option value="ditolak">Ditolak</option>
                    <option value="menunggu">Menunggu</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Catatan Desk / Rekomendasi Perbaikan</label>
                <textarea
                  rows={3}
                  value={verifCatatan}
                  onChange={(e) => setVerifCatatan(e.target.value)}
                  placeholder="Tuliskan catatan hasil pemeriksaan berkas atau hal yang perlu dilengkapi dinas terkait..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveIndForVerif(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isVerifying}
                  className="px-5 py-2 rounded-xl bg-purple-600 text-white hover:bg-purple-700 font-black shadow-md shadow-purple-600/20 disabled:opacity-50"
                >
                  {isVerifying ? 'Menyimpan...' : 'Sahkan Verifikasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CATATAN DINAS & BAPPERIDA */}
      {activeIndForCatatan && (
        <div 
          onClick={() => setActiveIndForCatatan(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 gap-3 shrink-0 bg-white">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-lg bg-blue-600 text-white font-black text-[13px]">
                    Indikator {activeIndForCatatan.nomor_indikator}
                  </span>
                  <span className="text-[13px] font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700">
                    {activeIndForCatatan.instansi_pengampu_nama || 'Pengampu OPD'}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 text-base leading-snug break-words" title={activeIndForCatatan.nama_indikator}>
                  {activeIndForCatatan.nama_indikator}
                </h3>
              </div>
              <button 
                onClick={() => setActiveIndForCatatan(null)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-6 space-y-5 text-[15px]">
              {/* Daftar Catatan Tersimpan (Terpisah Bapperida vs Dinas) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    Riwayat Catatan ({activeIndForCatatan.catatan_list?.length || 0})
                  </span>
                  <span className="text-xs text-slate-400">
                    Catatan Bapperida &amp; Dinas terpisah sesuai penulisnya
                  </span>
                </div>

                {(!activeIndForCatatan.catatan_list || activeIndForCatatan.catatan_list.length === 0) ? (
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 text-center text-sm text-slate-400 font-medium">
                    Belum ada catatan pada indikator ini.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeIndForCatatan.catatan_list.map((note) => {
                      const isNoteBapperida = Number(note.is_bapperida) === 1;
                      const allowEditDelete = canManageNote(note);
                      const isEditingThis = editingNoteId === note.id;

                      return (
                        <div
                          key={note.id}
                          className={`p-4 rounded-2xl border space-y-2 ${
                            isNoteBapperida
                              ? 'bg-amber-50/60 border-amber-200'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black ${
                                isNoteBapperida
                                  ? 'bg-amber-200/80 text-amber-900'
                                  : 'bg-blue-100 text-blue-800'
                              }`}>
                                {isNoteBapperida ? 'Catatan Bapperida' : `Catatan ${note.penulis_instansi || 'Dinas'}`}
                              </span>
                              <span className="text-sm font-bold text-slate-800">
                                {note.penulis_nama}
                              </span>
                              {note.created_at && (
                                <span className="text-xs text-slate-400">
                                  • {new Date(note.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </span>
                              )}
                            </div>

                            {allowEditDelete && !isEditingThis && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteId(note.id);
                                    setEditingNoteText(note.catatan);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200 text-xs font-bold cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNoteItem(note.id)}
                                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 text-xs font-bold cursor-pointer"
                                >
                                  Hapus
                                </button>
                              </div>
                            )}
                          </div>

                          {isEditingThis ? (
                            <div className="space-y-2">
                              <textarea
                                rows={3}
                                value={editingNoteText}
                                onChange={(e) => setEditingNoteText(e.target.value)}
                                className="w-full px-3.5 py-2 rounded-xl bg-white border border-emerald-400 text-[15px] focus:outline-none"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteId(null);
                                    setEditingNoteText('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200/60 cursor-pointer"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateNoteItem(note.id)}
                                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                                >
                                  Simpan Perubahan
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-wrap">
                              {note.catatan}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Form Tambah Catatan Baru */}
              {checkUserCanAccessDinas(activeIndForCatatan) ? (
                <form onSubmit={handleSaveCatatan} className="space-y-3 pt-4 border-t border-slate-200">
                  <label className="block font-bold text-slate-800 flex flex-wrap items-center justify-between gap-1">
                    <span>
                      Tambah Catatan Baru ({isBapperida ? 'Sebagai Bapperida' : `Sebagai ${user?.instansi_singkatan || 'Dinas'}`})
                    </span>
                  </label>
                  <textarea
                    rows={3}
                    value={catatanText}
                    onChange={(e) => setCatatanText(e.target.value)}
                    placeholder={isBapperida
                      ? 'Tuliskan hasil evaluasi provinsi, arahan perbaikan untuk penilaian nasional, dll...'
                      : 'Tuliskan catatan progres atau kendala pemenuhan indikator dinas...'}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-[15px] font-medium leading-relaxed focus:bg-white focus:outline-none focus:border-blue-500"
                  />
                  <div className="flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveIndForCatatan(null)}
                      className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Tutup
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingCatatan || !catatanText.trim()}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700 text-sm font-black shadow-md shadow-blue-600/20 disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingCatatan ? 'Menyimpan...' : 'Kirim Catatan'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[13px] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Hak akses menambahkan catatan hanya dimiliki oleh <strong>{activeIndForCatatan.instansi_pengampu_nama || 'dinas pengampu'}</strong> serta Tim Pembina KKS Bapperida.
                    </span>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveIndForCatatan(null)}
                      className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL PEMILIH DOKUMEN PERPUSTAKAAN SAMP / KKS */}
      <KksLibraryPickerModal
        isOpen={!!libraryPicker}
        onClose={() => setLibraryPicker(null)}
        indicator={libraryPicker?.indicator || null}
        tahunDokumen={libraryPicker?.tahunDokumen || docYears[0]}
        onSelectDocument={handleSelectPustakaDoc}
        onPreview={(doc) => setViewingDoc({ url: doc.path, name: doc.nama_file })}
      />

      {/* DOCUMENT VIEWER MODAL */}
      <DocumentViewerModal
        isOpen={!!viewingDoc}
        onClose={() => setViewingDoc(null)}
        fileUrl={viewingDoc?.url || ''}
        fileName={viewingDoc?.name || ''}
      />

    </div>
  );
};
