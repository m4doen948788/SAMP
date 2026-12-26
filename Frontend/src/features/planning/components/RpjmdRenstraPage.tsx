import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  Building2, Calendar, ShieldCheck, Lock, Unlock, Plus, Edit2, Trash2, 
  CheckCircle2, AlertCircle, FileText, ChevronRight, Search, MoreVertical, 
  Copy, Zap, BarChart3, Save, RefreshCw, Send, Check, BookOpen,
  Upload, FolderOpen, Clock, Eye
} from 'lucide-react';
import { QafPopover } from '../../../components/shared/QafPopover';
import { openQafShareModal } from '../../../components/shared/QafShareModal';
import { shareCopyViaOs } from '../../../utils/qafCopyShare';
import { api, API_URL } from '@/src/services/api';
import { getFileViewerUrl } from '@/src/utils/fileViewer';

interface Periode {
  id: number;
  nama_periode: string;
  tahun_awal: number;
  tahun_akhir: number;
  status_dokumen: string;
  is_active: boolean;
}

interface Instansi {
  id: number;
  nama_instansi: string;
  singkatan?: string;
}

interface RPJMDArahKebijakan {
  id: number;
  strategi_id: number;
  kode_arah_kebijakan: string;
  arah_kebijakan: string;
}

interface RPJMDStrategi {
  id: number;
  sasaran_id: number;
  kode_strategi: string;
  strategi: string;
  arah_kebijakan_list?: RPJMDArahKebijakan[];
}

interface RPJMDProgram {
  id: number;
  sasaran_id: number;
  arah_kebijakan_id?: number | null;
  instansi_id?: number | null;
  kode_program: string;
  nama_program: string;
  indikator?: string;
  satuan?: string;
  pagu_t1: number;
  pagu_t2: number;
  pagu_t3: number;
  pagu_t4: number;
  pagu_t5: number;
  pagu_total: number;
  instansi_nama?: string;
  instansi_singkatan?: string;
  kode_arah_kebijakan?: string;
  arah_kebijakan?: string;
}

interface RPJMDSasaran {
  id: number;
  kode_sasaran: string;
  sasaran: string;
  indikator: string;
  satuan: string;
  polaritas?: 'Positif' | 'Negatif';
  rpjpd_sasaran_id?: number | null;
  rpjpd_kode_sasaran?: string;
  rpjpd_sasaran_pokok?: string;
  rpjpd_indikator_id?: number | null;
  rpjpd_indikator_nama?: string;
  data_makro_id?: number | null;
  data_makro_nama?: string;
  data_makro_kode?: string;
  baseline_t0: string;
  target_t1: string;
  target_t2: string;
  target_t3: string;
  target_t4: string;
  target_t5: string;
  target_akhir: string;
  pagu_t1: number;
  pagu_t2: number;
  pagu_t3: number;
  pagu_t4: number;
  pagu_t5: number;
  pagu_total: number;
  strategi_list?: RPJMDStrategi[];
  program_list?: RPJMDProgram[];
}

interface RPJMDTujuan {
  id: number;
  kode_tujuan: string;
  tujuan: string;
  indikator: string;
  satuan: string;
  sasaran_list: RPJMDSasaran[];
}

interface ReferensiEksternal {
  id: number;
  tingkat: 'Nasional' | 'Provinsi';
  jenis: 'Visi' | 'Misi';
  periode?: string;
  kode: string;
  judul: string;
  keterangan?: string;
}

interface RPJMDMisi {
  id: number;
  kode_misi: string;
  misi: string;
  rpjpd_misi_links?: { id: number; kode_misi: string; misi: string }[];
  eksternal_links?: ReferensiEksternal[];
  tujuan_list: RPJMDTujuan[];
}

interface RPJMDVisi {
  id: number;
  visi: string;
  misi_list: RPJMDMisi[];
}

interface RenstraSubKegiatan {
  id: number;
  periode_id: number;
  instansi_id: number;
  renstra_sasaran_id: number | null;
  kode_program: string;
  nama_program: string;
  kode_kegiatan: string;
  nama_kegiatan: string;
  kode_sub_kegiatan: string;
  nama_sub_kegiatan: string;
  indikator: string;
  satuan: string;
  baseline_t0: string;
  target_t1: string;
  target_t2: string;
  target_t3: string;
  target_t4: string;
  target_t5: string;
  target_akhir: string;
  pagu_t1: number;
  pagu_t2: number;
  pagu_t3: number;
  pagu_t4: number;
  pagu_t5: number;
  pagu_total: number;
  is_quick_access: boolean;
  renstra_sasaran_nama?: string;
  rpjmd_sasaran_nama?: string;
}

interface VerifikasiStatus {
  status: 'draft' | 'submitted' | 'revisi' | 'approved';
  is_locked: boolean;
  catatan_bapperida?: string;
}

const RpjmdRenstraPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'rpjmd' | 'renstra'>('rpjmd');
  const [periodeList, setPeriodeList] = useState<Periode[]>([]);
  const [selectedPeriodeId, setSelectedPeriodeId] = useState<number | ''>('');
  const [instansiList, setInstansiList] = useState<Instansi[]>([]);
  const [selectedInstansiId, setSelectedInstansiId] = useState<number | ''>('');
  
  const [rpjmdData, setRpjmdData] = useState<RPJMDVisi[]>([]);
  const [renstraData, setRenstraData] = useState<RenstraSubKegiatan[]>([]);
  const [verifikasi, setVerifikasi] = useState<VerifikasiStatus>({ status: 'draft', is_locked: false });
  const [loading, setLoading] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');

  // User details & permission (Configured via rpjmd_otoritas + Admin auto-access)
  const user = JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || '{}');
  const [canEditRpjmd, setCanEditRpjmd] = useState<boolean>(false);
  const [canUploadDokumen, setCanUploadDokumen] = useState<boolean>(false);
  const [isRpjmdAdmin, setIsRpjmdAdmin] = useState<boolean>(false);
  const [otoritasMap, setOtoritasMap] = useState<Record<number, { can_edit_konten: boolean; can_upload_dokumen: boolean }>>({});
  const [pegawaiList, setPegawaiList] = useState<any[]>([]);
  const [otoritasSearch, setOtoritasSearch] = useState<string>('');
  const [savingOtoritas, setSavingOtoritas] = useState<boolean>(false);
  const isBapperida = canEditRpjmd;

  // Dokumen Final RPJMD (Reguler & Perubahan)
  const [dokumenFinal, setDokumenFinal] = useState<{ reguler: any | null; perubahan: any | null }>({ reguler: null, perubahan: null });
  const [uploadModalJenis, setUploadModalJenis] = useState<'reguler' | 'perubahan' | null>(null);
  const [uploadFileObj, setUploadFileObj] = useState<File | null>(null);
  const [uploadCatatan, setUploadCatatan] = useState<string>('');
  const [uploadingDokumen, setUploadingDokumen] = useState<boolean>(false);
  const [libraryPickerJenis, setLibraryPickerJenis] = useState<'reguler' | 'perubahan' | null>(null);
  const [libraryDocs, setLibraryDocs] = useState<any[]>([]);
  const [librarySearch, setLibrarySearch] = useState<string>('');
  const [loadingLibrary, setLoadingLibrary] = useState<boolean>(false);
  const [historyModalJenis, setHistoryModalJenis] = useState<'reguler' | 'perubahan' | null>(null);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  const getFileUrl = (filePath: string | null) => {
    if (!filePath) return '';
    const base = String(API_URL || '').replace(/\/api$/, '');
    const full = filePath.startsWith('http') ? filePath : `${base}${filePath}`;
    return getFileViewerUrl(full) || full;
  };

  // Modal State for Renstra Input
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<Partial<RenstraSubKegiatan>>({});

  // Modal State for RPJMD Input (Visi, Misi, Tujuan, Sasaran, Strategi, Arah Kebijakan, Program)
  const [rpjmdModalOpen, setRpjmdModalOpen] = useState<boolean>(false);
  const [rpjmdModalType, setRpjmdModalType] = useState<'visi' | 'misi' | 'tujuan' | 'sasaran' | 'strategi' | 'arah-kebijakan' | 'program'>('visi');
  const [rpjmdForm, setRpjmdForm] = useState<any>({});

  // RPJPD, Referensi Eksternal (Nasional/Provinsi) & Data Makro Reference Lists
  const [rpjpdMisiList, setRpjpdMisiList] = useState<any[]>([]);
  const [rpjpdSasaranList, setRpjpdSasaranList] = useState<any[]>([]);
  const [rpjpdIndikatorList, setRpjpdIndikatorList] = useState<any[]>([]);
  const [referensiEksternal, setReferensiEksternal] = useState<ReferensiEksternal[]>([]);
  const [dataMakroList, setDataMakroList] = useState<any[]>([]);
  const [rpjpdDrawerOpen, setRpjpdDrawerOpen] = useState<boolean>(false);
  const [rpjmdMenuTab, setRpjmdMenuTab] = useState<'hierarki' | 'matriks' | 'nasional' | 'provinsi' | 'rpjpd' | 'hak-akses'>('hierarki');
  const [rpjpdSearch, setRpjpdSearch] = useState<string>('');

  // Modal State for Periode RPJMD Management
  const [periodeModalOpen, setPeriodeModalOpen] = useState<boolean>(false);
  const [periodeForm, setPeriodeForm] = useState<Partial<Periode>>({
    nama_periode: '',
    tahun_awal: new Date().getFullYear(),
    tahun_akhir: new Date().getFullYear() + 4,
    status_dokumen: 'Draft',
    is_active: true
  });

  // Modal State for Referensi Eksternal (Nasional & Provinsi)
  const [eksternalModalOpen, setEksternalModalOpen] = useState<boolean>(false);
  const [eksternalFilter, setEksternalFilter] = useState<'Semua' | 'Nasional' | 'Provinsi'>('Semua');
  const [eksternalSearch, setEksternalSearch] = useState<string>('');
  const [eksternalForm, setEksternalForm] = useState<Partial<ReferensiEksternal>>({
    tingkat: 'Nasional',
    jenis: 'Misi',
    periode: '2025-2029',
    kode: '',
    judul: '',
    keterangan: ''
  });

  const resetEksternalForm = () => {
    setEksternalForm({
      tingkat: 'Nasional',
      jenis: 'Misi',
      periode: '2025-2029',
      kode: '',
      judul: '',
      keterangan: ''
    });
  };

  const handleSaveEksternal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/planning/rpjmd-renstra/referensi-eksternal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(eksternalForm)
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        resetEksternalForm();
        await fetchReferensiEksternal();
        await fetchRPJMD();
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  const handleDeleteEksternal = async (id: number) => {
    if (!window.confirm('Hapus item referensi Nasional/Provinsi ini?')) return;
    try {
      const res = await fetch(`/api/planning/rpjmd-renstra/referensi-eksternal/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        await fetchReferensiEksternal();
        await fetchRPJMD();
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  // QAF Popover state
  const [qafAnchor, setQafAnchor] = useState<{ top: number; left: number; item: RenstraSubKegiatan } | null>(null);
  const qafLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qafTouchOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearRpjmdLongPress = () => {
    if (qafLongPressTimerRef.current) {
      clearTimeout(qafLongPressTimerRef.current);
      qafLongPressTimerRef.current = null;
    }
    qafTouchOriginRef.current = null;
  };

  // Notification Banner
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showNotif = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  const getToken = () => sessionStorage.getItem('token') || localStorage.getItem('token');

  // Helper: Extract flat list of all RPJMD Sasaran for cascading
  const allRpjmdSasaranList = rpjmdData.flatMap(v => 
    v.misi_list.flatMap(m => 
      m.tujuan_list.flatMap(t => t.sasaran_list)
    )
  );

  // Fetch Periode, RPJMD (active period immediately in parallel!), Instansi, RPJPD, Referensi Eksternal, Data Makro & Otoritas
  const initialRpjmdFetchedRef = React.useRef<boolean>(false);

  useEffect(() => {
    initialRpjmdFetchedRef.current = true;
    fetchRPJMD();
    fetchDokumenFinal();
    fetchPeriode();
    fetchInstansi();
    fetchRPJPD();
    fetchDataMakro();
    fetchReferensiEksternal();
    fetchOtoritas();
  }, []);

  const fetchDokumenFinal = async (periodeIdOverride?: number | '') => {
    try {
      const pid = periodeIdOverride !== undefined ? periodeIdOverride : selectedPeriodeId;
      const url = pid ? `/api/planning/rpjmd-renstra/dokumen?periode_id=${pid}` : '/api/planning/rpjmd-renstra/dokumen';
      const res = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } });
      const data = await res.json();
      if (data.success && data.data) {
        setDokumenFinal({ reguler: data.data.reguler || null, perubahan: data.data.perubahan || null });
      }
    } catch (err) {
      console.error('Error fetching RPJMD dokumen:', err);
    }
  };

  const handleUploadDokumen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadModalJenis || !uploadFileObj) return;
    const targetPeriodeId = selectedPeriodeId || periodeList[0]?.id;
    if (!targetPeriodeId) return;

    setUploadingDokumen(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFileObj);
      formData.append('periode_id', String(targetPeriodeId));
      formData.append('jenis_dokumen', uploadModalJenis);
      formData.append('catatan', uploadCatatan);

      const res = await fetch('/api/planning/rpjmd-renstra/dokumen/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        setUploadModalJenis(null);
        setUploadFileObj(null);
        setUploadCatatan('');
        fetchDokumenFinal(targetPeriodeId);
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    } finally {
      setUploadingDokumen(false);
    }
  };

  const openLibraryPicker = async (jenis: 'reguler' | 'perubahan') => {
    setLibraryPickerJenis(jenis);
    setLibrarySearch('');
    setLoadingLibrary(true);
    try {
      const res = await api.dokumen.getAll();
      if (res.success) {
        setLibraryDocs(res.data || []);
      }
    } catch (err) {
      console.error('Error loading library docs:', err);
    } finally {
      setLoadingLibrary(false);
    }
  };

  const handleSelectLibraryDoc = async (doc: any) => {
    if (!libraryPickerJenis) return;
    const targetPeriodeId = selectedPeriodeId || periodeList[0]?.id;
    if (!targetPeriodeId) return;

    try {
      const res = await fetch('/api/planning/rpjmd-renstra/dokumen/link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({
          periode_id: targetPeriodeId,
          jenis_dokumen: libraryPickerJenis,
          dokumen_id: doc.id,
          file_path: doc.path,
          file_name: doc.nama_file
        })
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        setLibraryPickerJenis(null);
        fetchDokumenFinal(targetPeriodeId);
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  const handleUnlinkDokumen = async (jenis: 'reguler' | 'perubahan') => {
    if (!window.confirm(`Lepas kaitan dokumen RPJMD ${jenis === 'perubahan' ? 'Perubahan' : 'Reguler'}?`)) return;
    const targetPeriodeId = selectedPeriodeId || periodeList[0]?.id;
    if (!targetPeriodeId) return;
    try {
      const res = await fetch('/api/planning/rpjmd-renstra/dokumen/unlink', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ periode_id: targetPeriodeId, jenis_dokumen: jenis })
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        fetchDokumenFinal(targetPeriodeId);
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  const openDokumenHistoryModal = async (jenis: 'reguler' | 'perubahan') => {
    const targetPeriodeId = selectedPeriodeId || periodeList[0]?.id;
    if (!targetPeriodeId) return;
    setHistoryModalJenis(jenis);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/planning/rpjmd-renstra/dokumen/history?periode_id=${targetPeriodeId}&jenis_dokumen=${jenis}`, {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success) {
        setHistoryList(data.data || []);
      }
    } catch (err) {
      console.error('Error fetching dokumen history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const fetchOtoritas = async () => {
    try {
      const headers = { Authorization: `Bearer ${getToken()}` };
      const res = await fetch('/api/planning/rpjmd-renstra/otoritas', { headers });
      const data = await res.json();
      if (data.success) {
        setCanEditRpjmd(Boolean(data.can_edit));
        setCanUploadDokumen(Boolean(data.can_upload_dokumen));
        setIsRpjmdAdmin(Boolean(data.is_admin));
        const map: Record<number, { can_edit_konten: boolean; can_upload_dokumen: boolean }> = {};
        for (const row of (data.data || [])) {
          map[Number(row.profil_pegawai_id)] = {
            can_edit_konten: row.can_edit_konten !== 0,
            can_upload_dokumen: Boolean(row.can_upload_dokumen)
          };
        }
        setOtoritasMap(map);
      }
    } catch (err) {
      console.error('Error fetching RPJMD otoritas:', err);
    }
  };

  // Lazy-load pegawaiList only when Hak Akses RPJMD tab is opened
  useEffect(() => {
    if (rpjmdMenuTab === 'hak-akses' && isRpjmdAdmin && pegawaiList.length === 0) {
      fetch('/api/profil-pegawai', {
        headers: { Authorization: `Bearer ${getToken()}` }
      })
        .then(res => res.json())
        .then(pegData => {
          const rows = pegData.success ? (pegData.data || []) : (Array.isArray(pegData) ? pegData : []);
          setPegawaiList(rows);
        })
        .catch(err => console.error('Error fetching pegawaiList:', err));
    }
  }, [rpjmdMenuTab, isRpjmdAdmin]);

  const handleSaveOtoritas = async () => {
    setSavingOtoritas(true);
    try {
      const permissions = Object.entries(otoritasMap)
        .filter(([, perm]) => perm.can_edit_konten || perm.can_upload_dokumen)
        .map(([pid, perm]) => ({
          profil_pegawai_id: Number(pid),
          can_edit_konten: perm.can_edit_konten,
          can_upload_dokumen: perm.can_upload_dokumen
        }));
      const res = await fetch('/api/planning/rpjmd-renstra/otoritas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ permissions })
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        await fetchOtoritas();
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    } finally {
      setSavingOtoritas(false);
    }
  };

  const fetchReferensiEksternal = async () => {
    try {
      const res = await fetch('/api/planning/rpjmd-renstra/referensi-eksternal', {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setReferensiEksternal(data.data);
      }
    } catch (err) {
      console.error('Error fetching Referensi Eksternal:', err);
    }
  };

  const fetchDataMakro = async () => {
    try {
      const res = await fetch('/api/data-makro', {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setDataMakroList(data.data);
      } else if (Array.isArray(data)) {
        setDataMakroList(data);
      }
    } catch (err) {
      console.error('Error fetching Data Makro:', err);
    }
  };

  const fetchRPJPD = async () => {
    try {
      const headers = { Authorization: `Bearer ${getToken()}` };
      const [misiRes, sasaranRes, arahRes, indikatorRes] = await Promise.all([
        fetch('/api/rpjpd/misi', { headers }),
        fetch('/api/rpjpd/sasaran', { headers }),
        fetch('/api/rpjpd/arah-kebijakan', { headers }),
        fetch('/api/rpjpd/indikator', { headers })
      ]);
      const misiData = await misiRes.json();
      const sasaranData = await sasaranRes.json();
      const arahData = await arahRes.json();
      const indikatorData = await indikatorRes.json();

      setRpjpdMisiList(misiData.success ? (misiData.data || []) : []);
      setRpjpdIndikatorList(indikatorData.success ? (indikatorData.data || []) : []);

      const sasaranRows = sasaranData.success ? (sasaranData.data || []) : [];
      const arahRows = arahData.success ? (arahData.data || []) : [];

      const enrichedSasaran = sasaranRows.map((s: any) => ({
        ...s,
        arah_kebijakan_list: arahRows.filter((ak: any) => Number(ak.sasaran_pokok_id) === Number(s.id))
      }));
      setRpjpdSasaranList(enrichedSasaran);
    } catch (err) {
      console.error('Error fetching RPJPD reference:', err);
    }
  };

  const lastLoadedPeriodeRef = React.useRef<number | ''>('');

  useEffect(() => {
    if (selectedPeriodeId) {
      if (activeTab === 'rpjmd') {
        // Skip duplicate fetch on initial mount when periodeList[0] is auto-selected
        if (lastLoadedPeriodeRef.current === '' && initialRpjmdFetchedRef.current) {
          lastLoadedPeriodeRef.current = selectedPeriodeId;
          return;
        }
        if (lastLoadedPeriodeRef.current !== selectedPeriodeId) {
          lastLoadedPeriodeRef.current = selectedPeriodeId;
          fetchRPJMD();
          fetchDokumenFinal(selectedPeriodeId);
        }
      } else {
        fetchRenstra();
      }
    }
  }, [selectedPeriodeId, selectedInstansiId, activeTab]);

  const handleSaveRPJMDItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const endpoint = `/api/planning/rpjmd-renstra/rpjmd/${rpjmdModalType}`;
      const payload = {
        ...rpjmdForm,
        periode_id: selectedPeriodeId ? Number(selectedPeriodeId) : (periodeList[0]?.id || 1)
      };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        setRpjmdModalOpen(false);
        setRpjmdForm({});
        fetchRPJMD();
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  const handleDeleteRPJMDItem = async (type: 'visi' | 'misi' | 'tujuan' | 'sasaran' | 'strategi' | 'arah_kebijakan' | 'program', id: number) => {
    if (!window.confirm(`Apakah Anda yakin ingin menghapus ${type.toUpperCase()} ini?`)) return;
    try {
      const res = await fetch(`/api/planning/rpjmd-renstra/rpjmd/${type}/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        fetchRPJMD();
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  const fetchPeriode = async (preferId?: number) => {
    try {
      const res = await fetch('/api/planning/rpjmd-renstra/periode', {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success && data.data.length > 0) {
        setPeriodeList(data.data);
        if (preferId && data.data.some((p: Periode) => p.id === preferId)) {
          setSelectedPeriodeId(preferId);
        } else if (!selectedPeriodeId || !data.data.some((p: Periode) => p.id === selectedPeriodeId)) {
          setSelectedPeriodeId(data.data[0].id);
        }
      }
    } catch (err) {
      console.error('Error fetching periode:', err);
    }
  };

  const resetPeriodeForm = () => {
    setPeriodeForm({
      nama_periode: '',
      tahun_awal: new Date().getFullYear(),
      tahun_akhir: new Date().getFullYear() + 4,
      status_dokumen: 'Draft',
      is_active: true
    });
  };

  const handleSavePeriode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/planning/rpjmd-renstra/periode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(periodeForm)
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        resetPeriodeForm();
        await fetchPeriode(data.id);
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  const handleDeletePeriode = async (id: number) => {
    if (!window.confirm('Hapus periode RPJMD ini? Semua data Visi/Misi/Tujuan/Sasaran pada periode ini akan ikut terhapus.')) return;
    try {
      const res = await fetch(`/api/planning/rpjmd-renstra/periode/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        if (selectedPeriodeId === id) setSelectedPeriodeId('');
        await fetchPeriode();
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  const fetchInstansi = async () => {
    try {
      const res = await fetch('/api/instansi-daerah', {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success || Array.isArray(data)) {
        const list = Array.isArray(data) ? data : data.data || [];
        setInstansiList(list);
        if (user.instansi_id && !selectedInstansiId) {
          setSelectedInstansiId(user.instansi_id);
        } else if (list.length > 0 && !selectedInstansiId) {
          setSelectedInstansiId(list[0].id);
        }
      }
    } catch (err) {
      console.error('Error fetching instansi:', err);
    }
  };

  const fetchRPJMD = async () => {
    setLoading(true);
    try {
      const url = selectedPeriodeId 
        ? `/api/planning/rpjmd-renstra/rpjmd?periode_id=${selectedPeriodeId}`
        : `/api/planning/rpjmd-renstra/rpjmd`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success) {
        setRpjmdData(data.data);
      }
    } catch (err) {
      console.error('Error fetching RPJMD:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchRenstra = async () => {
    if (!selectedInstansiId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/planning/rpjmd-renstra/renstra?periode_id=${selectedPeriodeId}&instansi_id=${selectedInstansiId}`, {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success) {
        setRenstraData(data.data);
        setVerifikasi(data.verifikasi);
      }
    } catch (err) {
      console.error('Error fetching Renstra:', err);
    } finally {
      setLoading(false);
    }
  };

  // Submit Renstra to Bapperida
  const handleSubmitRenstra = async () => {
    if (!selectedInstansiId || !selectedPeriodeId) return;
    try {
      const res = await fetch('/api/planning/rpjmd-renstra/renstra/submit', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}` 
        },
        body: JSON.stringify({ periode_id: selectedPeriodeId, instansi_id: selectedInstansiId })
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        fetchRenstra();
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  // Verify & Lock (Bapperida)
  const handleVerifyRenstra = async (status: 'approved' | 'revisi', isLocked: boolean, catatan: string) => {
    try {
      const res = await fetch('/api/planning/rpjmd-renstra/renstra/verify', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}` 
        },
        body: JSON.stringify({ 
          periode_id: selectedPeriodeId, 
          instansi_id: selectedInstansiId, 
          status, 
          is_locked: isLocked,
          catatan_bapperida: catatan 
        })
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        fetchRenstra();
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  // Save Renstra Sub-Kegiatan
  const handleSaveSubKegiatan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/planning/rpjmd-renstra/renstra/sub-kegiatan', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}` 
        },
        body: JSON.stringify({
          ...editingItem,
          periode_id: selectedPeriodeId,
          instansi_id: selectedInstansiId
        })
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        setIsModalOpen(false);
        setEditingItem({});
        fetchRenstra();
      } else {
        showNotif('error', data.message);
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  // Delete Sub-Kegiatan
  const handleDeleteSubKegiatan = async (id: number) => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus item Sub-Kegiatan ini?')) return;
    try {
      const res = await fetch(`/api/planning/rpjmd-renstra/renstra/sub-kegiatan/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        fetchRenstra();
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  // Toggle Quick Access (QAF)
  const handleToggleQuickAccess = async (item: RenstraSubKegiatan) => {
    try {
      const res = await fetch('/api/planning/rpjmd-renstra/renstra/quick-access', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ id: item.id })
      });
      const data = await res.json();
      if (data.success) {
        showNotif('success', data.message);
        fetchRenstra();
      }
    } catch (err: any) {
      showNotif('error', err.message);
    }
  };

  const filteredRenstra = renstraData.filter(item => 
    item.nama_sub_kegiatan.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.nama_program.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.kode_sub_kegiatan.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPagu5Tahun = renstraData.reduce((acc, curr) => acc + (Number(curr.pagu_total) || 0), 0);

  return (
    <div className="w-full px-2 sm:px-4 py-2 space-y-4 text-slate-800 dark:text-slate-100">
      
      {/* Notification Banner */}
      {notification && (
        <div className={`p-4 rounded-xl shadow-lg flex items-center justify-between transition-all ${
          notification.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
        }`}>
          <div className="flex items-center gap-3 font-semibold text-sm">
            {notification.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            {notification.message}
          </div>
        </div>
      )}

      {/* Top Header Card - Inherits User Secondary Theme Color (#1f75ff for Sammy) */}
      <div 
        className="rounded-2xl p-5 md:p-6 shadow-xl text-white relative overflow-hidden transition-all duration-300"
        style={{
          backgroundColor: 'var(--theme-secondary, #1f75ff)',
          color: '#ffffff'
        }}
      >
        {/* Decorative subtle ambient glow */}
        <div className="absolute right-0 top-0 w-96 h-96 bg-white/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/20 border border-white/30 text-white text-[11px] font-extrabold uppercase tracking-widest shadow-sm">
              <Building2 className="w-3.5 h-3.5 text-white" /> Modul Perencanaan 5 Tahunan
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-sm">
              RPJMD (Rencana Pembangunan Jangka Menengah Daerah)
            </h1>
            <p className="text-white/90 text-xs sm:text-sm font-medium leading-relaxed max-w-3xl">
              Dokumen perencanaan pembangunan daerah untuk periode 5 (lima) tahun sebagai penjabaran visi, misi, tujuan, dan sasaran kepala daerah yang selaras dengan RPJPD.
            </p>
          </div>

          {/* Context Switcher + Compact Dokumen Final (Kanan Atas) */}
          <div className="flex flex-col lg:items-end gap-2 shrink-0">
            <div className="bg-black/20 border border-white/30 rounded-xl px-3.5 py-2 flex items-center gap-2.5 shadow-sm w-full lg:w-auto justify-between">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-white shrink-0" />
                <div className="flex flex-col">
                  <span className="text-[9px] font-extrabold uppercase text-white/80 tracking-wider">Periode RPJMD</span>
                  <select
                    value={selectedPeriodeId}
                    onChange={(e) => setSelectedPeriodeId(Number(e.target.value))}
                    className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer pr-1"
                  >
                    {periodeList.map(p => (
                      <option key={p.id} value={p.id} className="bg-slate-900 text-white font-medium">
                        {p.nama_periode}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {isBapperida && (
                <button
                  type="button"
                  onClick={() => {
                    resetPeriodeForm();
                    setPeriodeModalOpen(true);
                  }}
                  title="Tambah / Kelola Periode RPJMD"
                  className="ml-1 p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 1 Kotak Kecil Dokumen Final RPJMD (2 Kotak di Dalamnya: Reguler & Perubahan) */}
            <div className="bg-white/95 dark:bg-slate-800/95 rounded-xl border border-white/60 dark:border-slate-700 p-1.5 text-slate-800 dark:text-slate-100 shadow-md w-full lg:w-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {([
                  { key: 'reguler' as const, label: 'Reguler' },
                  { key: 'perubahan' as const, label: 'Perubahan' }
                ]).map(slot => {
                  const doc = dokumenFinal[slot.key];
                  return (
                    <div
                      key={slot.key}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/60 px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-[210px]"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-black text-slate-700 dark:text-slate-200 leading-tight">
                          {slot.label}
                        </div>
                        {doc?.file_path ? (
                          <a
                            href={getFileUrl(doc.file_path)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={doc.file_name}
                            className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline truncate block max-w-[110px]"
                          >
                            {doc.file_name || 'Lihat File'}
                          </a>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic block">Belum ada</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {doc?.file_path && (
                          <a
                            href={getFileUrl(doc.file_path)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 text-indigo-600 hover:text-white bg-indigo-50 hover:bg-indigo-600 border border-indigo-200 rounded-lg transition-all"
                            title={`Buka Dokumen ${slot.label}`}
                          >
                            <Eye className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => openDokumenHistoryModal(slot.key)}
                          className="p-1 text-slate-600 hover:text-indigo-600 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-all"
                          title={`Riwayat ${slot.label}`}
                        >
                          <Clock className="w-3 h-3" />
                        </button>
                        {canUploadDokumen && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setUploadFileObj(null);
                                setUploadCatatan('');
                                setUploadModalJenis(slot.key);
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-all"
                              title={`Upload File Baru (${slot.label})`}
                            >
                              <Upload className="w-3 h-3" />
                              <span>Baru</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openLibraryPicker(slot.key)}
                              className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:text-indigo-600 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-all"
                              title={`Pilih Dari Perpustakaan (${slot.label})`}
                            >
                              <FolderOpen className="w-3 h-3" />
                              <span>Perpus</span>
                            </button>
                            {doc?.file_path && (
                              <button
                                type="button"
                                onClick={() => handleUnlinkDokumen(slot.key)}
                                className="p-1 text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded-lg transition-all"
                                title={`Lepas Kaitan (${slot.label})`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {activeTab === 'renstra' ? (
        <div className="space-y-6">
          
          {/* Status & Control Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            
            {/* Stat: Total Sub-Kegiatan */}
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-black text-xl">
                {renstraData.length}
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Sub-Kegiatan</div>
                <div className="text-base font-black">Renstra 5 Tahunan</div>
              </div>
            </div>

            {/* Stat: Total Pagu 5 Tahunan */}
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black text-sm">
                Rp
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pagu Total 5 Tahunan</div>
                <div className="text-base font-black text-emerald-600 dark:text-emerald-400">
                  Rp {totalPagu5Tahun.toLocaleString('id-ID')}
                </div>
              </div>
            </div>

            {/* Stat: Status Verifikasi & Locking */}
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-center gap-4">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center font-black ${
                verifikasi.is_locked ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600' : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600'
              }`}>
                {verifikasi.is_locked ? <Lock className="w-6 h-6" /> : <Unlock className="w-6 h-6" />}
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Status Kunci & Verifikasi</div>
                <div className="text-sm font-black capitalize flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    verifikasi.status === 'approved' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' :
                    verifikasi.status === 'submitted' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' :
                    verifikasi.status === 'revisi' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' :
                    'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                  }`}>
                    {verifikasi.status.toUpperCase()}
                  </span>
                  {verifikasi.is_locked ? '(Terkunci)' : '(Dapat Di-edit)'}
                </div>
              </div>
            </div>

            {/* Action Button Panel */}
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-center justify-end gap-2">
              {/* OPD Submit Button */}
              {!verifikasi.is_locked && (
                <button
                  onClick={() => setIsModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-2 transition-all shadow-md shadow-blue-600/30"
                >
                  <Plus className="w-4 h-4" /> Tambah Sub-Kegiatan
                </button>
              )}

              {/* Submit to Bapperida */}
              {!isBapperida && verifikasi.status !== 'submitted' && verifikasi.status !== 'approved' && (
                <button
                  onClick={handleSubmitRenstra}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 transition-all shadow-md shadow-emerald-600/20"
                >
                  <Send className="w-4 h-4" /> Ajukan ke Bapperida
                </button>
              )}

              {/* Bapperida Approval Controls */}
              {isBapperida && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleVerifyRenstra('approved', true, 'Telah disetujui Bapperida')}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" /> Disetujui & Kunci
                  </button>
                  <button
                    onClick={() => handleVerifyRenstra('revisi', false, 'Perlu perbaikan target dan pagu')}
                    className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5" /> Minta Revisi
                  </button>
                </div>
              )}
            </div>

          </div>

          {/* Search & Table Header */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari nama program, sub-kegiatan, atau kode..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={fetchRenstra}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500"
                  title="Refresh Data"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Table Matriks Target & Pagu 5 Tahunan */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[1200px]">
                <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300 font-extrabold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700">Kode & Sub-Kegiatan</th>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700">Indikator & Satuan</th>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700 text-center">Baseline ($T_0$)</th>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700 text-center">Target ($T_1 - T_5$)</th>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700 text-right">Total Pagu 5 Th (Rp)</th>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700 text-center w-12">QAF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-medium">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400 animate-pulse">
                        Memuat matriks perencanaan Renstra 5 Tahunan...
                      </td>
                    </tr>
                  ) : filteredRenstra.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        Belum ada data Sub-Kegiatan Renstra 5 Tahunan. Klik "Tambah Sub-Kegiatan" untuk menginput data baru.
                      </td>
                    </tr>
                  ) : (
                    filteredRenstra.map((item) => (
                      <tr 
                        key={item.id} 
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors group select-none sm:select-text"
                        onTouchStart={(e) => {
                          clearRpjmdLongPress();
                          const t = e.touches?.[0];
                          if (!t) return;
                          const x = t.clientX;
                          const y = t.clientY;
                          qafTouchOriginRef.current = { x, y };
                          qafLongPressTimerRef.current = setTimeout(() => {
                            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                              navigator.vibrate(15);
                            }
                            setQafAnchor({
                              top: Math.max(10, Math.min(window.innerHeight - 160, y + 8)),
                              left: Math.max(10, Math.min(window.innerWidth - 190, x - 90)),
                              item
                            });
                            clearRpjmdLongPress();
                          }, 450);
                        }}
                        onTouchMove={(e) => {
                          if (!qafTouchOriginRef.current) return;
                          const t = e.touches?.[0];
                          if (!t) return;
                          if (Math.abs(t.clientX - qafTouchOriginRef.current.x) > 10 || Math.abs(t.clientY - qafTouchOriginRef.current.y) > 10) {
                            clearRpjmdLongPress();
                          }
                        }}
                        onTouchEnd={clearRpjmdLongPress}
                        onTouchCancel={clearRpjmdLongPress}
                      >
                        {/* Kode & Sub-Kegiatan */}
                        <td className="p-3 align-top max-w-xs">
                          <div className="font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                            {item.kode_sub_kegiatan}
                          </div>
                          <div className="font-bold text-slate-800 dark:text-slate-200 leading-snug">
                            {item.nama_sub_kegiatan}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Program: {item.nama_program}
                          </div>
                        </td>

                        {/* Indikator & Satuan */}
                        <td className="p-3 align-top max-w-xs">
                          <div className="font-semibold text-slate-700 dark:text-slate-300">
                            {item.indikator || '-'}
                          </div>
                          <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                            Satuan: {item.satuan || '-'}
                          </div>
                        </td>

                        {/* Baseline T0 */}
                        <td className="p-3 align-top text-center font-mono font-bold text-slate-600 dark:text-slate-300">
                          {item.baseline_t0 || '-'}
                        </td>

                        {/* Target T1 - T5 */}
                        <td className="p-3 align-top">
                          <div className="grid grid-cols-5 gap-1 text-[10px] text-center font-mono">
                            <div className="bg-slate-100 dark:bg-slate-900 p-1 rounded">
                              <span className="text-[8px] text-slate-400 block">T1</span>
                              {item.target_t1 || '-'}
                            </div>
                            <div className="bg-slate-100 dark:bg-slate-900 p-1 rounded">
                              <span className="text-[8px] text-slate-400 block">T2</span>
                              {item.target_t2 || '-'}
                            </div>
                            <div className="bg-slate-100 dark:bg-slate-900 p-1 rounded">
                              <span className="text-[8px] text-slate-400 block">T3</span>
                              {item.target_t3 || '-'}
                            </div>
                            <div className="bg-slate-100 dark:bg-slate-900 p-1 rounded">
                              <span className="text-[8px] text-slate-400 block">T4</span>
                              {item.target_t4 || '-'}
                            </div>
                            <div className="bg-slate-100 dark:bg-slate-900 p-1 rounded">
                              <span className="text-[8px] text-slate-400 block">T5</span>
                              {item.target_t5 || '-'}
                            </div>
                          </div>
                        </td>

                        {/* Total Pagu 5 Tahunan */}
                        <td className="p-3 align-top text-right font-mono font-black text-emerald-600 dark:text-emerald-400">
                          Rp {(Number(item.pagu_total) || 0).toLocaleString('id-ID')}
                        </td>

                        {/* QAF Menu 3-Titik */}
                        <td className="p-3 align-top text-center">
                          <button
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              setQafAnchor({
                                top: rect.bottom + window.scrollY,
                                left: rect.left + window.scrollX - 180,
                                item: item
                              });
                            }}
                            className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500"
                            title="Quick Action Feature"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Tab RPJMD — Left Vertical Menu + Right Main Content Panel (ala RPJPD) */
        <div className="flex flex-col lg:flex-row items-start gap-4 w-full">
          {/* Left Vertical Navigation Sidebar */}
          <div className="w-full lg:w-64 shrink-0 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-2 shadow-sm space-y-1 lg:sticky lg:top-2">
            <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-700/70 mb-1">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">Perencanaan 5 Tahunan</span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">Menu RPJMD</span>
            </div>

            {[
              {
                id: 'hierarki' as const,
                label: 'Hierarki & Kinerja',
                desc: 'Visi, Misi, Tujuan, Sasaran, Program',
                icon: <FileText className="w-4 h-4" />
              },
              {
                id: 'matriks' as const,
                label: 'Matriks Sanding Misi',
                desc: 'Nasional, Provinsi, RPJPD, Daerah',
                icon: <BarChart3 className="w-4 h-4" />
              },
              {
                id: 'nasional' as const,
                label: 'Nasional (Asta Cita)',
                desc: 'Visi & Misi RPJMN (Acuan)',
                icon: <ShieldCheck className="w-4 h-4" />
              },
              {
                id: 'provinsi' as const,
                label: 'Provinsi (Jawa Barat)',
                desc: 'Visi & Misi RPJMD Provinsi',
                icon: <Building2 className="w-4 h-4" />
              },
              {
                id: 'rpjpd' as const,
                label: 'Acuan RPJPD (20 Th)',
                desc: 'Sasaran Pokok & Arah Kebijakan',
                icon: <BookOpen className="w-4 h-4" />
              },
              ...(isRpjmdAdmin ? [{
                id: 'hak-akses' as const,
                label: 'Hak Akses RPJMD',
                desc: 'Atur Pengelola (Tambah/Edit/Hapus)',
                icon: <Lock className="w-4 h-4" />
              }] : [])
            ].map(tab => {
              const active = rpjmdMenuTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setRpjmdMenuTab(tab.id);
                    if (tab.id === 'nasional' || tab.id === 'provinsi') {
                      const targetTingkat = tab.id === 'nasional' ? 'Nasional' : 'Provinsi';
                      setEksternalForm({
                        tingkat: targetTingkat,
                        jenis: 'Misi',
                        periode: periodeList[0] ? `${periodeList[0].tahun_awal}-${periodeList[0].tahun_akhir}` : '2025-2029',
                        kode: '',
                        judul: '',
                        keterangan: ''
                      });
                    }
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-left transition-all duration-200 whitespace-normal break-words ${
                    active
                      ? 'bg-[var(--theme-secondary,#1f75ff)] text-white shadow-md'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-700/50 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className={`p-1.5 rounded-lg shrink-0 ${active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'}`}>
                    {tab.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="leading-snug break-words">{tab.label}</div>
                    <div className={`text-[10px] normal-case font-medium mt-0.5 ${active ? 'text-white/80' : 'text-slate-400'}`}>
                      {tab.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Main Content Panel */}
          <div className="flex-1 min-w-0 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm p-5 md:p-6 min-h-[540px] w-full space-y-6">

            {/* TAB 1: HIERARKI & KINERJA */}
            {rpjmdMenuTab === 'hierarki' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-4">
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">Hierarki Visi, Misi & Kinerja RPJMD</h3>
                    <p className="text-xs text-slate-500">Penjenjangan Kinerja: Visi → Misi → Tujuan → Sasaran → Strategi → Arah Kebijakan → Program Prioritas.</p>
                  </div>
                  {isBapperida && (
                    <button 
                      onClick={() => {
                        setRpjmdModalType('visi');
                        setRpjmdForm({});
                        setRpjmdModalOpen(true);
                      }}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shrink-0"
                    >
                      <Plus className="w-4 h-4" /> Tambah Visi Daerah
                    </button>
                  )}
                </div>

                {/* Commanding Overview: Sanding Visi 3 Tingkat + KPI Strip */}
                {(() => {
                  const visiNasional = referensiEksternal.find(r => r.tingkat === 'Nasional' && r.jenis === 'Visi');
                  const visiProvinsi = referensiEksternal.find(r => r.tingkat === 'Provinsi' && r.jenis === 'Visi');
                  const allMisi = rpjmdData.flatMap(v => v.misi_list || []);
                  const allTujuan = allMisi.flatMap(m => m.tujuan_list || []);
                  const allSasaran = allTujuan.flatMap(t => t.sasaran_list || []);
                  const allProgram = allSasaran.flatMap(s => s.program_list || []);
                  const totalPagu = allSasaran.reduce((acc, s) => acc + (Number(s.pagu_total) || 0), 0);
                  const linkedRpjpd = allSasaran.filter(s => s.rpjpd_sasaran_id || s.rpjpd_indikator_id).length;
                  const linkedMakro = allSasaran.filter(s => s.data_makro_id).length;

                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                        <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">Visi Nasional (RPJMN)</div>
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-1">
                              {visiNasional ? `"${visiNasional.judul}"` : 'Bersama Indonesia Maju, Menuju Indonesia Emas 2045'}
                            </div>
                          </div>
                          {isBapperida && (
                            <button
                              type="button"
                              onClick={() => {
                                if (visiNasional) setEksternalForm({ ...visiNasional });
                                setRpjmdMenuTab('nasional');
                              }}
                              className="p-1 rounded-lg text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/40 shrink-0"
                              title="Kelola Visi & Misi Nasional"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/50 dark:bg-sky-950/20 flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-400">Visi Provinsi Jawa Barat</div>
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-1">
                              {visiProvinsi ? `"${visiProvinsi.judul}"` : 'Jabar Istimewa, Lembur Diurus, Kota Ditata'}
                            </div>
                          </div>
                          {isBapperida && (
                            <button
                              type="button"
                              onClick={() => {
                                if (visiProvinsi) setEksternalForm({ ...visiProvinsi });
                                setRpjmdMenuTab('provinsi');
                              }}
                              className="p-1 rounded-lg text-sky-700 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-900/40 shrink-0"
                              title="Kelola Visi & Misi Provinsi"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/25">
                          <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Visi Daerah (RPJMD Aktif)</div>
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-1">
                            {rpjmdData[0]?.visi ? `"${rpjmdData[0].visi}"` : <span className="text-slate-400 italic">Belum diisi</span>}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">Misi</div>
                          <div className="text-base font-black text-slate-800 dark:text-slate-100">{allMisi.length}</div>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">Tujuan</div>
                          <div className="text-base font-black text-slate-800 dark:text-slate-100">{allTujuan.length}</div>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">Sasaran</div>
                          <div className="text-base font-black text-slate-800 dark:text-slate-100">{allSasaran.length}</div>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50">
                          <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Terkait RPJPD / Makro</div>
                          <div className="text-base font-black text-emerald-700 dark:text-emerald-300">{linkedRpjpd} / {linkedMakro}</div>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">Program Prioritas</div>
                          <div className="text-base font-black text-indigo-600 dark:text-indigo-400">{allProgram.length}</div>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">Total Pagu 5 Th</div>
                          <div className="text-sm font-black text-emerald-600 dark:text-emerald-400 truncate">
                            Rp {totalPagu.toLocaleString('id-ID')}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {loading && rpjmdData.length === 0 ? (
                  <div className="p-8 space-y-4 animate-pulse">
                    <div className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-700/40" />
                    <div className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-700/40" />
                  </div>
                ) : rpjmdData.length === 0 ? (
                  <div className="p-12 text-center text-slate-400">
                    Belum ada data Visi & Misi RPJMD untuk periode yang dipilih. Klik "Tambah Visi Daerah" untuk menginput.
                  </div>
                ) : (
            rpjmdData.map((visi) => (
              <div key={visi.id} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4 bg-slate-50/50 dark:bg-slate-900/30">
                
                {/* Visi Header */}
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 tracking-wider">
                      VISI KEPALA DAERAH
                    </div>
                    <div className="text-base font-black text-slate-800 dark:text-slate-100">
                      "{visi.visi}"
                    </div>
                  </div>
                  {isBapperida && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button 
                        onClick={() => {
                          setRpjmdModalType('misi');
                          setRpjmdForm({ visi_id: visi.id });
                          setRpjmdModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold text-xs flex items-center gap-1 hover:bg-indigo-100"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tambah Misi
                      </button>
                      <button
                        onClick={() => {
                          setRpjmdModalType('visi');
                          setRpjmdForm({ id: visi.id, visi: visi.visi });
                          setRpjmdModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                        title="Edit Visi"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteRPJMDItem('visi', visi.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Hapus Visi"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Misi List */}
                <div className="space-y-4 pl-4 border-l-2 border-indigo-500">
                  {visi.misi_list.map((misi) => (
                    <div key={misi.id} className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="font-bold text-xs text-slate-800 dark:text-slate-200">
                            <span className="text-indigo-600 dark:text-indigo-400 mr-2">MISI {misi.kode_misi}:</span>
                            {misi.misi}
                          </div>
                          {((misi.rpjpd_misi_links && misi.rpjpd_misi_links.length > 0) || (misi.eksternal_links && misi.eksternal_links.length > 0)) && (() => {
                            const rpjpdLinks = misi.rpjpd_misi_links || [];
                            const nasLinks = (misi.eksternal_links || []).filter(e => e.tingkat === 'Nasional');
                            const provLinks = (misi.eksternal_links || []).filter(e => e.tingkat === 'Provinsi');
                            return (
                              <div className="relative group inline-flex flex-wrap items-center gap-1.5">
                                {rpjpdLinks.length > 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-bold cursor-help">
                                    <BookOpen className="w-3 h-3" /> {rpjpdLinks.length}
                                  </span>
                                )}
                                {nasLinks.length > 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-[11px] font-bold cursor-help">
                                    <ShieldCheck className="w-3 h-3" /> {nasLinks.length}
                                  </span>
                                )}
                                {provLinks.length > 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 text-[11px] font-bold cursor-help">
                                    <Building2 className="w-3 h-3" /> {provLinks.length}
                                  </span>
                                )}

                                {/* Hover Popover Detail Keselarasan */}
                                <div className="hidden group-hover:block absolute left-0 top-full mt-1.5 z-50 w-[440px] max-w-[85vw] p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-2.5 text-xs">
                                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                                    Keselarasan Misi {misi.kode_misi}
                                  </div>
                                  {rpjpdLinks.length > 0 && (
                                    <div className="space-y-1">
                                      <div className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 uppercase">Misi RPJPD</div>
                                      {rpjpdLinks.map(rm => (
                                        <div key={`tip-rpjpd-${rm.id}`} className="text-slate-700 dark:text-slate-200 leading-snug">
                                          • <strong>Misi {rm.kode_misi}:</strong> {rm.misi}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {nasLinks.length > 0 && (
                                    <div className="space-y-1">
                                      <div className="text-[10px] font-extrabold text-amber-600 dark:text-amber-400 uppercase">Misi Nasional (Asta Cita)</div>
                                      {nasLinks.map(n => (
                                        <div key={`tip-nas-${n.id}`} className="text-slate-700 dark:text-slate-200 leading-snug">
                                          • <strong>Asta Cita {n.kode}:</strong> {n.judul}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {provLinks.length > 0 && (
                                    <div className="space-y-1">
                                      <div className="text-[10px] font-extrabold text-sky-600 dark:text-sky-400 uppercase">Misi Provinsi Jawa Barat</div>
                                      {provLinks.map(p => (
                                        <div key={`tip-prov-${p.id}`} className="text-slate-700 dark:text-slate-200 leading-snug">
                                          • <strong>Misi {p.kode}:</strong> {p.judul}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                        {isBapperida && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button 
                              onClick={() => {
                                setRpjmdModalType('tujuan');
                                setRpjmdForm({ misi_id: misi.id });
                                setRpjmdModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-bold text-[10px] flex items-center gap-1 hover:bg-emerald-100"
                            >
                              <Plus className="w-3 h-3" /> Tambah Tujuan
                            </button>
                            <button
                              onClick={() => {
                                setRpjmdModalType('misi');
                                setRpjmdForm({
                                  id: misi.id,
                                  visi_id: visi.id,
                                  kode_misi: misi.kode_misi,
                                  misi: misi.misi,
                                  rpjpd_misi_ids: (misi.rpjpd_misi_links || []).map(l => l.id),
                                  eksternal_ref_ids: (misi.eksternal_links || []).map(l => l.id)
                                });
                                setRpjmdModalOpen(true);
                              }}
                              className="p-1 rounded text-indigo-500 hover:bg-indigo-50"
                              title="Edit Misi"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              onClick={() => handleDeleteRPJMDItem('misi', misi.id)}
                              className="p-1 rounded text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Tujuan & Sasaran List */}
                      {misi.tujuan_list.map((tujuan) => (
                        <div key={tujuan.id} className="pl-4 space-y-2 border-l border-slate-200 dark:border-slate-700">
                          <div className="flex items-start justify-between gap-4 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <div>
                              <span className="text-emerald-600 dark:text-emerald-400 mr-2">TUJUAN {tujuan.kode_tujuan}:</span>
                              {tujuan.tujuan} <span className="text-slate-400 font-normal">(Indikator: {tujuan.indikator || '-'}{tujuan.satuan ? ` [${tujuan.satuan}]` : ''})</span>
                            </div>
                            {isBapperida && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button 
                                  onClick={() => {
                                    setRpjmdModalType('sasaran');
                                    setRpjmdForm({ tujuan_id: tujuan.id, polaritas: 'Positif' });
                                    setRpjmdModalOpen(true);
                                  }}
                                  className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 font-bold text-[10px] flex items-center gap-1 hover:bg-sky-100"
                                >
                                  <Plus className="w-3 h-3" /> Tambah Sasaran
                                </button>
                                <button
                                  onClick={() => {
                                    setRpjmdModalType('tujuan');
                                    setRpjmdForm({
                                      id: tujuan.id,
                                      misi_id: misi.id,
                                      kode_tujuan: tujuan.kode_tujuan,
                                      tujuan: tujuan.tujuan,
                                      indikator: tujuan.indikator,
                                      satuan: tujuan.satuan
                                    });
                                    setRpjmdModalOpen(true);
                                  }}
                                  className="p-1 rounded text-indigo-500 hover:bg-indigo-50"
                                  title="Edit Tujuan"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button 
                                  onClick={() => handleDeleteRPJMDItem('tujuan', tujuan.id)}
                                  className="p-1 rounded text-rose-500 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Sasaran RPJMD */}
                          {tujuan.sasaran_list.map((sasaran) => (
                            <div key={sasaran.id} className="pl-3 p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/70 dark:border-slate-700/60 text-[11px] space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="space-y-1.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <ChevronRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                    <span className="font-bold text-indigo-600 dark:text-indigo-400">SASARAN {sasaran.kode_sasaran}:</span>
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">{sasaran.sasaran}</span>
                                  </div>
                                  <div className="pl-5 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                                    <span>Indikator: <strong className="text-slate-700 dark:text-slate-300">{sasaran.indikator || '-'}</strong> ({sasaran.satuan || '-'})</span>
                                    <span className={`px-1.5 py-0.5 rounded font-bold ${sasaran.polaritas === 'Negatif' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' : 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'}`}>
                                      Polaritas: {sasaran.polaritas || 'Positif'}
                                    </span>
                                    <span>T0: <strong>{sasaran.baseline_t0 || '-'}</strong></span>
                                    <span>T1–T5: <strong>{[sasaran.target_t1, sasaran.target_t2, sasaran.target_t3, sasaran.target_t4, sasaran.target_t5].map(v => v || '-').join(' / ')}</strong></span>
                                    <span>Akhir: <strong className="text-indigo-600 dark:text-indigo-400">{sasaran.target_akhir || '-'}</strong></span>
                                    {Number(sasaran.pagu_total) > 0 && (
                                      <span>Pagu 5 Th: <strong className="text-emerald-600">Rp {Number(sasaran.pagu_total).toLocaleString('id-ID')}</strong></span>
                                    )}
                                  </div>
                                  <div className="pl-5 flex flex-wrap gap-1.5">
                                    {sasaran.rpjpd_sasaran_pokok && (
                                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold border border-emerald-300/40">
                                        🎯 RPJPD: {sasaran.rpjpd_kode_sasaran || ''} - {sasaran.rpjpd_sasaran_pokok}
                                      </span>
                                    )}
                                    {sasaran.rpjpd_indikator_nama && (
                                      <span className="px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-[9px] font-extrabold border border-teal-300/40">
                                        📈 Indikator RPJPD: {sasaran.rpjpd_indikator_nama}
                                      </span>
                                    )}
                                    {sasaran.data_makro_nama && (
                                      <span className="px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 text-[9px] font-extrabold border border-violet-300/40">
                                        📊 Data Makro: {sasaran.data_makro_nama}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                {isBapperida && (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      onClick={() => {
                                        setRpjmdModalType('strategi');
                                        setRpjmdForm({ sasaran_id: sasaran.id });
                                        setRpjmdModalOpen(true);
                                      }}
                                      className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-bold text-[10px] hover:bg-amber-100"
                                    >
                                      + Strategi
                                    </button>
                                    <button
                                      onClick={() => {
                                        setRpjmdModalType('program');
                                        setRpjmdForm({ sasaran_id: sasaran.id });
                                        setRpjmdModalOpen(true);
                                      }}
                                      className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold text-[10px] hover:bg-indigo-100"
                                    >
                                      + Program
                                    </button>
                                    <button
                                      onClick={() => {
                                        setRpjmdModalType('sasaran');
                                        setRpjmdForm({ ...sasaran, tujuan_id: tujuan.id });
                                        setRpjmdModalOpen(true);
                                      }}
                                      className="p-1 text-indigo-500 hover:bg-indigo-100 rounded"
                                      title="Edit Sasaran"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => handleDeleteRPJMDItem('sasaran', sasaran.id)}
                                      className="p-1 text-rose-500 hover:bg-rose-100 rounded"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Strategi & Arah Kebijakan */}
                              {sasaran.strategi_list && sasaran.strategi_list.length > 0 && (
                                <div className="pl-5 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60 space-y-1.5">
                                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">Strategi & Arah Kebijakan</div>
                                  {sasaran.strategi_list.map((st) => (
                                    <div key={st.id} className="pl-2.5 border-l-2 border-amber-400/60 space-y-1">
                                      <div className="flex items-center justify-between gap-2 text-[11px]">
                                        <div>
                                          <span className="font-bold text-amber-700 dark:text-amber-300 mr-1.5">{st.kode_strategi}:</span>
                                          <span className="text-slate-700 dark:text-slate-200">{st.strategi}</span>
                                        </div>
                                        {isBapperida && (
                                          <div className="flex items-center gap-1 shrink-0">
                                            <button
                                              onClick={() => {
                                                setRpjmdModalType('arah-kebijakan');
                                                setRpjmdForm({ strategi_id: st.id });
                                                setRpjmdModalOpen(true);
                                              }}
                                              className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-bold text-[9px] hover:bg-teal-100"
                                            >
                                              + Arah Kebijakan
                                            </button>
                                            <button
                                              onClick={() => {
                                                setRpjmdModalType('strategi');
                                                setRpjmdForm({ ...st, sasaran_id: sasaran.id });
                                                setRpjmdModalOpen(true);
                                              }}
                                              className="p-0.5 text-indigo-500 hover:bg-indigo-50 rounded"
                                            >
                                              <Edit2 className="w-3 h-3" />
                                            </button>
                                            <button
                                              onClick={() => handleDeleteRPJMDItem('strategi', st.id)}
                                              className="p-0.5 text-rose-500 hover:bg-rose-50 rounded"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                      {st.arah_kebijakan_list && st.arah_kebijakan_list.length > 0 && (
                                        <div className="pl-3 space-y-0.5">
                                          {st.arah_kebijakan_list.map((ak) => (
                                            <div key={ak.id} className="flex items-center justify-between gap-2 text-[10px] text-slate-600 dark:text-slate-400">
                                              <div>
                                                <span className="font-bold text-teal-600 dark:text-teal-400 mr-1.5">↳ {ak.kode_arah_kebijakan}:</span>
                                                <span>{ak.arah_kebijakan}</span>
                                              </div>
                                              {isBapperida && (
                                                <div className="flex items-center gap-1 shrink-0">
                                                  <button
                                                    onClick={() => {
                                                      setRpjmdModalType('arah-kebijakan');
                                                      setRpjmdForm({ ...ak, strategi_id: st.id });
                                                      setRpjmdModalOpen(true);
                                                    }}
                                                    className="p-0.5 text-indigo-500 hover:bg-indigo-50 rounded"
                                                  >
                                                    <Edit2 className="w-2.5 h-2.5" />
                                                  </button>
                                                  <button
                                                    onClick={() => handleDeleteRPJMDItem('arah_kebijakan', ak.id)}
                                                    className="p-0.5 text-rose-500 hover:bg-rose-50 rounded"
                                                  >
                                                    <Trash2 className="w-2.5 h-2.5" />
                                                  </button>
                                                </div>
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Program Prioritas RPJMD */}
                              {sasaran.program_list && sasaran.program_list.length > 0 && (
                                <div className="pl-5 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60 space-y-1">
                                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Program Prioritas Daerah</div>
                                  <div className="space-y-1">
                                    {sasaran.program_list.map((prog) => (
                                      <div key={prog.id} className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60 text-[10px]">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{prog.kode_program}</span>
                                          <span className="font-semibold text-slate-800 dark:text-slate-100">{prog.nama_program}</span>
                                          {(prog.instansi_singkatan || prog.instansi_nama) && (
                                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold">
                                              OPD: {prog.instansi_singkatan || prog.instansi_nama}
                                            </span>
                                          )}
                                          {Number(prog.pagu_total) > 0 && (
                                            <span className="text-emerald-600 font-bold">Rp {Number(prog.pagu_total).toLocaleString('id-ID')}</span>
                                          )}
                                        </div>
                                        {isBapperida && (
                                          <div className="flex items-center gap-1 shrink-0">
                                            <button
                                              onClick={() => {
                                                setRpjmdModalType('program');
                                                setRpjmdForm({ ...prog, sasaran_id: sasaran.id });
                                                setRpjmdModalOpen(true);
                                              }}
                                              className="p-0.5 text-indigo-500 hover:bg-indigo-50 rounded"
                                            >
                                              <Edit2 className="w-3 h-3" />
                                            </button>
                                            <button
                                              onClick={() => handleDeleteRPJMDItem('program', prog.id)}
                                              className="p-0.5 text-rose-500 hover:bg-rose-50 rounded"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ))}
                  </div>
                </div>
              ))
            )}
              </div>
            )}

            {/* TAB 2: MATRIKS SANDING MISI (TABEL 3.2) */}
            {rpjmdMenuTab === 'matriks' && (
              <div className="space-y-4">
                <div className="border-b border-slate-200 dark:border-slate-700 pb-3">
                  <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">Matriks Sanding Misi (Tabel 3.2)</h3>
                  <p className="text-xs text-slate-500">Persandingan langsung antara Misi Daerah (RPJMD), Misi Nasional (Asta Cita), Misi Provinsi Jawa Barat, dan Misi RPJPD.</p>
                </div>

                {loading && rpjmdData.length === 0 ? (
                  <div className="p-8 space-y-4 animate-pulse">
                    <div className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-700/40" />
                    <div className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-700/40" />
                  </div>
                ) : rpjmdData.length === 0 ? (
                  <div className="p-12 text-center text-slate-400">Belum ada data Visi & Misi RPJMD untuk periode yang dipilih.</div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300 uppercase text-[10px] tracking-wider">
                          <th className="p-3 border-b border-slate-200 dark:border-slate-700 w-1/4">Misi Daerah (RPJMD)</th>
                          <th className="p-3 border-b border-slate-200 dark:border-slate-700 w-1/4">Selaras Misi Nasional (Asta Cita)</th>
                          <th className="p-3 border-b border-slate-200 dark:border-slate-700 w-1/4">Selaras Misi Provinsi (Jabar)</th>
                          <th className="p-3 border-b border-slate-200 dark:border-slate-700">Selaras Misi RPJPD & Cakupan</th>
                          <th className="p-3 border-b border-slate-200 dark:border-slate-700 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                        {rpjmdData.flatMap(visi =>
                          visi.misi_list.map(misi => {
                            const nasLinks = (misi.eksternal_links || []).filter(l => l.tingkat === 'Nasional');
                            const provLinks = (misi.eksternal_links || []).filter(l => l.tingkat === 'Provinsi');
                            const tujuanCount = (misi.tujuan_list || []).length;
                            const sasaranCount = (misi.tujuan_list || []).reduce((a, t) => a + (t.sasaran_list || []).length, 0);
                            const programCount = (misi.tujuan_list || []).reduce(
                              (a, t) => a + (t.sasaran_list || []).reduce((b, s) => b + (s.program_list || []).length, 0),
                              0
                            );
                            return (
                              <tr key={misi.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 align-top">
                                <td className="p-3">
                                  <div className="font-black text-indigo-600 dark:text-indigo-400">MISI {misi.kode_misi}</div>
                                  <div className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">{misi.misi}</div>
                                </td>
                                <td className="p-3 space-y-1">
                                  {nasLinks.length === 0 ? (
                                    <span className="text-slate-400 italic">Belum ditautkan</span>
                                  ) : (
                                    nasLinks.map(n => (
                                      <div key={n.id} className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 text-[11px]">
                                        <strong className="text-amber-700 dark:text-amber-300">Asta Cita {n.kode}:</strong> {n.judul}
                                      </div>
                                    ))
                                  )}
                                </td>
                                <td className="p-3 space-y-1">
                                  {provLinks.length === 0 ? (
                                    <span className="text-slate-400 italic">Belum ditautkan</span>
                                  ) : (
                                    provLinks.map(p => (
                                      <div key={p.id} className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/50 text-[11px]">
                                        <strong className="text-sky-700 dark:text-sky-300">Misi {p.kode} Jabar:</strong> {p.judul}
                                      </div>
                                    ))
                                  )}
                                </td>
                                <td className="p-3 space-y-1.5">
                                  {(misi.rpjpd_misi_links || []).length === 0 ? (
                                    <div className="text-slate-400 italic">RPJPD belum ditautkan</div>
                                  ) : (
                                    (misi.rpjpd_misi_links || []).map(rm => (
                                      <div key={rm.id} className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 text-[11px]">
                                        <strong className="text-emerald-700 dark:text-emerald-300">RPJPD Misi {rm.kode_misi}:</strong> {rm.misi}
                                      </div>
                                    ))
                                  )}
                                  <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-bold text-slate-500">
                                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700">{tujuanCount} Tujuan</span>
                                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700">{sasaranCount} Sasaran</span>
                                    <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300">{programCount} Program</span>
                                  </div>
                                </td>
                                <td className="p-3 text-right">
                                  {isBapperida && (
                                    <button
                                      onClick={() => {
                                        setRpjmdModalType('misi');
                                        setRpjmdForm({
                                          id: misi.id,
                                          visi_id: visi.id,
                                          kode_misi: misi.kode_misi,
                                          misi: misi.misi,
                                          rpjpd_misi_ids: (misi.rpjpd_misi_links || []).map(l => l.id),
                                          eksternal_ref_ids: (misi.eksternal_links || []).map(l => l.id)
                                        });
                                        setRpjmdModalOpen(true);
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold text-[11px] hover:bg-indigo-100"
                                    >
                                      Edit Sanding
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3 & 4: NASIONAL (ASTA CITA) & PROVINSI (JAWA BARAT) FULL WORKSPACE */}
            {(rpjmdMenuTab === 'nasional' || rpjmdMenuTab === 'provinsi') && (() => {
              const activeTingkat: 'Nasional' | 'Provinsi' = rpjmdMenuTab === 'nasional' ? 'Nasional' : 'Provinsi';
              const isNas = activeTingkat === 'Nasional';
              const items = referensiEksternal
                .filter(r => r.tingkat === activeTingkat)
                .filter(r => {
                  if (!eksternalSearch.trim()) return true;
                  const q = eksternalSearch.toLowerCase();
                  return (
                    r.judul.toLowerCase().includes(q) ||
                    (r.kode || '').toLowerCase().includes(q) ||
                    (r.keterangan || '').toLowerCase().includes(q)
                  );
                });

              return (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-4">
                    <div>
                      <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">
                        {isNas ? 'Visi & Misi Nasional (RPJMN / Asta Cita)' : 'Visi & Misi Provinsi Jawa Barat'}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {isNas
                          ? 'Kelola acuan Visi Indonesia Emas & 8 Misi Asta Cita sebagai pedoman penyelarasan daerah.'
                          : 'Kelola acuan Visi & Misi RPJMD Provinsi Jawa Barat sebagai rujukan sinergi pembangunan.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                        isNas
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                          : 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                      }`}>
                        Total: {referensiEksternal.filter(r => r.tingkat === activeTingkat).length} Item
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Daftar Kiri */}
                    <div className="lg:col-span-7 space-y-3">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder={`Cari Visi / Misi ${activeTingkat}...`}
                          value={eksternalSearch}
                          onChange={e => setEksternalSearch(e.target.value)}
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                        />
                      </div>

                      <div className="space-y-2.5">
                        {items.length === 0 ? (
                          <div className="p-8 text-center text-slate-400 text-sm border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                            Tidak ada data referensi {activeTingkat}.
                          </div>
                        ) : (
                          items.map(r => (
                            <div
                              key={r.id}
                              className={`flex items-start justify-between gap-3 p-4 rounded-xl border transition ${
                                eksternalForm.id === r.id
                                  ? 'border-indigo-400 bg-indigo-50/70 dark:border-indigo-600 dark:bg-indigo-950/35 shadow-sm'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-600'
                              }`}
                            >
                              <div className="min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                    r.jenis === 'Visi'
                                      ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
                                      : isNas
                                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                      : 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                                  }`}>
                                    {r.jenis}{r.kode ? ` ${r.kode}` : ''}
                                  </span>
                                  {r.periode && <span className="text-xs font-medium text-slate-400">{r.periode}</span>}
                                  {r.keterangan && <span className="text-xs text-slate-500 dark:text-slate-400">• {r.keterangan}</span>}
                                </div>
                                <div className="font-semibold text-sm text-slate-800 dark:text-slate-100 leading-relaxed">{r.judul}</div>
                              </div>
                              {isBapperida && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setEksternalForm({ ...r })}
                                    className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-100 dark:hover:bg-indigo-900/30"
                                    title="Edit"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEksternal(r.id)}
                                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/30"
                                    title="Hapus"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Form Kanan */}
                    {isBapperida && (
                      <div className="lg:col-span-5 lg:sticky lg:top-4">
                        <form
                          onSubmit={handleSaveEksternal}
                          className={`p-5 rounded-2xl border space-y-4 text-sm ${
                            isNas
                              ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/30 dark:bg-amber-950/15'
                              : 'border-sky-200 dark:border-sky-800/60 bg-sky-50/30 dark:bg-sky-950/15'
                          }`}
                        >
                          <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-slate-700/60">
                            <span className={`font-black text-base ${isNas ? 'text-amber-700 dark:text-amber-300' : 'text-sky-700 dark:text-sky-300'}`}>
                              {eksternalForm.id ? `Edit ${activeTingkat}` : `Tambah Visi/Misi ${activeTingkat}`}
                            </span>
                            {eksternalForm.id && (
                              <button
                                type="button"
                                onClick={() => setEksternalForm({
                                  tingkat: activeTingkat,
                                  jenis: 'Misi',
                                  periode: periodeList[0] ? `${periodeList[0].tahun_awal}-${periodeList[0].tahun_akhir}` : '2025-2029',
                                  kode: '',
                                  judul: '',
                                  keterangan: ''
                                })}
                                className="text-xs font-bold text-indigo-600 hover:underline"
                              >
                                + Mode Tambah Baru
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Jenis</label>
                              <select
                                value={eksternalForm.jenis || 'Misi'}
                                onChange={e => setEksternalForm({ ...eksternalForm, tingkat: activeTingkat, jenis: e.target.value as 'Visi' | 'Misi' })}
                                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                              >
                                <option value="Visi">Visi</option>
                                <option value="Misi">Misi</option>
                              </select>
                            </div>
                            <div>
                              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Periode</label>
                              <select
                                value={eksternalForm.periode || (periodeList[0] ? `${periodeList[0].tahun_awal}-${periodeList[0].tahun_akhir}` : '2025-2029')}
                                onChange={e => setEksternalForm({ ...eksternalForm, tingkat: activeTingkat, periode: e.target.value })}
                                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                              >
                                {periodeList.map(p => {
                                  const val = `${p.tahun_awal}-${p.tahun_akhir}`;
                                  return (
                                    <option key={p.id} value={val}>
                                      {p.tahun_awal} – {p.tahun_akhir}
                                    </option>
                                  );
                                })}
                                {eksternalForm.periode && !periodeList.some(p => `${p.tahun_awal}-${p.tahun_akhir}` === eksternalForm.periode) && (
                                  <option value={eksternalForm.periode}>{eksternalForm.periode}</option>
                                )}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Nomor / Kode</label>
                              <input
                                type="text"
                                placeholder="1 / VN / VP"
                                value={eksternalForm.kode || ''}
                                onChange={e => setEksternalForm({ ...eksternalForm, tingkat: activeTingkat, kode: e.target.value })}
                                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <div>
                              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Keterangan (Opsional)</label>
                              <input
                                type="text"
                                placeholder={isNas ? 'Asta Cita 1' : 'Misi 1 Jabar'}
                                value={eksternalForm.keterangan || ''}
                                onChange={e => setEksternalForm({ ...eksternalForm, tingkat: activeTingkat, keterangan: e.target.value })}
                                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Rumusan Visi / Misi</label>
                            <textarea
                              required
                              rows={5}
                              placeholder="Masukkan rumusan Visi atau Misi..."
                              value={eksternalForm.judul || ''}
                              onChange={e => setEksternalForm({ ...eksternalForm, tingkat: activeTingkat, judul: e.target.value })}
                              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 leading-relaxed"
                            />
                          </div>

                          <div className="flex justify-end gap-2 pt-2">
                            <button
                              type="submit"
                              className={`px-5 py-2.5 rounded-xl text-white font-bold flex items-center gap-1.5 shadow-md ${
                                isNas ? 'bg-amber-600 hover:bg-amber-700' : 'bg-sky-600 hover:bg-sky-700'
                              }`}
                            >
                              <Save className="w-4 h-4" />
                              {eksternalForm.id ? 'Simpan Perubahan' : 'Tambah Referensi'}
                            </button>
                          </div>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* TAB 5: ACUAN RPJPD (20 TAHUN) */}
            {rpjmdMenuTab === 'rpjpd' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-4">
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">Acuan RPJPD 20 Tahun (2025–2045)</h3>
                    <p className="text-xs text-slate-500">Daftar Sasaran Pokok, Indikator Utama (4 Tahapan), dan Arah Kebijakan RPJPD sebagai pedoman penyusunan RPJMD.</p>
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari Sasaran Pokok / Arah Kebijakan..."
                      value={rpjpdSearch}
                      onChange={e => setRpjpdSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>

                {rpjpdSasaranList.length === 0 ? (
                  <div className="p-12 text-center text-slate-400 text-sm">
                    Belum ada data Sasaran Pokok RPJPD 20-Tahunan yang terdaftar.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {rpjpdSasaranList
                      .filter(item => {
                        if (!rpjpdSearch.trim()) return true;
                        const q = rpjpdSearch.toLowerCase();
                        return (
                          (item.sasaran_pokok || '').toLowerCase().includes(q) ||
                          (item.kode_sasaran || '').toLowerCase().includes(q)
                        );
                      })
                      .map((item, index) => {
                        const relIndikators = rpjpdIndikatorList.filter(ind => Number(ind.sasaran_pokok_id) === Number(item.id));
                        return (
                          <div key={item.id || index} className="p-4 bg-slate-50/70 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-extrabold text-xs">
                              <ChevronRight className="w-4 h-4 shrink-0" />
                              <span>Sasaran Pokok RPJPD {item.kode_sasaran || `#${index + 1}`}</span>
                            </div>
                            <div className="pl-6 font-bold text-slate-800 dark:text-slate-100 text-sm">
                              {item.sasaran_pokok}
                            </div>

                            {relIndikators.length > 0 && (
                              <div className="pl-6 pt-1 space-y-1.5">
                                <div className="text-[10px] font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider">Indikator & Target 4 Tahapan:</div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {relIndikators.map((ind: any) => (
                                    <div key={ind.id} className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-teal-200/70 dark:border-teal-800/50 text-xs space-y-1">
                                      <div className="font-bold text-slate-800 dark:text-slate-100">{ind.nama_indikator}</div>
                                      <div className="text-[11px] text-slate-500">
                                        T1: <strong>{ind.target_tahap_1 ?? '-'}</strong> • T2: <strong>{ind.target_tahap_2 ?? '-'}</strong> • T3: <strong>{ind.target_tahap_3 ?? '-'}</strong> • T4: <strong>{ind.target_tahap_4 ?? '-'}</strong>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {item.arah_kebijakan_list && item.arah_kebijakan_list.length > 0 && (
                              <div className="pl-6 pt-1 space-y-1">
                                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Arah Kebijakan Tahapan:</div>
                                <div className="space-y-1">
                                  {item.arah_kebijakan_list.map((ak: any) => (
                                    <div key={ak.id} className="text-xs text-slate-600 dark:text-slate-300">
                                      • <strong className="text-slate-800 dark:text-slate-100">{ak.kode_arah_kebijakan}:</strong> {ak.arah_kebijakan}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 6: HAK AKSES RPJMD (KHUSUS ADMIN) */}
            {rpjmdMenuTab === 'hak-akses' && isRpjmdAdmin && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-4">
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">Pengaturan Hak Akses Kelola RPJMD</h3>
                    <p className="text-xs text-slate-500">Tetapkan pegawai yang berwenang <strong>Mengelola Konten RPJMD</strong> dan/atau <strong>Mengunggah Dokumen Final RPJMD (Reguler & Perubahan)</strong>.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveOtoritas}
                    disabled={savingOtoritas}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-2 shadow-md shrink-0"
                  >
                    <Save className="w-4 h-4" />
                    {savingOtoritas ? 'Menyimpan...' : `Simpan Hak Akses (${Object.values(otoritasMap).filter(v => v.can_edit_konten || v.can_upload_dokumen).length} pegawai)`}
                  </button>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>Super Admin</strong> dan <strong>Admin Bapperida</strong> secara otomatis memiliki akses penuh (Kelola Konten + Upload Dokumen Final) tanpa perlu dicentang dalam daftar di bawah. Pegawai lain (termasuk Admin Instansi OPD) hanya dapat melihat (<em>read-only</em>) kecuali diberi izin di sini.
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari nama pegawai, NIP, jabatan, atau instansi..."
                      value={otoritasSearch}
                      onChange={e => setOtoritasSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <div className="text-xs font-bold text-slate-500 shrink-0">
                    {Object.values(otoritasMap).filter(v => v.can_edit_konten || v.can_upload_dokumen).length} pegawai diberi akses
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[55vh] overflow-y-auto pr-1">
                  {pegawaiList
                    .filter(p => {
                      if (!otoritasSearch.trim()) return true;
                      const q = otoritasSearch.toLowerCase();
                      return (
                        (p.nama_lengkap || '').toLowerCase().includes(q) ||
                        (p.nip || '').toLowerCase().includes(q) ||
                        (p.jabatan_nama || p.jabatan || '').toLowerCase().includes(q) ||
                        (p.instansi_nama || p.instansi || '').toLowerCase().includes(q)
                      );
                    })
                    .map(p => {
                      const pid = Number(p.id);
                      const perm = otoritasMap[pid] || { can_edit_konten: false, can_upload_dokumen: false };
                      const hasAny = perm.can_edit_konten || perm.can_upload_dokumen;
                      return (
                        <div
                          key={pid}
                          className={`p-3.5 rounded-xl border transition space-y-2.5 ${
                            hasAny
                              ? 'border-indigo-400 bg-indigo-50/70 dark:border-indigo-600 dark:bg-indigo-950/35 shadow-sm'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
                              {p.nama_lengkap || 'Tanpa Nama'}
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {p.jabatan_nama || p.jabatan || '-'} • {p.instansi_singkatan || p.instansi_nama || p.instansi || '-'}
                            </div>
                            {p.nip && <div className="text-[11px] text-slate-400 font-mono">NIP: {p.nip}</div>}
                          </div>
                          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 text-xs">
                            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
                              <input
                                type="checkbox"
                                checked={perm.can_edit_konten}
                                onChange={e => setOtoritasMap({
                                  ...otoritasMap,
                                  [pid]: { ...perm, can_edit_konten: e.target.checked }
                                })}
                                className="rounded border-indigo-400"
                              />
                              Kelola Konten RPJMD
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer font-semibold text-amber-700 dark:text-amber-300">
                              <input
                                type="checkbox"
                                checked={perm.can_upload_dokumen}
                                onChange={e => setOtoritasMap({
                                  ...otoritasMap,
                                  [pid]: { ...perm, can_upload_dokumen: e.target.checked }
                                })}
                                className="rounded border-amber-400"
                              />
                              Upload Dokumen Final
                            </label>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {/* Modal Input/Edit Sub-Kegiatan Renstra */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-black text-base">Form Sub-Kegiatan Renstra 5 Tahunan</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            
            <form onSubmit={handleSaveSubKegiatan} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              {/* Cascading: Dukungan Sasaran RPJMD */}
              <div>
                <label className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 mb-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Penyelarasan / Cascading ke Sasaran RPJMD Daerah
                </label>
                <select
                  value={editingItem.renstra_sasaran_id || ''}
                  onChange={e => setEditingItem({ ...editingItem, renstra_sasaran_id: e.target.value ? Number(e.target.value) : null })}
                  className="w-full p-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/40 text-slate-800 dark:text-slate-100 font-medium"
                >
                  <option value="">-- Pilih Sasaran Strategis RPJMD (Penyelarasan Kinerja Daerah) --</option>
                  {allRpjmdSasaranList.map(s => (
                    <option key={s.id} value={s.id}>
                      Sasaran RPJMD {s.kode_sasaran}: {s.sasaran}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-500">Kode Program</label>
                  <input
                    type="text"
                    required
                    placeholder="1.01.01"
                    value={editingItem.kode_program || ''}
                    onChange={e => setEditingItem({ ...editingItem, kode_program: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500">Nama Program</label>
                  <input
                    type="text"
                    required
                    placeholder="Program Pelayanan Kesehatan"
                    value={editingItem.nama_program || ''}
                    onChange={e => setEditingItem({ ...editingItem, nama_program: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-500">Kode Sub-Kegiatan</label>
                  <input
                    type="text"
                    required
                    placeholder="1.01.01.2.02.0001"
                    value={editingItem.kode_sub_kegiatan || ''}
                    onChange={e => setEditingItem({ ...editingItem, kode_sub_kegiatan: e.target.value, kode_kegiatan: e.target.value.substring(0, 15) })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500">Nama Sub-Kegiatan</label>
                  <input
                    type="text"
                    required
                    placeholder="Penyediaan Jasa Pelayanan Kesehatan..."
                    value={editingItem.nama_sub_kegiatan || ''}
                    onChange={e => setEditingItem({ ...editingItem, nama_sub_kegiatan: e.target.value, nama_kegiatan: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-500">Indikator Kinerja</label>
                  <input
                    type="text"
                    placeholder="Jumlah pasien terlayani"
                    value={editingItem.indikator || ''}
                    onChange={e => setEditingItem({ ...editingItem, indikator: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-500">Satuan</label>
                  <input
                    type="text"
                    placeholder="Orang / Dokumen / %"
                    value={editingItem.satuan || ''}
                    onChange={e => setEditingItem({ ...editingItem, satuan: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              {/* Targets T1 - T5 */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl space-y-2">
                <div className="font-extrabold text-slate-600 dark:text-slate-300">Target Kinerja Fisik ($T_1 - T_5$)</div>
                <div className="grid grid-cols-6 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400">Baseline T0</span>
                    <input type="text" value={editingItem.baseline_t0 || ''} onChange={e => setEditingItem({ ...editingItem, baseline_t0: e.target.value })} className="w-full p-1.5 border rounded" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Tahun 1</span>
                    <input type="text" value={editingItem.target_t1 || ''} onChange={e => setEditingItem({ ...editingItem, target_t1: e.target.value })} className="w-full p-1.5 border rounded" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Tahun 2</span>
                    <input type="text" value={editingItem.target_t2 || ''} onChange={e => setEditingItem({ ...editingItem, target_t2: e.target.value })} className="w-full p-1.5 border rounded" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Tahun 3</span>
                    <input type="text" value={editingItem.target_t3 || ''} onChange={e => setEditingItem({ ...editingItem, target_t3: e.target.value })} className="w-full p-1.5 border rounded" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Tahun 4</span>
                    <input type="text" value={editingItem.target_t4 || ''} onChange={e => setEditingItem({ ...editingItem, target_t4: e.target.value })} className="w-full p-1.5 border rounded" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Tahun 5</span>
                    <input type="text" value={editingItem.target_t5 || ''} onChange={e => setEditingItem({ ...editingItem, target_t5: e.target.value })} className="w-full p-1.5 border rounded" />
                  </div>
                </div>
              </div>

              {/* Pagu T1 - T5 */}
              <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl space-y-2">
                <div className="font-extrabold text-emerald-700 dark:text-emerald-300">Target Pagu Anggaran Rp ($T_1 - T_5$)</div>
                <div className="grid grid-cols-5 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400">Pagu T1 (Rp)</span>
                    <input type="number" value={editingItem.pagu_t1 || 0} onChange={e => setEditingItem({ ...editingItem, pagu_t1: Number(e.target.value) })} className="w-full p-1.5 border rounded" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Pagu T2 (Rp)</span>
                    <input type="number" value={editingItem.pagu_t2 || 0} onChange={e => setEditingItem({ ...editingItem, pagu_t2: Number(e.target.value) })} className="w-full p-1.5 border rounded" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Pagu T3 (Rp)</span>
                    <input type="number" value={editingItem.pagu_t3 || 0} onChange={e => setEditingItem({ ...editingItem, pagu_t3: Number(e.target.value) })} className="w-full p-1.5 border rounded" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Pagu T4 (Rp)</span>
                    <input type="number" value={editingItem.pagu_t4 || 0} onChange={e => setEditingItem({ ...editingItem, pagu_t4: Number(e.target.value) })} className="w-full p-1.5 border rounded" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Pagu T5 (Rp)</span>
                    <input type="number" value={editingItem.pagu_t5 || 0} onChange={e => setEditingItem({ ...editingItem, pagu_t5: Number(e.target.value) })} className="w-full p-1.5 border rounded" />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 font-bold">
                  Batal
                </button>
                <button 
                  type="submit" 
                  className="px-5 py-2 rounded-xl text-white font-bold flex items-center gap-1.5 hover:brightness-110 shadow-sm"
                  style={{ backgroundColor: 'var(--theme-primary, #0f172a)' }}
                >
                  <Save className="w-4 h-4" /> Simpan Data
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QAF Popover Menu */}
      {qafAnchor && (
        <QafPopover
          top={qafAnchor.top}
          left={qafAnchor.left}
          onClose={() => setQafAnchor(null)}
          globalActive={qafAnchor.item.is_quick_access}
          canEditGlobal={true}
          onToggleGlobal={() => {
            handleToggleQuickAccess(qafAnchor.item);
            setQafAnchor(null);
          }}
          globalTitle={qafAnchor.item.is_quick_access ? 'Hapus dari Quick Access' : 'Tambahkan ke Quick Access'}
          onCopyLink={() => {
            const url = `${window.location.origin}/#rpjmd-renstra?id=${qafAnchor.item.id}`;
            navigator.clipboard.writeText(url);
            showNotif('success', 'Link publik item berhasil disalin!');
            setQafAnchor(null);
          }}
          copyTitle="Salin Link Publik"
          onMakeSkp={() => {
            showNotif('success', `Item "${qafAnchor.item.nama_sub_kegiatan}" siap dijadikan butir SKP.`);
            setQafAnchor(null);
          }}
          skpTitle="Jadikan SKP / Catatan"
          onShare={() => {
            openQafShareModal({
              itemType: 'rpjmd',
              itemId: Number(qafAnchor.item.id),
              title: qafAnchor.item.nama_sub_kegiatan || 'Item RPJMD / Renstra',
              url: `/#rpjmd-renstra?id=${qafAnchor.item.id}`,
            });
            setQafAnchor(null);
          }}
          onSendCopy={() => {
            const title = qafAnchor.item.nama_sub_kegiatan || 'Item RPJMD / Renstra';
            const url = `/#rpjmd-renstra?id=${qafAnchor.item.id}`;
            setQafAnchor(null);
            shareCopyViaOs({ title, url, isFile: false });
          }}
        />
      )}

      {/* Modal Input/Edit RPJMD (Visi, Misi, Tujuan, Sasaran, Strategi, Arah Kebijakan, Program) */}
      {rpjmdModalOpen && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className={`bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col ${
            rpjmdModalType === 'misi' ? 'w-[96vw] max-w-7xl h-[88vh]' : 'w-full max-w-2xl max-h-[88vh]'
          }`}>
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between shrink-0 bg-slate-50/70 dark:bg-slate-900/50">
              <h3 className="font-black text-base uppercase text-indigo-600 dark:text-indigo-400">
                Form {rpjmdForm.id ? 'Edit' : 'Tambah'} {rpjmdModalType.replace('-', ' ').toUpperCase()} RPJMD
              </h3>
              <button onClick={() => setRpjmdModalOpen(false)} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 dark:hover:bg-slate-700 font-bold">✕</button>
            </div>
            
            <form onSubmit={handleSaveRPJMDItem} className={`p-5 text-sm flex-1 min-h-0 flex flex-col ${rpjmdModalType === 'misi' ? 'gap-4 overflow-hidden' : 'space-y-4 overflow-y-auto'}`}>
              {rpjmdModalType === 'visi' && (
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Visi Utama Kepala Daerah</label>
                  <textarea
                    required
                    autoFocus
                    rows={3}
                    placeholder="Masukkan rumusan Visi Kepala Daerah..."
                    value={rpjmdForm.visi || ''}
                    onChange={e => setRpjmdForm({ ...rpjmdForm, visi: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              )}

              {rpjmdModalType === 'misi' && (
                <div className="flex-1 min-h-0 flex flex-col gap-4">
                  <div className="shrink-0">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Rumusan Misi Daerah</label>
                    <textarea
                      required
                      autoFocus
                      rows={2}
                      placeholder="Masukkan Uraian Misi Daerah..."
                      value={rpjmdForm.misi || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, misi: e.target.value })}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm leading-relaxed"
                    />
                  </div>

                  {/* 3 Kolom Penyelarasan Bersebelahan (Kiri ke Kanan) */}
                  <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {/* Kolom 1: Misi RPJPD */}
                    <div className="flex flex-col min-h-0 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/30 dark:bg-emerald-950/15 overflow-hidden">
                      <div className="px-3.5 py-2.5 border-b border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/80 dark:bg-emerald-950/40 flex items-center justify-between shrink-0">
                        <span className="font-black text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          Misi RPJPD (20 Tahun)
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                          {(rpjmdForm.rpjpd_misi_ids || []).length} dipilih
                        </span>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                        {rpjpdMisiList.length === 0 ? (
                          <div className="p-3 text-slate-400 text-center">Belum ada data Misi RPJPD terdaftar.</div>
                        ) : (
                          rpjpdMisiList.map((rm: any) => {
                            const selectedIds: number[] = rpjmdForm.rpjpd_misi_ids || [];
                            const checked = selectedIds.includes(Number(rm.id));
                            return (
                              <label
                                key={rm.id}
                                className={`flex items-start gap-2.5 cursor-pointer p-2.5 rounded-xl border transition ${
                                  checked
                                    ? 'bg-emerald-100/70 border-emerald-400 dark:bg-emerald-900/40 dark:border-emerald-600'
                                    : 'bg-white/80 dark:bg-slate-900/60 border-transparent hover:border-emerald-200 dark:hover:border-emerald-800'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const next = e.target.checked
                                      ? [...selectedIds, Number(rm.id)]
                                      : selectedIds.filter(x => x !== Number(rm.id));
                                    setRpjmdForm({ ...rpjmdForm, rpjpd_misi_ids: next });
                                  }}
                                  className="mt-1 rounded border-emerald-400 shrink-0"
                                />
                                <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
                                  <strong className="text-emerald-700 dark:text-emerald-300">Misi {rm.kode_misi}:</strong> {rm.misi}
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Kolom 2: Misi Nasional (Asta Cita) */}
                    <div className="flex flex-col min-h-0 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/30 dark:bg-amber-950/15 overflow-hidden">
                      <div className="px-3.5 py-2.5 border-b border-amber-200/80 dark:border-amber-800/50 bg-amber-50/80 dark:bg-amber-950/40 flex items-center justify-between shrink-0">
                        <span className="font-black text-xs uppercase tracking-wider text-amber-700 dark:text-amber-300">
                          Misi Nasional (Asta Cita)
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white text-[11px] font-bold">
                          {referensiEksternal.filter(r => r.tingkat === 'Nasional' && r.jenis === 'Misi' && (rpjmdForm.eksternal_ref_ids || []).includes(Number(r.id))).length} dipilih
                        </span>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                        {referensiEksternal.filter(r => r.tingkat === 'Nasional' && r.jenis === 'Misi').map((ref) => {
                          const selectedExt: number[] = rpjmdForm.eksternal_ref_ids || [];
                          const checked = selectedExt.includes(Number(ref.id));
                          return (
                            <label
                              key={ref.id}
                              className={`flex items-start gap-2.5 cursor-pointer p-2.5 rounded-xl border transition ${
                                checked
                                  ? 'bg-amber-100/70 border-amber-400 dark:bg-amber-900/40 dark:border-amber-600'
                                  : 'bg-white/80 dark:bg-slate-900/60 border-transparent hover:border-amber-200 dark:hover:border-amber-800'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const next = e.target.checked
                                    ? [...selectedExt, Number(ref.id)]
                                    : selectedExt.filter(x => x !== Number(ref.id));
                                  setRpjmdForm({ ...rpjmdForm, eksternal_ref_ids: next });
                                }}
                                className="mt-1 rounded border-amber-400 shrink-0"
                              />
                              <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
                                <strong className="text-amber-700 dark:text-amber-300">Asta Cita {ref.kode}:</strong> {ref.judul}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Kolom 3: Misi Provinsi */}
                    <div className="flex flex-col min-h-0 rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/30 dark:bg-sky-950/15 overflow-hidden">
                      <div className="px-3.5 py-2.5 border-b border-sky-200/80 dark:border-sky-800/50 bg-sky-50/80 dark:bg-sky-950/40 flex items-center justify-between shrink-0">
                        <span className="font-black text-xs uppercase tracking-wider text-sky-700 dark:text-sky-300">
                          Misi Provinsi Jawa Barat
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[11px] font-bold">
                          {referensiEksternal.filter(r => r.tingkat === 'Provinsi' && r.jenis === 'Misi' && (rpjmdForm.eksternal_ref_ids || []).includes(Number(r.id))).length} dipilih
                        </span>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                        {referensiEksternal.filter(r => r.tingkat === 'Provinsi' && r.jenis === 'Misi').map((ref) => {
                          const selectedExt: number[] = rpjmdForm.eksternal_ref_ids || [];
                          const checked = selectedExt.includes(Number(ref.id));
                          return (
                            <label
                              key={ref.id}
                              className={`flex items-start gap-2.5 cursor-pointer p-2.5 rounded-xl border transition ${
                                checked
                                  ? 'bg-sky-100/70 border-sky-400 dark:bg-sky-900/40 dark:border-sky-600'
                                  : 'bg-white/80 dark:bg-slate-900/60 border-transparent hover:border-sky-200 dark:hover:border-sky-800'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const next = e.target.checked
                                    ? [...selectedExt, Number(ref.id)]
                                    : selectedExt.filter(x => x !== Number(ref.id));
                                  setRpjmdForm({ ...rpjmdForm, eksternal_ref_ids: next });
                                }}
                                className="mt-1 rounded border-sky-400 shrink-0"
                              />
                              <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
                                <strong className="text-sky-700 dark:text-sky-300">Misi {ref.kode}:</strong> {ref.judul}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {rpjmdModalType === 'tujuan' && (
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Kode Tujuan</label>
                    <input
                      type="text"
                      required
                      placeholder="T.01"
                      value={rpjmdForm.kode_tujuan || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, kode_tujuan: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Rumusan Tujuan Daerah</label>
                    <textarea
                      required
                      autoFocus
                      rows={2}
                      placeholder="Meningkatkan kualitas pelayanan kesehatan..."
                      value={rpjmdForm.tujuan || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, tujuan: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Indikator Tujuan</label>
                      <input
                        type="text"
                        placeholder="Indeks Pembangunan Manusia"
                        value={rpjmdForm.indikator || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, indikator: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Satuan</label>
                      <input
                        type="text"
                        placeholder="Indeks / Nilai"
                        value={rpjmdForm.satuan || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, satuan: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {rpjmdModalType === 'sasaran' && (
                <div className="space-y-3">
                  {/* RPJPD Sasaran Pokok & Indikator Cascading */}
                  <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2.5">
                    <div>
                      <label className="font-bold text-emerald-700 dark:text-emerald-300 block mb-1">
                        🎯 Penyelarasan ke Sasaran Pokok RPJPD (20 Tahun)
                      </label>
                      <select
                        value={rpjmdForm.rpjpd_sasaran_id || ''}
                        onChange={e => setRpjmdForm({
                          ...rpjmdForm,
                          rpjpd_sasaran_id: e.target.value ? Number(e.target.value) : null,
                          rpjpd_indikator_id: null
                        })}
                        className="w-full p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-medium text-sm"
                      >
                        <option value="">-- Pilih Sasaran Pokok RPJPD --</option>
                        {rpjpdSasaranList.map(s => (
                          <option key={s.id} value={s.id}>
                            Sasaran Pokok {s.kode_sasaran}: {s.sasaran_pokok}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-teal-700 dark:text-teal-300 block mb-1">
                        📈 Indikator RPJPD Terkait (untuk Tarik Capaian RPJPD Otomatis)
                      </label>
                      <select
                        value={rpjmdForm.rpjpd_indikator_id || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, rpjpd_indikator_id: e.target.value ? Number(e.target.value) : null })}
                        className="w-full p-2.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-medium text-sm"
                      >
                        <option value="">-- Pilih Indikator RPJPD --</option>
                        {rpjpdIndikatorList
                          .filter(ind => !rpjmdForm.rpjpd_sasaran_id || Number(ind.sasaran_pokok_id) === Number(rpjmdForm.rpjpd_sasaran_id))
                          .map(ind => (
                            <option key={ind.id} value={ind.id}>
                              {ind.nama_indikator} (Tahap 1: {ind.target_tahap_1 ?? '-'})
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-violet-700 dark:text-violet-300 block mb-1">
                        📊 Tautkan ke Data Makro (Sumber Realisasi Otomatis — Opsional)
                      </label>
                      <select
                        value={rpjmdForm.data_makro_id || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, data_makro_id: e.target.value ? Number(e.target.value) : null })}
                        className="w-full p-2.5 rounded-xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-medium text-sm"
                      >
                        <option value="">-- Tidak Ditautkan / Input Realisasi Manual --</option>
                        {dataMakroList.map(dm => (
                          <option key={dm.id} value={dm.id}>
                            {dm.kode ? `[${dm.kode}] ` : ''}{dm.nama_data}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Kode Sasaran</label>
                      <input
                        type="text"
                        required
                        placeholder="S.01"
                        value={rpjmdForm.kode_sasaran || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, kode_sasaran: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Satuan</label>
                      <input
                        type="text"
                        placeholder="Orang / % / Indeks"
                        value={rpjmdForm.satuan || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, satuan: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Polaritas Hitung</label>
                      <select
                        value={rpjmdForm.polaritas || 'Positif'}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, polaritas: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      >
                        <option value="Positif">Positif (Makin Tinggi Baik)</option>
                        <option value="Negatif">Negatif (Makin Rendah Baik)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Rumusan Sasaran Strategis RPJMD</label>
                    <textarea
                      required
                      autoFocus
                      rows={2}
                      placeholder="Meningkatnya akses dan mutu pelayanan..."
                      value={rpjmdForm.sasaran || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, sasaran: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Indikator Kinerja Utama (IKU/IKD)</label>
                    <input
                      type="text"
                      placeholder="Cakupan pelayanan kesehatan dasar"
                      value={rpjmdForm.indikator || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, indikator: e.target.value })}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Baseline (T0)</label>
                      <input type="text" placeholder="80" value={rpjmdForm.baseline_t0 || ''} onChange={e => setRpjmdForm({ ...rpjmdForm, baseline_t0: e.target.value })} className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Target T1</label>
                      <input type="text" value={rpjmdForm.target_t1 || ''} onChange={e => setRpjmdForm({ ...rpjmdForm, target_t1: e.target.value })} className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Target T2</label>
                      <input type="text" value={rpjmdForm.target_t2 || ''} onChange={e => setRpjmdForm({ ...rpjmdForm, target_t2: e.target.value })} className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Target T3</label>
                      <input type="text" value={rpjmdForm.target_t3 || ''} onChange={e => setRpjmdForm({ ...rpjmdForm, target_t3: e.target.value })} className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Target T4</label>
                      <input type="text" value={rpjmdForm.target_t4 || ''} onChange={e => setRpjmdForm({ ...rpjmdForm, target_t4: e.target.value })} className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Target T5</label>
                      <input type="text" value={rpjmdForm.target_t5 || ''} onChange={e => setRpjmdForm({ ...rpjmdForm, target_t5: e.target.value })} className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
                    </div>
                    <div className="col-span-2">
                      <label className="font-bold text-indigo-600 block mb-1">Target Akhir Kondisi</label>
                      <input type="text" placeholder="95" value={rpjmdForm.target_akhir || ''} onChange={e => setRpjmdForm({ ...rpjmdForm, target_akhir: e.target.value })} className="w-full p-2 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/40 dark:bg-slate-900" />
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map(t => (
                      <div key={t}>
                        <label className="font-bold text-slate-500 block mb-1">Pagu T{t} (Rp)</label>
                        <input
                          type="number"
                          value={rpjmdForm[`pagu_t${t}`] || ''}
                          onChange={e => setRpjmdForm({ ...rpjmdForm, [`pagu_t${t}`]: Number(e.target.value) })}
                          className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {rpjmdModalType === 'strategi' && (
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Kode Strategi (Opsional — Otomatis jika kosong)</label>
                    <input
                      type="text"
                      placeholder="ST.1"
                      value={rpjmdForm.kode_strategi || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, kode_strategi: e.target.value })}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Rumusan Strategi RPJMD</label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Masukkan strategi pencapaian sasaran..."
                      value={rpjmdForm.strategi || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, strategi: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                </div>
              )}

              {rpjmdModalType === 'arah-kebijakan' && (
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Kode Arah Kebijakan (Opsional — Otomatis jika kosong)</label>
                    <input
                      type="text"
                      placeholder="AK.1"
                      value={rpjmdForm.kode_arah_kebijakan || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, kode_arah_kebijakan: e.target.value })}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Rumusan Arah Kebijakan RPJMD</label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Masukkan arah kebijakan pelaksanaan strategi..."
                      value={rpjmdForm.arah_kebijakan || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, arah_kebijakan: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                </div>
              )}

              {rpjmdModalType === 'program' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Kode Program</label>
                      <input
                        type="text"
                        required
                        placeholder="1.01.01"
                        value={rpjmdForm.kode_program || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, kode_program: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="font-bold text-slate-500 block mb-1">Nama Program Prioritas</label>
                      <input
                        type="text"
                        required
                        placeholder="Program Penunjang Urusan Pemerintahan Daerah"
                        value={rpjmdForm.nama_program || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, nama_program: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Perangkat Daerah (OPD) Pengampu</label>
                    <select
                      value={rpjmdForm.instansi_id || ''}
                      onChange={e => setRpjmdForm({ ...rpjmdForm, instansi_id: e.target.value ? Number(e.target.value) : null })}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    >
                      <option value="">-- Pilih OPD Pengampu --</option>
                      {instansiList.map(inst => (
                        <option key={inst.id} value={inst.id}>
                          {inst.singkatan ? `${inst.singkatan} - ` : ''}{inst.nama_instansi}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="font-bold text-slate-500 block mb-1">Indikator Program (Outcome)</label>
                      <input
                        type="text"
                        value={rpjmdForm.indikator || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, indikator: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500 block mb-1">Satuan</label>
                      <input
                        type="text"
                        value={rpjmdForm.satuan || ''}
                        onChange={e => setRpjmdForm({ ...rpjmdForm, satuan: e.target.value })}
                        className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map(t => (
                      <div key={t}>
                        <label className="font-bold text-slate-500 block mb-1">Pagu T{t} (Rp)</label>
                        <input
                          type="number"
                          value={rpjmdForm[`pagu_t${t}`] || ''}
                          onChange={e => setRpjmdForm({ ...rpjmdForm, [`pagu_t${t}`]: Number(e.target.value) })}
                          className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button type="button" onClick={() => setRpjmdModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 font-bold">
                  Batal
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 shadow-md">
                  <Save className="w-4 h-4" /> Simpan Data
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal RPJPD Reference List (2025-2045) */}
      {rpjpdDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between bg-emerald-700 text-white">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-200" />
                <h3 className="font-black text-base">Referensi Sasaran Pokok RPJPD 20 Tahun (2025-2045)</h3>
              </div>
              <button onClick={() => setRpjpdDrawerOpen(false)} className="text-emerald-200 hover:text-white font-bold">✕</button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              {rpjpdSasaranList.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  Belum ada data Sasaran Pokok RPJPD 20-Tahunan yang terdaftar.
                </div>
              ) : (
                rpjpdSasaranList.map((item, index) => (
                  <div key={item.id || index} className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-extrabold">
                      <ChevronRight className="w-4 h-4 shrink-0" />
                      <span>Sasaran Pokok RPJPD {item.kode_sasaran || `#${index + 1}`}:</span>
                    </div>
                    <div className="pl-6 font-bold text-slate-800 dark:text-slate-100 text-sm">
                      {item.sasaran_pokok}
                    </div>
                    {item.arah_kebijakan_list && item.arah_kebijakan_list.length > 0 && (
                      <div className="pl-6 pt-1 space-y-1">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Arah Kebijakan Tahapan:</div>
                        {item.arah_kebijakan_list.map((ak: any) => (
                          <div key={ak.id} className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                            • {ak.kode_arah_kebijakan}: {ak.arah_kebijakan}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex justify-end bg-slate-50 dark:bg-slate-900/50">
              <button 
                onClick={() => setRpjpdDrawerOpen(false)}
                className="px-5 py-2 rounded-xl bg-slate-800 text-white font-bold text-sm"
              >
                Tutup Referensi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Kelola Periode RPJMD (2 Panel via Portal) */}
      {periodeModalOpen && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-indigo-500" />
                <h3 className="font-black text-base text-slate-800 dark:text-slate-100">Kelola Periode RPJMD (5 Tahunan)</h3>
              </div>
              <button onClick={() => setPeriodeModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">✕</button>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 max-h-[82vh] overflow-y-auto text-sm">
              {/* Panel Kiri: Daftar Periode Tersedia */}
              <div className="md:col-span-6 flex flex-col gap-2.5 md:border-r md:border-slate-200 dark:md:border-slate-700 md:pr-5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Daftar Periode Terdaftar ({periodeList.length})</span>
                </div>
                <div className="space-y-2 overflow-y-auto max-h-[55vh] pr-1">
                  {periodeList.map(p => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between p-3 rounded-xl border transition ${
                        periodeForm.id === p.id
                          ? 'border-indigo-400 bg-indigo-50/60 dark:border-indigo-600 dark:bg-indigo-950/30'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${p.is_active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                          {p.is_active ? 'Aktif' : 'Arsip'}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            Tahun {p.tahun_awal} – {p.tahun_akhir}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 ml-2">
                        <button
                          type="button"
                          onClick={() => setPeriodeForm({
                            id: p.id,
                            tahun_awal: p.tahun_awal,
                            tahun_akhir: p.tahun_akhir,
                            is_active: Boolean(p.is_active)
                          })}
                          className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-100 dark:hover:bg-indigo-900/30"
                          title="Edit Periode"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {periodeList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeletePeriode(p.id)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/30"
                            title="Hapus Periode"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Panel Kanan: Form Tambah / Edit Periode */}
              <div className="md:col-span-6">
                <form onSubmit={handleSavePeriode} className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-3.5 h-full flex flex-col justify-between">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-sm text-indigo-700 dark:text-indigo-300">
                        {periodeForm.id ? 'Edit Periode RPJMD' : 'Tambah Periode RPJMD Baru'}
                      </span>
                      {periodeForm.id && (
                        <button type="button" onClick={resetPeriodeForm} className="text-[11px] font-bold text-indigo-600 hover:underline">
                          + Mode Tambah Baru
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-slate-500 block mb-1">Tahun Awal (T1)</label>
                        <input
                          type="number"
                          required
                          value={periodeForm.tahun_awal || ''}
                          onChange={e => {
                            const awal = Number(e.target.value);
                            setPeriodeForm({
                              ...periodeForm,
                              tahun_awal: awal,
                              tahun_akhir: awal ? awal + 4 : periodeForm.tahun_akhir
                            });
                          }}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-500 block mb-1">Tahun Akhir (T5)</label>
                        <input
                          type="number"
                          required
                          value={periodeForm.tahun_akhir || ''}
                          onChange={e => setPeriodeForm({ ...periodeForm, tahun_akhir: Number(e.target.value) })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={Boolean(periodeForm.is_active)}
                        onChange={e => setPeriodeForm({ ...periodeForm, is_active: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      <span className="font-semibold text-slate-700 dark:text-slate-300">Jadikan sebagai periode aktif utama</span>
                    </label>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-indigo-200/60 dark:border-indigo-800/40">
                    <button type="button" onClick={() => setPeriodeModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold">
                      Tutup
                    </button>
                    <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5">
                      <Save className="w-3.5 h-3.5" />
                      {periodeForm.id ? 'Simpan Perubahan' : 'Tambah Periode'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Kelola Visi & Misi Nasional / Provinsi (Commanding 2-Panel Workspace) */}
      {eksternalModalOpen && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white dark:bg-slate-800 w-[96vw] max-w-7xl h-[88vh] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900/60 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-lg text-slate-800 dark:text-slate-100">Referensi Visi & Misi Nasional & Provinsi</h3>
                  <p className="text-xs text-slate-500">Kelola acuan Asta Cita (Nasional) dan RPJMD Provinsi sebagai rujukan penyelarasan RPJMD Daerah.</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-xs font-bold">
                  Nasional: {referensiEksternal.filter(r => r.tingkat === 'Nasional').length}
                </span>
                <span className="px-3 py-1 rounded-full bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 text-xs font-bold">
                  Provinsi: {referensiEksternal.filter(r => r.tingkat === 'Provinsi').length}
                </span>
                <button
                  onClick={() => setEksternalModalOpen(false)}
                  className="ml-2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 dark:hover:text-slate-200 dark:hover:bg-slate-700 font-bold"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 text-sm overflow-hidden">
              {/* Panel Kiri: Daftar Referensi */}
              <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3 min-h-0 lg:border-r lg:border-slate-200 dark:lg:border-slate-700 lg:pr-6">
                <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari rumusan Visi / Misi / Asta Cita..."
                      value={eksternalSearch}
                      onChange={e => setEksternalSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    />
                  </div>
                  <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700 text-xs">
                    {(['Semua', 'Nasional', 'Provinsi'] as const).map(f => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setEksternalFilter(f)}
                        className={`px-3.5 py-1.5 rounded-lg font-bold transition ${
                          eksternalFilter === f
                            ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
                  {referensiEksternal
                    .filter(r => eksternalFilter === 'Semua' || r.tingkat === eksternalFilter)
                    .filter(r => {
                      if (!eksternalSearch.trim()) return true;
                      const q = eksternalSearch.toLowerCase();
                      return (
                        r.judul.toLowerCase().includes(q) ||
                        (r.kode || '').toLowerCase().includes(q) ||
                        (r.keterangan || '').toLowerCase().includes(q)
                      );
                    })
                    .map(r => (
                      <div
                        key={r.id}
                        className={`flex items-start justify-between gap-3 p-4 rounded-xl border transition ${
                          eksternalForm.id === r.id
                            ? 'border-indigo-400 bg-indigo-50/70 dark:border-indigo-600 dark:bg-indigo-950/35 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              r.tingkat === 'Nasional'
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                : 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                            }`}>
                              {r.tingkat}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold">
                              {r.jenis}{r.kode ? ` ${r.kode}` : ''}
                            </span>
                            {r.periode && <span className="text-xs font-medium text-slate-400">{r.periode}</span>}
                            {r.keterangan && <span className="text-xs text-slate-500 dark:text-slate-400">• {r.keterangan}</span>}
                          </div>
                          <div className="font-semibold text-sm text-slate-800 dark:text-slate-100 leading-relaxed">{r.judul}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEksternalForm({ ...r })}
                            className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-100 dark:hover:bg-indigo-900/30"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEksternal(r.id)}
                            className="p-2 rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/30"
                            title="Hapus"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Panel Kanan: Form Tambah / Edit */}
              <div className="lg:col-span-5 xl:col-span-4 min-h-0 flex flex-col">
                <form onSubmit={handleSaveEksternal} className="p-5 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/30 dark:bg-amber-950/15 space-y-4 h-full flex flex-col justify-between overflow-y-auto">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-amber-200/60 dark:border-amber-800/40">
                      <span className="font-black text-base text-amber-700 dark:text-amber-300">
                        {eksternalForm.id ? 'Edit Referensi' : 'Tambah Referensi Baru'}
                      </span>
                      {eksternalForm.id && (
                        <button type="button" onClick={resetEksternalForm} className="text-xs font-bold text-indigo-600 hover:underline">
                          + Mode Tambah Baru
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Tingkat</label>
                        <select
                          value={eksternalForm.tingkat || 'Nasional'}
                          onChange={e => setEksternalForm({ ...eksternalForm, tingkat: e.target.value as 'Nasional' | 'Provinsi' })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <option value="Nasional">Nasional</option>
                          <option value="Provinsi">Provinsi</option>
                        </select>
                      </div>
                      <div>
                        <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Jenis</label>
                        <select
                          value={eksternalForm.jenis || 'Misi'}
                          onChange={e => setEksternalForm({ ...eksternalForm, jenis: e.target.value as 'Visi' | 'Misi' })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <option value="Visi">Visi</option>
                          <option value="Misi">Misi</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Nomor / Kode</label>
                        <input
                          type="text"
                          placeholder="1 / VN / VP"
                          value={eksternalForm.kode || ''}
                          onChange={e => setEksternalForm({ ...eksternalForm, kode: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Periode</label>
                        <select
                          value={eksternalForm.periode || (periodeList[0] ? `${periodeList[0].tahun_awal}-${periodeList[0].tahun_akhir}` : '2025-2029')}
                          onChange={e => setEksternalForm({ ...eksternalForm, periode: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          {periodeList.map(p => {
                            const val = `${p.tahun_awal}-${p.tahun_akhir}`;
                            return (
                              <option key={p.id} value={val}>
                                {p.tahun_awal} – {p.tahun_akhir}
                              </option>
                            );
                          })}
                          {eksternalForm.periode && !periodeList.some(p => `${p.tahun_awal}-${p.tahun_akhir}` === eksternalForm.periode) && (
                            <option value={eksternalForm.periode}>{eksternalForm.periode}</option>
                          )}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Rumusan Visi / Misi</label>
                      <textarea
                        required
                        rows={5}
                        placeholder="Masukkan rumusan Visi atau Misi..."
                        value={eksternalForm.judul || ''}
                        onChange={e => setEksternalForm({ ...eksternalForm, judul: e.target.value })}
                        className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 leading-relaxed"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Keterangan (Opsional)</label>
                      <input
                        type="text"
                        placeholder="Asta Cita 1 / RPJMD Jabar"
                        value={eksternalForm.keterangan || ''}
                        onChange={e => setEksternalForm({ ...eksternalForm, keterangan: e.target.value })}
                        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2.5 pt-4 border-t border-amber-200/60 dark:border-amber-800/40 shrink-0">
                    <button type="button" onClick={() => setEksternalModalOpen(false)} className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold">
                      Tutup
                    </button>
                    <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 shadow-md">
                      <Save className="w-4 h-4" />
                      {eksternalForm.id ? 'Simpan Perubahan' : 'Tambah Referensi'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Upload File Baru Dokumen Final RPJMD */}
      {uploadModalJenis && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Upload className="w-5 h-5 text-indigo-600" />
                <h3 className="font-black text-base text-slate-800 dark:text-slate-100">
                  Unggah Dokumen RPJMD {uploadModalJenis === 'perubahan' ? 'Perubahan' : 'Reguler'}
                </h3>
              </div>
              <button onClick={() => setUploadModalJenis(null)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>

            <form onSubmit={handleUploadDokumen} className="p-5 space-y-4 text-sm">
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Pilih File dari Perangkat (PDF / Word / Excel / Arsip)</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar,.7z"
                  onChange={e => setUploadFileObj(e.target.files?.[0] || null)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1.5">Catatan Perubahan / Upload (Opsional)</label>
                <textarea
                  rows={2}
                  placeholder="Contoh: Upload Perda RPJMD Final setelah penetapan..."
                  value={uploadCatatan}
                  onChange={e => setUploadCatatan(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <button type="button" onClick={() => setUploadModalJenis(null)} className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 font-bold">
                  Batal
                </button>
                <button type="submit" disabled={uploadingDokumen} className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold flex items-center gap-1.5">
                  <Upload className="w-4 h-4" />
                  {uploadingDokumen ? 'Mengunggah...' : 'Unggah Dokumen'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Pilih Dari Perpustakaan Dokumen */}
      {libraryPickerJenis && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 w-full max-w-3xl max-h-[85vh] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <FolderOpen className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="font-black text-base text-slate-800 dark:text-slate-100">
                    Pilih Dokumen dari Perpustakaan
                  </h3>
                  <p className="text-xs text-slate-400">Untuk Dokumen Final RPJMD {libraryPickerJenis === 'perubahan' ? 'Perubahan' : 'Reguler'}</p>
                </div>
              </div>
              <button onClick={() => setLibraryPickerJenis(null)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>

            <div className="p-4 border-b border-slate-100 dark:border-slate-700 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari nama dokumen atau judul..."
                  value={librarySearch}
                  onChange={e => setLibrarySearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2 text-sm">
              {loadingLibrary ? (
                <div className="p-8 text-center text-slate-400">Memuat daftar dokumen perpustakaan...</div>
              ) : (
                libraryDocs
                  .filter(d => {
                    if (!librarySearch.trim()) return true;
                    const q = librarySearch.toLowerCase();
                    return (
                      (d.nama_file || '').toLowerCase().includes(q) ||
                      (d.judul || d.perihal || '').toLowerCase().includes(q)
                    );
                  })
                  .slice(0, 60)
                  .map(doc => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-300"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-slate-100 truncate">{doc.nama_file || doc.judul}</div>
                        {doc.judul && doc.judul !== doc.nama_file && (
                          <div className="text-xs text-slate-500 truncate">{doc.judul}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectLibraryDoc(doc)}
                        className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0"
                      >
                        Pilih
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Riwayat Perubahan & Upload Dokumen RPJMD */}
      {historyModalJenis && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 w-full max-w-2xl max-h-[82vh] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-indigo-600" />
                <h3 className="font-black text-base text-slate-800 dark:text-slate-100">
                  Riwayat Dokumen RPJMD {historyModalJenis === 'perubahan' ? 'Perubahan' : 'Reguler'}
                </h3>
              </div>
              <button onClick={() => setHistoryModalJenis(null)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3 text-sm">
              {loadingHistory ? (
                <div className="p-8 text-center text-slate-400">Memuat riwayat dokumen...</div>
              ) : historyList.length === 0 ? (
                <div className="p-8 text-center text-slate-400">Belum ada riwayat perubahan atau unggahan untuk dokumen ini.</div>
              ) : (
                historyList.map(h => (
                  <div key={h.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        h.aksi === 'upload'
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
                          : h.aksi === 'link'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                      }`}>
                        {h.aksi === 'upload' ? 'Upload Baru' : h.aksi === 'link' ? 'Dari Perpustakaan' : 'Lepas Kaitan'}
                      </span>
                      <span className="text-xs text-slate-400">
                        {h.created_at ? new Date(h.created_at).toLocaleString('id-ID') : '-'}
                      </span>
                    </div>
                    <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2">
                      <span className="truncate">{h.file_name || '-'}</span>
                      {h.file_path && (
                        <a
                          href={getFileUrl(h.file_path)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-indigo-600 hover:underline shrink-0"
                        >
                          Lihat File
                        </a>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      Oleh: <strong>{h.updated_by_name || 'System'}</strong>{h.catatan ? ` • ${h.catatan}` : ''}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
};

export default RpjmdRenstraPage;
