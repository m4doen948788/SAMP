export interface KksPeriode {
  id: number;
  tahun: number;
  nama_periode: string;
  status: 'draft' | 'buka_pengisian' | 'masa_verifikasi' | 'selesai' | 'arsip';
  tanggal_mulai_pengisian?: string | null;
  tanggal_selesai_pengisian?: string | null;
  target_predikat?: string;
  keterangan?: string | null;
}

export interface KksStats {
  totalIndikator: number;
  totalDiisi: number;
  totalVerifikasi: number;
  totalBerkas: number;
  persentaseKeterisian: number;
  persentaseVerifikasi: number;
  rataRataSkor: number;
  predikat: string;
}

export interface KksTatanan {
  id: number;
  tahun: number;
  nomor_tatanan: number;
  kode_tatanan: string;
  nama_tatanan: string;
  deskripsi?: string | null;
  bobot: number;
  icon: string;
  warna_tema: string;
  urutan: number;
  total_indikator?: number;
  total_tugas_opd?: number;
  total_diisi?: number;
  total_disetujui?: number;
  avg_skor?: number;
  persentase?: number;
}

export interface KksKriteria {
  id: number;
  indikator_id: number;
  skor: number;
  kriteria: string;
  urutan: number;
}

export interface KksBuktiDukung {
  id: number;
  penilaian_id: number;
  tipe_sumber: 'file_upload' | 'link_url';
  tahun_dokumen?: number;
  nama_berkas: string;
  file_path?: string | null;
  url_external?: string | null;
  ukuran_file?: number | null;
  ekstensi?: string | null;
  hash?: string | null;
  dokumen_id?: number | null;
  keterangan?: string | null;
  uploaded_by?: number | null;
  created_at: string;
}

export interface KksPustakaItem {
  id: number;
  nama_file: string;
  nama_asli_unggah?: string;
  path: string;
  ukuran?: number;
  hash?: string;
  uploaded_at: string;
  uploader_nama: string;
  is_kks: number | boolean;
  tematik_names?: string;
}

export interface KksCatatanItem {
  id: number;
  tahun: number;
  indikator_id: number;
  user_id: number;
  instansi_id?: number | null;
  penulis_nama: string;
  penulis_instansi?: string | null;
  is_bapperida: number;
  catatan: string;
  created_at: string;
  updated_at?: string;
}

export interface KksIndikator {
  id: number;
  tahun: number;
  tatanan_id: number;
  nama_tatanan?: string;
  nomor_tatanan?: number;
  tatanan_warna?: string;
  nomor_indikator: string;
  nama_indikator: string;
  definisi_operasional?: string | null;
  sumber_data?: string | null;
  bukti_dukung_dibutuhkan?: string | null;
  instansi_pengampu_id?: number | null;
  instansi_pengampu_nama?: string | null;
  crosscutting_instansi_ids?: string | null;
  catatan_khusus?: string | null;
  urutan: number;
  // Relasi pengisian mandiri / penilaian KKS
  penilaian_id?: number | null;
  skor_provinsi?: number | null;
  skor_nasional?: number | null;
  skor_mandiri?: number | null;
  catatan?: string | null;
  catatan_opd?: string | null;
  status_pengisian?: 'belum_diisi' | 'draft' | 'siap_verifikasi';
  submitted_at?: string | null;
  // Relasi verifikasi
  verifikasi_id?: number | null;
  skor_verifikasi?: number | null;
  status_verifikasi?: 'menunggu' | 'disetujui' | 'perlu_perbaikan' | 'ditolak' | null;
  catatan_rekomendasi?: string | null;
  verified_at?: string | null;
  // List sub-data
  kriteria_skala: KksKriteria[];
  bukti_dukung_list: KksBuktiDukung[];
  catatan_list?: KksCatatanItem[];
}

export interface KksLeaderboardOpd {
  rank: number;
  instansi_id: number;
  nama_opd: string;
  singkatan_opd: string;
  total_indikator: number;
  total_diisi: number;
  total_bukti: number;
  total_bukti_2025?: number;
  total_bukti_2026?: number;
  total_disetujui: number;
  total_revisi: number;
  persentase_upload: number;
  avg_skor: number;
}

export interface KksOpdPic {
  penugasan_id?: number;
  id: number;
  instansi_id?: number;
  peran?: string;
  kode_program?: string;
  nama_lengkap: string;
  nip?: string | null;
  email?: string | null;
  no_hp?: string | null;
  jabatan_nama?: string | null;
  bidang_nama?: string | null;
  bidang_singkatan?: string | null;
  username?: string | null;
  tipe_user_id?: number | null;
}

export interface KksOpdProfileIndikator {
  id: number;
  tahun: number;
  tatanan_id: number;
  nomor_tatanan: number;
  nama_tatanan: string;
  nomor_indikator: string;
  nama_indikator: string;
  instansi_pengampu_id?: number | null;
  crosscutting_instansi_ids?: string | null;
  is_pengampu_utama: number;
  penilaian_id?: number | null;
  skor_provinsi?: number | null;
  skor_nasional?: number | null;
  skor_mandiri?: number | null;
  catatan?: string | null;
  total_bukti: number;
  total_bukti_2025: number;
  total_bukti_2026: number;
}

export interface KksOpdProfileData {
  instansi: {
    id: number;
    nama: string;
    singkatan: string;
  };
  tahun: number;
  can_manage_pic?: boolean;
  pics: KksOpdPic[];
  summary: {
    total_indikator: number;
    total_pengampu_utama: number;
    total_crosscutting: number;
    total_terisi_berkas: number;
    persentase_keterisian: number;
    total_bukti: number;
    total_bukti_2025: number;
    total_bukti_2026: number;
    avg_skor: number;
  };
  indikator: KksOpdProfileIndikator[];
}

export interface KksLaporanTatananRow {
  tatanan_id: number;
  nomor_tatanan: number;
  nama_tatanan: string;
  urutan: number;
  total_indikator: number;
  total_diisi: number;
  total_bukti: number;
  total_bukti_2025: number;
  total_bukti_2026: number;
  persentase_upload: number;
  avg_skor: number;
}

export interface KksLaporanOpdRow {
  instansi_id: number;
  singkatan_opd: string;
  nama_opd: string;
  total_indikator: number;
  total_diisi: number;
  total_bukti: number;
  total_bukti_2025: number;
  total_bukti_2026: number;
  persentase_upload: number;
  avg_skor: number;
}

export interface KksLaporanMatrixRow extends KksLaporanTatananRow {
  instansi_id: number;
  singkatan_opd: string;
  nama_opd: string;
}

export interface KksLaporanKeterisianData {
  tahun: number;
  scoped_instansi_id: number | null;
  per_tatanan: KksLaporanTatananRow[];
  per_opd: KksLaporanOpdRow[];
  tatanan_x_opd: KksLaporanMatrixRow[];
}
