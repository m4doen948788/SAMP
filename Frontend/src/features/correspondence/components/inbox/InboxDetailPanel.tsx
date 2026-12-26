import React from 'react';
import { 
    Loader2, Inbox, AlertTriangle, Users, Mail, Check, X, 
    RefreshCw, FileSpreadsheet, ChevronRight, FileText, 
    XCircle, CheckCircle, Bell, Calendar, Clock, MapPin, Layers 
} from 'lucide-react';
import { api as directApi } from '@/src/services/api';
import { toast } from 'react-hot-toast';

interface InboxDetailPanelProps {
    activeItem: any;
    setActiveItem: (item: any) => void;
    unsubmittedSkps: any[];
    staffTunggakan: any[];
    jadwalApprovals?: any[];
    onRefreshJadwalApprovals?: () => Promise<any>;
    expandedAlertIndex: number | null;
    setExpandedAlertIndex: (idx: number | null) => void;
    expandedStaffId: string | null;
    setExpandedStaffId: (id: string | null) => void;
    onClose: () => void;
    user: any;
    globalSettings: any;
    processingId: number | null;
    setActionModal: (val: any) => void;
    setSigningChoice: (val: any) => void;
    setPreviewData: (val: any) => void;
    fetchHistory: (suratId: number) => Promise<void>;
    repairOldQrUrls: (html: string, logoUrl?: string) => string;
    currentMonthName: string;
    api?: any;
}

// Helper to extract kegiatan info from message and link
const getKegiatanInfo = (msg: string, link: string) => {
    const parts = (link || '').split(':');
    const kegiatanId = Number(parts[1]);
    const docType = parts[2];
    
    const match = (msg || '').match(/kegiatan\s+"([^"]+)"/);
    const kegiatanNama = match ? match[1] : 'Kegiatan Lainnya';
    
    return { kegiatanId, kegiatanNama, docType };
};

export default function InboxDetailPanel({
    activeItem,
    setActiveItem,
    unsubmittedSkps,
    staffTunggakan,
    jadwalApprovals = [],
    onRefreshJadwalApprovals,
    expandedAlertIndex,
    setExpandedAlertIndex,
    expandedStaffId,
    setExpandedStaffId,
    onClose,
    user,
    globalSettings,
    processingId,
    setActionModal,
    setSigningChoice,
    setPreviewData,
    fetchHistory,
    repairOldQrUrls,
    currentMonthName,
    api: apiProp
}: InboxDetailPanelProps) {
    const api = apiProp || directApi;
    const [linkedActivity, setLinkedActivity] = React.useState<any | null>(null);
    const [loadingLinked, setLoadingLinked] = React.useState(false);
    const [markingExempt, setMarkingExempt] = React.useState(false);
    const [processingExemptId, setProcessingExemptId] = React.useState<number | null>(null);
    const [expandedKegiatanId, setExpandedKegiatanId] = React.useState<number | null>(null);

    // Jadwal approval states
    const [processingJadwalAction, setProcessingJadwalAction] = React.useState<boolean>(false);
    const [jadwalRejectModal, setJadwalRejectModal] = React.useState<boolean>(false);
    const [jadwalRejectReason, setJadwalRejectReason] = React.useState<string>('');
    const [jadwalCatatanApprove, setJadwalCatatanApprove] = React.useState<string>('');
    const [showCatatanInput, setShowCatatanInput] = React.useState<boolean>(false);

    const activeItemKey = activeItem ? `${activeItem.type}_${activeItem.id}` : null;
    const prevActiveItemKeyRef = React.useRef<string | null>(null);

    React.useEffect(() => {
        const isNewItem = prevActiveItemKeyRef.current !== activeItemKey;
        prevActiveItemKeyRef.current = activeItemKey;

        if (isNewItem) {
            setLinkedActivity(null);
            if (activeItem?.type === 'LENGKAPI_BERKAS') {
                const tagihans = activeItem.data || [];
                if (tagihans.length > 0) {
                    const info = getKegiatanInfo(tagihans[0].message, tagihans[0].link);
                    setExpandedKegiatanId(!isNaN(info.kegiatanId) ? info.kegiatanId : null);
                } else {
                    setExpandedKegiatanId(null);
                }
            } else {
                setExpandedKegiatanId(null);
            }
        }

        if (activeItem && activeItem.type === 'NOTIF' && activeItem.data?.link?.startsWith('kegiatan:')) {
            if (isNewItem || !linkedActivity) {
                const parts = activeItem.data.link.split(':');
                const kegiatanId = Number(parts[1]);
                if (!isNaN(kegiatanId)) {
                    setLoadingLinked(true);
                    api.kegiatanManajemen.getById(kegiatanId)
                        .then((res: any) => {
                            if (res.success) {
                                setLinkedActivity(res.data);
                            }
                        })
                        .catch((err: any) => {
                            console.error('Failed to load linked activity:', err);
                        })
                        .finally(() => {
                            setLoadingLinked(false);
                        });
                }
            }
        }
    }, [activeItemKey]);

    const getDocTypeLabel = (type: string) => {
        const labels: any = {
            'bahan_desk': 'Bahan Desk',
            'paparan': 'Bahan Paparan',
            'surat_undangan_masuk': 'Surat Undangan Masuk',
            'surat_undangan_keluar': 'Surat Undangan Keluar',
            'surat_perintah': 'Surat Perintah',
            'notulensi': 'Notulensi Rapat'
        };
        return labels[type] || type;
    };

    const isDocumentAlreadyUploaded = () => {
        if (!linkedActivity || !activeItem || activeItem.type !== 'NOTIF') return false;
        const parts = activeItem.data.link.split(':');
        const docType = parts[2];
        if (!docType) return false;

        if (docType === 'bahan_desk') return !!(linkedActivity.bahan_desk || linkedActivity.bahan_desk_id);
        if (docType === 'paparan') return !!(linkedActivity.paparan || linkedActivity.paparan_id);
        if (docType === 'surat_undangan_masuk') return !!(linkedActivity.surat_undangan_masuk || linkedActivity.surat_undangan_masuk_id);
        if (docType === 'surat_undangan_keluar') return !!(linkedActivity.surat_undangan_keluar || linkedActivity.surat_undangan_keluar_id);
        if (docType === 'surat_perintah') {
            return (linkedActivity.dokumen || []).some((d: any) => d.tipe_dokumen === 'surat_perintah');
        }
        
        if (docType === 'notulensi') {
            return (linkedActivity.dokumen || []).some((d: any) => d.tipe_dokumen === 'notulensi');
        }
        return false;
    };

    const isDocumentExempted = () => {
        if (!linkedActivity || !activeItem || activeItem.type !== 'NOTIF') return false;
        const parts = activeItem.data.link.split(':');
        const docType = parts[2];
        if (!docType) return false;

        const exempted = linkedActivity.exempted_docs ? linkedActivity.exempted_docs.split(',') : [];
        return exempted.includes(docType);
    };

    if (!activeItem) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8">
                <Inbox size={48} className="text-slate-350 stroke-[1.5] mb-3" />
                <h3 className="font-extrabold text-slate-700">Pilih Detail</h3>
                <p className="text-xs mt-1 text-slate-400 text-center max-w-xs leading-relaxed">
                    Silakan pilih salah satu berkas atau pemberitahuan dari panel kiri untuk meninjau detailnya di sini.
                </p>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-white">
            {/* Mobile Header / Back to List Button */}
            <div className="p-4 border-b border-slate-100 flex items-center md:hidden bg-slate-50 shrink-0">
                <button
                    onClick={() => setActiveItem(null)}
                    className="text-xs font-bold text-indigo-600 flex items-center gap-1"
                >
                    &larr; Kembali ke Daftar
                </button>
            </div>

            {/* Content Renderer */}
            <div className="flex-1 p-6 overflow-y-auto">
                {/* A. SKP Detail View */}
                {activeItem.type === 'SKP' && (
                    <div className="max-w-xl mx-auto space-y-6 py-4">
                        <div className="flex flex-col items-center text-center">
                            <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mb-4 text-amber-500 shadow-sm border border-amber-100 animate-pulse">
                                <AlertTriangle size={32} />
                            </div>
                            <h3 className="text-lg font-black text-slate-800">Tugas Administrasi SKP</h3>
                            <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                                Daftar tunggakan dan pemantauan dokumen SKP yang memerlukan perhatian Anda:
                            </p>
                        </div>

                        <div className="space-y-2.5">
                            {unsubmittedSkps.map((item, i) => (
                                <div
                                    key={i}
                                    className="w-full p-4 bg-slate-50 border border-slate-100 rounded-2xl transition-all text-left"
                                >
                                    {item.type === 'own_unsubmitted' ? (
                                        <button
                                            onClick={() => {
                                                sessionStorage.setItem('skp_navigate_year', String(item.year));
                                                sessionStorage.setItem('skp_navigate_month', String(item.month));
                                                sessionStorage.setItem('skp_navigate_butir', item.name || '');
                                                window.dispatchEvent(new CustomEvent('navigate-page', { detail: { page: 'skp' } }));
                                                onClose();
                                            }}
                                            className="w-full flex items-start gap-3 text-left group cursor-pointer"
                                        >
                                            <FileSpreadsheet className="text-indigo-500 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" size={16} />
                                            <span className="text-xs text-slate-700 group-hover:text-indigo-950 font-extrabold leading-snug">
                                                <span className="text-[10px] text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-black mr-1.5 uppercase">{item.monthName} {item.year}</span>
                                                SKP Anda belum lengkap: {item.code ? `[${item.code}] ` : ''}{item.name}
                                            </span>
                                        </button>
                                    ) : (
                                        <div className="space-y-3">
                                            <button
                                                onClick={() => {
                                                    setExpandedAlertIndex(expandedAlertIndex === i ? null : i);
                                                }}
                                                className="w-full flex items-center justify-between text-left group cursor-pointer"
                                            >
                                                <div className="flex items-start gap-3">
                                                    <Users className="text-amber-500 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" size={16} />
                                                    <span className="text-xs text-slate-700 group-hover:text-amber-950 font-extrabold leading-snug">
                                                        <span className="text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded font-black mr-1.5 uppercase">{item.monthName} {item.year}</span>
                                                        Rekap {item.scope === 'bidang' ? 'Bidang' : 'Tim'}: Ada <strong>{item.count} pegawai</strong> belum mengumpulkan SKP.
                                                    </span>
                                                </div>
                                                <span className="text-[10px] text-indigo-600 font-black uppercase tracking-wider group-hover:underline shrink-0">
                                                    {expandedAlertIndex === i ? 'Tutup ▲' : 'Detail ▼'}
                                                </span>
                                            </button>
                                            
                                            {expandedAlertIndex === i && (
                                                <div className="mt-3 pt-3 border-t border-slate-200/60 space-y-2 max-h-[320px] overflow-y-auto pr-1 custom-scrollbar">
                                                    {(() => {
                                                        const periodTunggakan = staffTunggakan.filter(t => t.year === item.year && t.month === item.month);
                                                        
                                                        interface StaffGroup {
                                                            employeeId: number;
                                                            namaLengkap: string;
                                                            subBidangNama: string;
                                                            noHp: string | null;
                                                            items: typeof periodTunggakan;
                                                        }

                                                        const groupedStaff: StaffGroup[] = [];
                                                        periodTunggakan.forEach(t => {
                                                            let emp = groupedStaff.find(g => g.employeeId === t.employeeId);
                                                            if (!emp) {
                                                                emp = {
                                                                    employeeId: t.employeeId,
                                                                    namaLengkap: t.namaLengkap,
                                                                    subBidangNama: t.subBidangNama,
                                                                    noHp: t.noHp,
                                                                    items: []
                                                                };
                                                                groupedStaff.push(emp);
                                                            }
                                                            emp.items.push(t);
                                                        });

                                                        if (groupedStaff.length === 0) {
                                                            return (
                                                                <div className="text-center py-4 text-xs text-slate-400 font-semibold italic">
                                                                    Tidak ada data pegawai yang belum mengumpulkan.
                                                                </div>
                                                            );
                                                        }

                                                        return groupedStaff.map(emp => {
                                                            const staffKey = `${item.year}-${item.month}-${emp.employeeId}`;
                                                            const isEmpExpanded = expandedStaffId === staffKey;

                                                            return (
                                                                <div key={staffKey} className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
                                                                    {/* Tier 1: Employee Header (Click to expand subactivities) */}
                                                                    <div 
                                                                        onClick={() => setExpandedStaffId(isEmpExpanded ? null : staffKey)}
                                                                        className="flex items-center justify-between p-2.5 bg-slate-50/80 hover:bg-indigo-50/40 transition-colors cursor-pointer select-none"
                                                                    >
                                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                                            <div className="w-7 h-7 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center font-black text-xs shrink-0">
                                                                                {emp.namaLengkap.charAt(0)}
                                                                            </div>
                                                                            <div className="min-w-0">
                                                                                <span className="block text-[11px] font-black text-slate-800 leading-tight truncate">{emp.namaLengkap}</span>
                                                                                <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wide">
                                                                                    Tim {emp.subBidangNama} &bull; <span className="text-rose-600 font-black">{emp.items.length} Subkegiatan</span>
                                                                                </span>
                                                                            </div>
                                                                        </div>

                                                                        <div className="flex items-center gap-2 shrink-0">
                                                                            <span className="text-[9px] text-indigo-600 font-extrabold flex items-center gap-0.5 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100/60">
                                                                                {isEmpExpanded ? 'Tutup ▲' : 'Buka ▼'}
                                                                            </span>
                                                                        </div>
                                                                    </div>

                                                                    {/* Tier 2: Subactivities List */}
                                                                    {isEmpExpanded && (
                                                                        <div className="p-3 bg-white border-t border-slate-100 space-y-2.5">
                                                                            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                                                                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider">
                                                                                    Daftar Subkegiatan Belum Diunggah ({emp.items.length} Item)
                                                                                </span>
                                                                            </div>

                                                                            <div className="space-y-1.5 pt-0.5">
                                                                                {emp.items.map((sub, sIdx) => (
                                                                                    <div key={sIdx} className="flex items-start gap-2 p-2 bg-slate-50/90 rounded-lg text-[10px] text-slate-700 font-semibold leading-snug">
                                                                                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0 mt-1"></span>
                                                                                        <div>
                                                                                            {sub.code ? (
                                                                                                <span className="text-[9px] text-indigo-600 bg-indigo-50 font-black px-1.5 py-0.5 rounded mr-1.5 uppercase">
                                                                                                    {sub.code}
                                                                                                </span>
                                                                                            ) : null}
                                                                                            {sub.butirSkp}
                                                                                        </div>
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        });
                                                    })()}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        <div className="pt-4">
                            <button
                                onClick={() => {
                                    window.dispatchEvent(new CustomEvent('navigate-page', { detail: { page: 'skp' } }));
                                    onClose();
                                }}
                                className="w-full py-3.5 bg-[#5D45FD] hover:bg-[#4C36E2] text-white text-xs font-bold rounded-2xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-500/25 active:scale-[0.98]"
                            >
                                Buka Halaman SKP Saya
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}

                {/* B. Surat Approval Detail View */}
                {activeItem.type === 'SURAT' && (() => {
                    const doc = activeItem.data;
                    const isPending = doc.status !== 'APPROVED' && doc.status !== 'REJECTED' && doc.status !== 'RETURNED';
                    return (
                        <div className="space-y-6">
                            <div className="flex flex-col justify-between items-start gap-3 pb-4 border-b border-slate-100">
                                <div>
                                    <div className="flex items-center gap-2 mb-1.5">
                                        <span className={`px-2.5 py-0.5 text-[9px] font-black rounded-md tracking-wider uppercase ${
                                            doc.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-700' : 
                                            doc.status === 'RETURNED' ? 'bg-amber-100 text-amber-700' : 
                                            doc.status === 'REJECTED' ? 'bg-rose-100 text-rose-700' :
                                            'bg-amber-100 text-amber-700'
                                        }`}>
                                            {doc.status === 'APPROVED' ? 'Disetujui' : doc.status === 'RETURNED' ? 'Dikembalikan' : doc.status === 'REJECTED' ? 'Ditolak' : 'Menunggu TTD'}
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-bold">{new Date(doc.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                                    </div>
                                    <h3 className="text-base font-black text-slate-800 leading-tight">{doc.perihal || 'Dokumen Tanpa Perihal'}</h3>
                                </div>
                            </div>

                            {/* Meta Info */}
                            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                <div>
                                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-0.5">Pembuat Dokumen</span>
                                    <span className="text-xs font-bold text-slate-700">{doc.pembuat_nama}</span>
                                </div>
                                <div>
                                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-0.5">Pengusul</span>
                                    <span className="text-xs font-bold text-indigo-600">{doc.pengusul_nama}</span>
                                </div>
                                <div className="col-span-2 pt-2 border-t border-slate-200/50">
                                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-0.5">Peran Persetujuan Anda</span>
                                    <span className="text-xs font-bold text-slate-700 uppercase">{doc.role.replace('_', ' ')}</span>
                                </div>
                            </div>

                            {/* Progress Timeline */}
                            <div>
                                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Jalur Persetujuan</h4>
                                <div className="flex flex-wrap items-center gap-4 p-4 bg-white border border-slate-100 rounded-2xl shadow-xs">
                                    {(() => {
                                        const chain = doc.approval_chain && (typeof doc.approval_chain === 'string' ? JSON.parse(doc.approval_chain) : doc.approval_chain);
                                        return chain.sort((a: any, b: any) => a.urutan - b.urutan).map((step: any, idx: number) => (
                                            <div key={idx} className="flex items-center gap-2 group relative">
                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] shadow-sm z-10 border-2 border-white transition-all duration-300 ${
                                                    step.status === 'APPROVED' ? 'bg-emerald-500 text-white' : 
                                                    step.status === 'REJECTED' ? 'bg-rose-500 text-white' : 
                                                    step.status === 'RETURNED' ? 'bg-amber-500 text-white' : 
                                                    'bg-slate-100 text-slate-400 border-slate-200'
                                                }`} title={`${step.role}: ${step.approver_name}`}>
                                                    {step.status === 'APPROVED' ? <Check size={14} strokeWidth={3} /> : 
                                                     step.status === 'REJECTED' ? <X size={14} strokeWidth={3} /> : 
                                                     step.status === 'RETURNED' ? <RefreshCw size={12} strokeWidth={3} /> : 
                                                     <span className="font-bold">{step.urutan}</span>}
                                                </div>
                                                <div className="text-left leading-none pr-1">
                                                    <p className="text-[8px] font-black text-slate-400 uppercase tracking-tight">{step.role.replace('_', ' ')}</p>
                                                    <p className="text-[9px] font-bold text-slate-700 mt-0.5 max-w-[80px] truncate">{step.approver_name || 'Menunggu'}</p>
                                                </div>
                                                {idx < chain.length - 1 && (
                                                    <ChevronRight size={14} className="text-slate-300" />
                                                )}
                                            </div>
                                        ));
                                    })()}
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
                                <button
                                    onClick={async () => {
                                        let fullHtml = doc.isi_surat || '';
                                        let logoPath = undefined;
                                        try {
                                            const res = await api.internalInstansi.get(user.instansi_id);
                                            if (res.success && res.data && res.data.instansiDetail) {
                                                const inst = res.data.instansiDetail;
                                                logoPath = inst.logo_kop_path;
                                                const isCuti = (doc.perihal || '').toLowerCase().includes('cuti') || (doc.jenis_surat_nama || '').toLowerCase().includes('cuti');
                                                
                                                let template = null;
                                                if (doc.jenis_surat_id) {
                                                    const tRes = await api.suratTemplate.getById(doc.jenis_surat_id);
                                                    if (tRes.success) template = tRes.data;
                                                }

                                                 const useGlobal = !!template?.use_global_settings;
                                                 const source = useGlobal && globalSettings ? globalSettings : (template || doc);

                                                 const mTop = source.margin_top ?? 20;
                                                 const mBottom = source.margin_bottom ?? 20;
                                                 const mLeft = source.margin_left ?? 30;
                                                 const mRight = source.margin_right ?? 20;
                                                 const pSize = source.paper_size ?? 'A4';
                                                 const fSize = source.font_size ?? 12;
                                                 const lHeight = source.line_height ?? 1.5;
                                                 const tAlign = source.text_align ?? 'justify';

                                                let kopHtml = '';
                                                if (isCuti || template?.logo_path === 'none') {
                                                    kopHtml = `
                                                        <div style="text-align: left; font-weight: bold; margin-bottom: 2rem; text-transform: uppercase; line-height: 1.25;">
                                                            PEMERINTAH DAERAH KABUPATEN BOGOR<br/>
                                                            <span style="text-decoration: underline;">${String(inst?.nama_instansi_kop || inst?.instansi || '')}</span>
                                                        </div>
                                                    `;
                                                } else {
                                                    const lineStyle = template?.kop_line_style || 'double';
                                                    const lineWeight = template?.kop_line_weight || '3px';
                                                    const subTitle = template?.sub_title || inst?.alamat_instansi || '';
                                                    const fullLogoUrl = logoPath ? (logoPath.startsWith('http') ? logoPath : `${import.meta.env.VITE_API_URL || ''}${logoPath}`) : '';
                                                    
                                                    kopHtml = `
                                                        <div style="display: flex; align-items: center; justify-content: center; gap: 1.5rem; margin-bottom: 1.5rem; border-bottom: ${lineWeight} ${lineStyle === 'double' ? 'double' : 'solid'} #000; padding-bottom: 0.75rem;">
                                                            ${fullLogoUrl ? `<img src="${fullLogoUrl}" style="height: 80px; width: auto; object-fit: contain;" />` : ''}
                                                            <div style="text-align: center; flex: 1;">
                                                                <h1 style="font-size: 14pt; font-weight: bold; margin: 0; text-transform: uppercase; line-height: 1.2;">PEMERINTAH KABUPATEN BOGOR</h1>
                                                                <h2 style="font-size: 16pt; font-weight: 800; margin: 0; text-transform: uppercase; line-height: 1.2;">${String(inst?.nama_instansi_kop || inst?.instansi || '')}</h2>
                                                                <p style="font-size: 9pt; margin: 4px 0 0 0; line-height: 1.3; font-weight: 500;">${subTitle}</p>
                                                            </div>
                                                        </div>
                                                    `;
                                                }

                                                fullHtml = kopHtml + fullHtml;
                                                fullHtml = repairOldQrUrls(fullHtml, logoPath);
                                                
                                                setPreviewData({
                                                    isOpen: true,
                                                    html: fullHtml,
                                                    title: doc.perihal || 'Detail Surat',
                                                    zoom: 0.65,
                                                    surat_id: doc.surat_id,
                                                    approval_id: doc.id,
                                                    status: doc.status,
                                                    layout: {
                                                        marginTop: mTop,
                                                        marginBottom: mBottom,
                                                        marginLeft: mLeft,
                                                        marginRight: mRight,
                                                        paperSize: pSize,
                                                        fontSize: fSize,
                                                        lineHeight: lHeight,
                                                        textAlign: tAlign
                                                    }
                                                });
                                                fetchHistory(doc.surat_id);
                                            }
                                        } catch (error) {
                                            console.error('Failed to preview document', error);
                                        }
                                    }}
                                    className="w-full py-3 bg-[#5D45FD] hover:bg-[#4C36E2] text-white text-xs font-bold rounded-2xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-500/25 active:scale-[0.98]"
                                >
                                    <FileText size={15} />
                                    Buka & Pratinjau Dokumen Surat
                                </button>

                                {isPending ? (
                                    <div className="grid grid-cols-2 gap-3 mt-1">
                                        <button
                                            onClick={() => setActionModal({ isOpen: true, type: 'RETURN', id: doc.id })}
                                            disabled={processingId === doc.id}
                                            className="py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                                        >
                                            <RefreshCw size={13} className="text-slate-400" />
                                            Kembalikan
                                        </button>
                                        <button
                                            onClick={() => setActionModal({ isOpen: true, type: 'REJECT', id: doc.id })}
                                            disabled={processingId === doc.id}
                                            className="py-2.5 bg-white border border-red-100 hover:bg-red-50 text-red-600 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                                        >
                                            <XCircle size={14} className="text-red-500" />
                                            Tolak
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center p-3 bg-slate-50 rounded-2xl border border-slate-100 mt-2">
                                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Status Persetujuan Anda</span>
                                        <div className="flex items-center gap-1.5 text-emerald-600 font-bold text-xs">
                                            <CheckCircle size={14} className="text-emerald-500" />
                                            Selesai Diproses ({doc.status === 'APPROVED' ? 'Disetujui' : doc.status === 'REJECTED' ? 'Ditolak' : 'Dikembalikan'})
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })()}

                {/* B.5. Lengkapi Berkas Detail View */}
                {activeItem.type === 'LENGKAPI_BERKAS' && (() => {
                    const tagihans = activeItem.data || [];
                    
                    if (tagihans.length === 0) {
                        return (
                            <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                                <CheckCircle size={48} className="text-emerald-500 mb-3" />
                                <span className="text-sm font-bold text-slate-700">Semua Berkas Sudah Lengkap</span>
                                <span className="text-xs text-slate-450 mt-1">Terima kasih, tidak ada tagihan dokumen yang tersisa.</span>
                            </div>
                        );
                    }

                    const groupedMap: { [key: number]: { kegiatanId: number; kegiatanNama: string; items: any[] } } = {};
                    tagihans.forEach((n: any) => {
                        const info = getKegiatanInfo(n.message, n.link);
                        if (!groupedMap[info.kegiatanId]) {
                            groupedMap[info.kegiatanId] = {
                                kegiatanId: info.kegiatanId,
                                kegiatanNama: info.kegiatanNama,
                                items: []
                            };
                        }
                        groupedMap[info.kegiatanId].items.push({
                            ...n,
                            docType: info.docType,
                            docLabel: getDocTypeLabel(info.docType)
                        });
                    });

                    const groupedKegiatans = Object.values(groupedMap);
                    
                    return (
                        <div className="max-w-2xl mx-auto space-y-6 py-4">
                            <div className="flex flex-col items-center text-center">
                                <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mb-4 text-rose-500 shadow-sm border border-rose-100">
                                    <AlertTriangle size={32} />
                                </div>
                                <h3 className="text-lg font-black text-slate-800">Lengkapi Berkas Kegiatan</h3>
                                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                                    Silakan lengkapi berkas untuk masing-masing kegiatan di bawah ini atau tandai sebagai tidak tersedia.
                                </p>
                            </div>

                            <div className="space-y-3">
                                {groupedKegiatans.map((kg) => {
                                    const isExpanded = expandedKegiatanId === kg.kegiatanId;
                                    return (
                                        <div key={kg.kegiatanId} className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
                                            {/* Tier 1: Kegiatan Header (Click to expand) */}
                                            <div 
                                                onClick={() => setExpandedKegiatanId(isExpanded ? null : kg.kegiatanId)}
                                                className="flex items-center justify-between p-3 bg-slate-50/80 hover:bg-indigo-50/40 transition-colors cursor-pointer select-none"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="w-8 h-8 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center font-black text-xs shrink-0 border border-rose-100">
                                                        <FileText size={16} />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <span className="block text-xs font-extrabold text-slate-800 leading-tight line-clamp-2" title={kg.kegiatanNama}>
                                                            {kg.kegiatanNama}
                                                        </span>
                                                        <span className="block text-[9px] font-bold text-slate-450 uppercase tracking-wide">
                                                            Belum Lengkap &bull; <span className="text-rose-600 font-black">{kg.items.length} Berkas</span>
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0 ml-2">
                                                    <span className="text-[9px] text-indigo-600 font-extrabold flex items-center gap-0.5 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100/60">
                                                        {isExpanded ? 'Tutup ▲' : 'Buka ▼'}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Tier 2: Documents list */}
                                            {isExpanded && (
                                                <div className="p-3 bg-white border-t border-slate-100 space-y-3">
                                                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                                                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider">
                                                            Daftar Berkas yang Harus Dilengkapi
                                                        </span>
                                                    </div>

                                                    <div className="space-y-2.5">
                                                        {kg.items.map((n: any) => {
                                                            const isProcessingThisDoc = processingExemptId === n.id;
                                                            return (
                                                                <div key={`tagihan-card-${n.id}`} className="bg-slate-50/90 hover:bg-slate-100/70 p-3 rounded-xl border border-slate-150 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                                    <div className="flex gap-2.5 items-start min-w-0">
                                                                        <div className="p-2 bg-rose-50 text-rose-600 rounded-lg shrink-0 mt-0.5 border border-rose-100">
                                                                            <FileText size={14} />
                                                                        </div>
                                                                        <div className="min-w-0">
                                                                            <span className="text-[9px] font-black text-rose-500 uppercase tracking-widest block mb-0.5">{n.docLabel}</span>
                                                                            <p className="text-[11px] font-bold text-slate-700 leading-snug">{n.message}</p>
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex gap-2 shrink-0 sm:self-center">
                                                                        <button
                                                                            onClick={() => {
                                                                                sessionStorage.setItem('kegiatan_auto_open_id', String(kg.kegiatanId));
                                                                                window.dispatchEvent(new CustomEvent('navigate-page', { detail: { page: 'isi-kegiatan' } }));
                                                                                onClose();
                                                                            }}
                                                                            className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold uppercase tracking-wider rounded-lg flex items-center gap-1 transition-all active:scale-[0.98] cursor-pointer"
                                                                        >
                                                                            Ya, Ada
                                                                        </button>
                                                                        <button
                                                                            onClick={async () => {
                                                                                const currentKegiatanId = kg.kegiatanId;
                                                                                setProcessingExemptId(n.id);
                                                                                const toastId = toast.loading('Memproses...');
                                                                                try {
                                                                                    const res = await api.kegiatanManajemen.exemptDocument(kg.kegiatanId, n.docType);
                                                                                    if (res.success) {
                                                                                        await api.notifications.markRead(n.id);
                                                                                        window.dispatchEvent(new CustomEvent('notification-update'));
                                                                                        const updatedList = tagihans.filter((item: any) => item.id !== n.id);
                                                                                        
                                                                                        // Tetap pertahankan kegiatan tetap expand
                                                                                        const remainingForCurrent = updatedList.filter((item: any) => {
                                                                                            const info = getKegiatanInfo(item.message, item.link);
                                                                                            return info.kegiatanId === currentKegiatanId;
                                                                                        });

                                                                                        if (remainingForCurrent.length > 0) {
                                                                                            setExpandedKegiatanId(currentKegiatanId);
                                                                                        } else if (updatedList.length > 0) {
                                                                                            const nextInfo = getKegiatanInfo(updatedList[0].message, updatedList[0].link);
                                                                                            setExpandedKegiatanId(!isNaN(nextInfo.kegiatanId) ? nextInfo.kegiatanId : null);
                                                                                        } else {
                                                                                            setExpandedKegiatanId(null);
                                                                                        }

                                                                                        setActiveItem({ ...activeItem, data: updatedList });
                                                                                        toast.success('Dokumen berhasil ditandai sebagai Tidak Ada', { id: toastId });
                                                                                    } else {
                                                                                        toast.error(res.message || 'Gagal menandai dokumen', { id: toastId });
                                                                                    }
                                                                                } catch (err: any) {
                                                                                    console.error('Failed to mark document as exempt:', err);
                                                                                    toast.error(`Terjadi kesalahan: ${err?.message || 'Gagal'}`, { id: toastId });
                                                                                } finally {
                                                                                    setProcessingExemptId(null);
                                                                                }
                                                                            }}
                                                                            disabled={isProcessingThisDoc}
                                                                            className={`px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold uppercase tracking-wider rounded-lg flex items-center gap-1 transition-all active:scale-[0.98] cursor-pointer ${isProcessingThisDoc ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                                        >
                                                                            {isProcessingThisDoc ? 'Memproses...' : 'Tidak Ada'}
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })()}

                {/* B.6. Jadwal Lapangan Approval Detail View */}
                {activeItem.type === 'JADWAL' && (() => {
                    const jadwal = activeItem.data;
                    const teams: any[] = jadwal.teams || [];
                    const uniqueTeamNames = Array.from(new Set(teams.map((t: any) => (t.nama_tim || '').trim()).filter(Boolean)));
                    const uniqueTeamsCount = uniqueTeamNames.length || jadwal.total_unique_teams || jadwal.total_teams || teams.length;
                    const uniqueDates = Array.from(new Set(teams.map((t: any) => t.tanggal_mulai).filter(Boolean)));
                    const uniqueDaysCount = uniqueDates.length || jadwal.total_days || (teams.length > 0 ? 1 : 0);
                    const totalSchedules = teams.length;

                    const handleApprove = async () => {
                        if (!confirm(`Apakah Anda yakin ingin menyetujui dan menerbitkan jadwal kegiatan "${jadwal.nama_kegiatan}" ke Logbook seluruh petugas?`)) return;
                        setProcessingJadwalAction(true);
                        const toastId = toast.loading('Memproses persetujuan jadwal...');
                        try {
                            const res = await api.draftJadwal.approve(jadwal.id, { catatan: jadwalCatatanApprove });
                            if (res.success) {
                                toast.success(res.message || 'Jadwal berhasil disetujui!', { id: toastId });
                                window.dispatchEvent(new CustomEvent('notification-update'));
                                window.dispatchEvent(new CustomEvent('jadwal-approval-update'));
                                setActiveItem(null);
                            } else {
                                toast.error(res.message || 'Gagal menyetujui jadwal', { id: toastId });
                            }
                        } catch (err: any) {
                            toast.error(err.message || 'Terjadi kesalahan sistem', { id: toastId });
                        } finally {
                            setProcessingJadwalAction(false);
                        }
                    };

                    const handleReject = async () => {
                        if (!jadwalRejectReason.trim()) {
                            toast.error('Mohon isi alasan atau catatan revisi jadwal!');
                            return;
                        }
                        setProcessingJadwalAction(true);
                        const toastId = toast.loading('Mengembalikan jadwal ke pembuat...');
                        try {
                            const res = await api.draftJadwal.reject(jadwal.id, { reason: jadwalRejectReason });
                            if (res.success) {
                                toast.success(res.message || 'Jadwal berhasil dikembalikan untuk direvisi', { id: toastId });
                                setJadwalRejectModal(false);
                                setJadwalRejectReason('');
                                window.dispatchEvent(new CustomEvent('notification-update'));
                                window.dispatchEvent(new CustomEvent('jadwal-approval-update'));
                                setActiveItem(null);
                            } else {
                                toast.error(res.message || 'Gagal mengembalikan jadwal', { id: toastId });
                            }
                        } catch (err: any) {
                            toast.error(err.message || 'Terjadi kesalahan sistem', { id: toastId });
                        } finally {
                            setProcessingJadwalAction(false);
                        }
                    };

                    return (
                        <div className="max-w-2xl mx-auto space-y-6 py-2">
                            {/* Header / Hero */}
                            <div className="bg-gradient-to-br from-violet-50 via-white to-indigo-50/30 p-5 rounded-2xl border border-violet-100 shadow-2xs">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        <div className="w-11 h-11 bg-violet-600 text-white rounded-xl flex items-center justify-center shadow-md shadow-violet-200 shrink-0">
                                            <Calendar size={22} />
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-black uppercase tracking-wider text-violet-700 bg-violet-100/80 px-2 py-0.5 rounded-md">
                                                Verifikasi & Persetujuan Jadwal
                                            </span>
                                            <h2 className="text-base font-black text-slate-800 mt-1 leading-snug">
                                                {jadwal.nama_kegiatan}
                                            </h2>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4 pt-3 border-t border-violet-100/80 text-xs">
                                    <div>
                                        <span className="text-[9px] font-bold text-slate-400 block uppercase">Pengusul</span>
                                        <span className="font-extrabold text-slate-700">{jadwal.pembuat_nama || 'Staf'}</span>
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold text-slate-400 block uppercase">Bidang</span>
                                        <span className="font-extrabold text-slate-700 truncate block">{jadwal.bidang_nama || 'Bidang Terkait'}</span>
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold text-slate-400 block uppercase">Jenis Kegiatan</span>
                                        <span className="font-extrabold text-slate-700 truncate block">{jadwal.jenis_kegiatan_nama || 'Dinas Luar'}</span>
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold text-slate-400 block uppercase">Susunan Tim</span>
                                        <span className="font-extrabold text-violet-700">{uniqueTeamsCount} Tim</span>
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold text-slate-400 block uppercase">Durasi Kegiatan</span>
                                        <span className="font-extrabold text-emerald-700">{uniqueDaysCount} Hari {totalSchedules > uniqueTeamsCount ? `(${totalSchedules} Sesi)` : ''}</span>
                                    </div>
                                </div>
                            </div>

                            {/* List Tim & Rincian Penugasan */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                        <Layers size={14} className="text-violet-600" />
                                        Rincian Penugasan Lapangan ({uniqueTeamsCount} Tim &bull; {uniqueDaysCount} Hari Kegiatan &bull; {totalSchedules} Sesi Penugasan)
                                    </h4>
                                </div>

                                <div className="space-y-3">
                                    {teams.map((t, idx) => (
                                        <div key={t.id || idx} className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs hover:border-violet-200 transition-all">
                                            <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100">
                                                <span className="font-black text-xs text-slate-800 flex items-center gap-2">
                                                    <span className="w-5 h-5 rounded-md bg-violet-100 text-violet-700 flex items-center justify-center text-[10px]">
                                                        {idx + 1}
                                                    </span>
                                                    {t.nama_tim}
                                                </span>
                                                <span className="text-[11px] font-extrabold text-slate-600 flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-lg">
                                                    <Clock size={11} className="text-slate-400" />
                                                    {t.tanggal_mulai ? new Date(t.tanggal_mulai).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Tanggal Belum Diatur'}
                                                </span>
                                            </div>

                                            <div className="space-y-2 text-xs">
                                                <div className="flex items-start gap-1.5 text-slate-600">
                                                    <MapPin size={13} className="text-rose-500 shrink-0 mt-0.5" />
                                                    <span className="font-bold text-slate-700">
                                                        Kec. {t.kecamatan_nama || 'Belum dipilih'} {t.lokasi_detail ? ` - ${t.lokasi_detail}` : ''}
                                                    </span>
                                                </div>

                                                <div>
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                                        Petugas Ditugaskan ({t.officers?.length || 0}):
                                                    </span>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {(t.officers && t.officers.length > 0) ? (
                                                            t.officers.map((off: any) => (
                                                                <span key={off.id} className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-bold text-[10px] border border-slate-200/80">
                                                                    <Users size={10} className="text-slate-400" />
                                                                    {off.nama_lengkap}
                                                                </span>
                                                            ))
                                                        ) : (
                                                            <span className="text-amber-600 text-[10px] italic">Belum ada petugas dipilih</span>
                                                        )}
                                                    </div>
                                                </div>

                                                {t.keterangan && (
                                                    <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg italic">
                                                        &ldquo;{t.keterangan}&rdquo;
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Catatan Persetujuan Optional */}
                            {showCatatanInput && (
                                <div className="p-3 bg-violet-50/50 border border-violet-200 rounded-xl space-y-1.5 animate-in fade-in duration-200">
                                    <label className="text-[11px] font-extrabold text-slate-700 block">
                                        Catatan Persetujuan (Opsional):
                                    </label>
                                    <input 
                                        type="text"
                                        value={jadwalCatatanApprove}
                                        onChange={e => setJadwalCatatanApprove(e.target.value)}
                                        placeholder="Contoh: Disetujui, laksanakan sesuai SOP dan protokol dinas."
                                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-violet-500 font-medium"
                                    />
                                </div>
                            )}

                            {/* Action Bar */}
                            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-center gap-2.5">
                                <button
                                    onClick={handleApprove}
                                    disabled={processingJadwalAction}
                                    className="w-full sm:flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-md shadow-emerald-200 flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                                >
                                    <Check size={16} strokeWidth={3} />
                                    <span>Setujui & Terbitkan ke Logbook</span>
                                </button>

                                <div className="flex items-center gap-2 w-full sm:w-auto">
                                    {!showCatatanInput && (
                                        <button
                                            onClick={() => setShowCatatanInput(true)}
                                            className="px-3 py-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl transition-all"
                                            title="Tambah Catatan Persetujuan"
                                        >
                                            + Catatan
                                        </button>
                                    )}
                                    <button
                                        onClick={() => setJadwalRejectModal(true)}
                                        disabled={processingJadwalAction}
                                        className="w-full sm:w-auto px-4 py-3 bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                                    >
                                        <X size={15} />
                                        <span>Kembalikan</span>
                                    </button>
                                </div>
                            </div>

                            {/* Modal Input Catatan Pengembalian (Revisi) */}
                            {jadwalRejectModal && (
                                <div className="fixed inset-0 z-[100150] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
                                    <div className="bg-white w-full max-w-md rounded-2xl p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
                                        <div className="flex items-center justify-between pb-2 border-b border-slate-150">
                                            <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                                                <AlertTriangle size={16} className="text-rose-500" />
                                                Kembalikan Jadwal untuk Revisi
                                            </h3>
                                            <button onClick={() => setJadwalRejectModal(false)} className="text-slate-400 hover:text-slate-600">
                                                <X size={18} />
                                            </button>
                                        </div>
                                        <p className="text-xs text-slate-500">
                                            Berikan catatan atau instruksi perbaikan kepada <strong>{jadwal.pembuat_nama || 'pembuat jadwal'}</strong>:
                                        </p>
                                        <textarea
                                            value={jadwalRejectReason}
                                            onChange={e => setJadwalRejectReason(e.target.value)}
                                            placeholder="Tuliskan catatan perbaikan (contoh: Petugas tim 2 sedang bertugas di kegiatan lain, mohon diganti)..."
                                            rows={4}
                                            className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-rose-400 font-medium"
                                            autoFocus
                                        />
                                        <div className="flex justify-end gap-2 pt-2">
                                            <button
                                                onClick={() => setJadwalRejectModal(false)}
                                                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                                            >
                                                Batal
                                            </button>
                                            <button
                                                onClick={handleReject}
                                                disabled={processingJadwalAction || !jadwalRejectReason.trim()}
                                                className="px-4 py-2 text-xs font-black text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-xl shadow-sm transition-all"
                                            >
                                                Kirim Pengembalian
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })()}

                {/* C. Notification Detail View */}
                {activeItem.type === 'NOTIF' && (() => {
                    const n = activeItem.data;
                    const isKegiatanNotif = n.type === 'tagihan_dokumen' && n.link && n.link.startsWith('kegiatan:');
                    
                    if (isKegiatanNotif) {
                        const parts = n.link.split(':');
                        const docType = parts[2];
                        const docLabel = getDocTypeLabel(docType);
                        
                        if (loadingLinked) {
                            return (
                                <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                                    <Loader2 className="animate-spin text-indigo-500 mb-2" size={24} />
                                    <span className="text-xs font-bold">Memuat info kegiatan...</span>
                                </div>
                            );
                        }
                        
                        const isUploaded = isDocumentAlreadyUploaded();
                        const isExempted = isDocumentExempted();
                        
                        if (isUploaded || isExempted) {
                            return (
                                <div className="max-w-xl mx-auto space-y-6 py-4">
                                    <div className="flex flex-col items-center text-center">
                                        <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mb-4 text-emerald-500 shadow-sm border border-emerald-100">
                                            <CheckCircle size={32} />
                                        </div>
                                        <h3 className="text-lg font-black text-slate-800">{n.title}</h3>
                                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1">{new Date(n.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                                        <p className="text-xs text-slate-600 mt-4 leading-relaxed bg-emerald-50/5 p-4 rounded-2xl border border-emerald-100/35 text-center w-full font-extrabold text-emerald-800">
                                            {isUploaded 
                                                ? `✓ Dokumen "${docLabel}" sudah lengkap (telah diunggah oleh pihak lain / admin).`
                                                : `✓ Dokumen "${docLabel}" telah ditandai sebagai "Tidak Tersedia".`
                                            }
                                        </p>
                                    </div>

                                    <div className="pt-4">
                                        <button
                                            onClick={async () => {
                                                await api.notifications.markRead(n.id);
                                                window.dispatchEvent(new CustomEvent('notification-update'));
                                                setActiveItem(null);
                                            }}
                                            className="w-full py-3.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                                        >
                                            <Check size={14} strokeWidth={3} />
                                            Tandai Telah Dibaca
                                        </button>
                                    </div>
                                </div>
                            );
                        }
                        
                        return (
                            <div className="max-w-xl mx-auto space-y-6 py-4">
                                <div className="flex flex-col items-center text-center">
                                    <div className="w-16 h-16 bg-[#5D45FD]/10 rounded-full flex items-center justify-center mb-4 text-[#5D45FD] shadow-sm border border-[#5D45FD]/20">
                                        <Bell size={32} />
                                    </div>
                                    <h3 className="text-sm font-extrabold text-slate-400 uppercase tracking-widest">Tagihan Dokumen: {docLabel}</h3>
                                    <h2 className="text-base font-black text-slate-800 mt-2 leading-snug">
                                        Dokumen {docLabel} belum diunggah untuk kegiatan &ldquo;{linkedActivity?.nama_kegiatan || '...'}&rdquo;.
                                    </h2>
                                    <p className="text-xs font-extrabold text-[#5D45FD] mt-4 leading-relaxed bg-[#5D45FD]/5 p-4 rounded-2xl border border-[#5D45FD]/10 text-center w-full">
                                        Apakah kegiatan ini menggunakan {docLabel.toLowerCase()}?
                                    </p>
                                </div>

                                <div className="flex justify-center gap-3 pt-4">
                                    <button
                                        onClick={() => {
                                            if (linkedActivity) {
                                                sessionStorage.setItem('kegiatan_auto_open_id', String(linkedActivity.id));
                                                window.dispatchEvent(new CustomEvent('navigate-page', { detail: { page: 'isi-kegiatan' } }));
                                            }
                                            onClose();
                                        }}
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold uppercase tracking-wider rounded-lg flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                                    >
                                        Ya, Ada
                                    </button>
                                    <button
                                        onClick={async () => {
                                            if (!linkedActivity) return;
                                            setMarkingExempt(true);
                                            const toastId = toast.loading('Memproses...');
                                            try {
                                                const res = await api.kegiatanManajemen.exemptDocument(linkedActivity.id, docType);
                                                if (res.success) {
                                                    await api.notifications.markRead(n.id);
                                                    window.dispatchEvent(new CustomEvent('notification-update'));
                                                    const resDetail = await api.kegiatanManajemen.getById(linkedActivity.id);
                                                    if (resDetail.success) {
                                                        setLinkedActivity(resDetail.data);
                                                    }
                                                    toast.success('Dokumen berhasil ditandai sebagai Tidak Ada', { id: toastId });
                                                } else {
                                                    toast.error(res.message || 'Gagal menandai dokumen', { id: toastId });
                                                }
                                            } catch (err) {
                                                console.error('Failed to mark document as exempt:', err);
                                                toast.error(`Terjadi kesalahan: ${err.message}`, { id: toastId });
                                            } finally {
                                                setMarkingExempt(false);
                                            }
                                        }}
                                        disabled={markingExempt}
                                        className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold uppercase tracking-wider rounded-lg flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                                    >
                                        {markingExempt ? 'Memproses...' : 'Tidak Ada'}
                                    </button>
                                </div>
                            </div>
                        );
                    }
                    
                    return (
                        <div className="max-w-xl mx-auto space-y-6 py-4">
                            <div className="flex flex-col items-center text-center">
                                <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mb-4 text-rose-500 shadow-sm border border-rose-100">
                                    <Bell size={32} />
                                </div>
                                <h3 className="text-lg font-black text-slate-800">{n.title}</h3>
                                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1">{new Date(n.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                                <p className="text-xs text-slate-600 mt-4 leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-100 text-left w-full">
                                    {n.message}
                                </p>
                            </div>

                            <div className="pt-4 space-y-2">
                                {n.link && n.link.startsWith('draft:') && (
                                    <button
                                        onClick={() => {
                                            const draftId = n.link.split(':')[1];
                                            if (draftId) sessionStorage.setItem('draft_auto_open_id', draftId);
                                            window.dispatchEvent(new CustomEvent('navigate-page', { detail: { page: 'draft-jadwal' } }));
                                            onClose();
                                        }}
                                        className="w-full py-3 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                                    >
                                        <Calendar size={15} />
                                        Buka Draft Jadwal Kegiatan
                                    </button>
                                )}
                                {n.link && n.link.startsWith('kegiatan:') && !isKegiatanNotif && (
                                    <button
                                        onClick={() => {
                                            const kegiatanId = n.link.split(':')[1];
                                            if (kegiatanId) sessionStorage.setItem('kegiatan_auto_open_id', kegiatanId);
                                            window.dispatchEvent(new CustomEvent('navigate-page', { detail: { page: 'isi-kegiatan' } }));
                                            onClose();
                                        }}
                                        className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                                    >
                                        <Calendar size={15} />
                                        Lihat Jadwal di Kalender Kegiatan
                                    </button>
                                )}
                                <button
                                    onClick={async () => {
                                        await api.notifications.markRead(n.id);
                                        window.dispatchEvent(new CustomEvent('notification-update'));
                                        setActiveItem(null);
                                    }}
                                    className="w-full py-3.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                                >
                                    <Check size={14} strokeWidth={3} />
                                    Tandai Telah Dibaca
                                </button>
                            </div>
                        </div>
                    );
                })()}
            </div>
        </div>
    );
}
