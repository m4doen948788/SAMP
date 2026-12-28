import React, { useEffect } from 'react';
import { AlertCircle } from 'lucide-react';

export interface DuplicateFileInfo {
    id: number;
    nama_file_saat_ini: string;
    nama_asli_unggah: string;
    is_same_content?: boolean;
    can_replace?: boolean;
    queueIndex?: number;
}

interface DuplicateFileModalProps {
    duplicateError: DuplicateFileInfo | null;
    replacing: boolean;
    onClose: () => void;
    onReplace: () => void;
    zIndexClass?: string;
}

export const DuplicateFileModal: React.FC<DuplicateFileModalProps> = ({
    duplicateError,
    replacing,
    onClose,
    onReplace,
    zIndexClass = 'z-[20000]',
}) => {
    useEffect(() => {
        if (!duplicateError) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [duplicateError]);

    if (!duplicateError) return null;

    return (
        <div
            onClick={() => { if (!replacing) onClose(); }}
            className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300`}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md border border-rose-100 animate-in zoom-in-95 duration-300 overflow-hidden"
            >
                <div className="bg-rose-50 p-8 flex flex-col items-center text-center gap-4">
                    <div className="w-20 h-20 bg-white rounded-3xl shadow-xl shadow-rose-100 flex items-center justify-center text-rose-500 mb-2">
                        <AlertCircle size={40} strokeWidth={2.5} />
                    </div>
                    <h3 className="text-xl font-black text-slate-800 tracking-tight">Upload Terblokir</h3>
                    <p className="text-sm font-bold text-rose-600/80 leading-relaxed px-4">
                        File yang sama telah ada di sistem
                    </p>
                    <div className="w-full bg-white/60 backdrop-blur-sm border border-rose-100 p-4 rounded-2xl space-y-2">
                        <div className="text-left">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Nama Asli File Saat Diunggah</span>
                            <span className="text-xs font-bold text-slate-700 break-all">{duplicateError.nama_asli_unggah}</span>
                        </div>
                        <div className="h-px bg-rose-100/50 w-full" />
                        <div className="text-left">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Nama Visual Saat Ini</span>
                            <span className="text-xs font-bold text-slate-700 break-all">{duplicateError.nama_file_saat_ini}</span>
                        </div>
                    </div>
                    {duplicateError.can_replace ? (
                        <p className="text-[11px] font-medium text-slate-600 leading-relaxed px-2">
                            Anda dapat mengganti file lama dengan file baru ini. File lama akan dipindahkan ke tempat sampah dan seluruh tautan (Kegiatan, SKP, Logbook, Surat) akan otomatis diperbarui beserta riwayatnya.
                        </p>
                    ) : (
                        <p className="text-[11px] font-bold text-slate-500 leading-relaxed px-2">
                            {duplicateError.is_same_content
                                ? 'Isi file sama persis dengan dokumen yang sudah ada di sistem.'
                                : 'Anda tidak memiliki otorisasi untuk mengganti file ini. Hubungi admin instansi Anda.'}
                        </p>
                    )}
                    <div className="w-full flex gap-2 mt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={replacing}
                            className="flex-1 py-3.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-black text-xs uppercase tracking-widest rounded-2xl transition-all active:scale-[0.98] disabled:opacity-50"
                        >
                            Tutup
                        </button>
                        {duplicateError.can_replace && (
                            <button
                                type="button"
                                onClick={onReplace}
                                disabled={replacing}
                                className="flex-1 py-3.5 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-rose-600/20 transition-all active:scale-[0.98] disabled:opacity-50"
                            >
                                {replacing ? 'Mengganti...' : 'Ganti File Lama'}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
