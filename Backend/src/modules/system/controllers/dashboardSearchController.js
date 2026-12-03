const pool = require('../../../config/db');

const dashboardSearchController = {
    search: async (req, res) => {
        try {
            const rawQ = (req.query.q || '').toString().trim();
            if (rawQ.length < 2) {
                return res.json({
                    success: true,
                    data: {
                        dokumen: [],
                        links: [],
                        data_makro: [],
                        notulen: [],
                        surat: [],
                        pegawai: [],
                        kegiatan: []
                    }
                });
            }

            const like = `%${rawQ}%`;
            const userId = req.user?.id || 0;
            const tipeUserId = Number(req.user?.tipe_user_id || 0);
            const isSuperAdmin = tipeUserId === 1 ? 1 : 0;
            const instansiId = req.user?.instansi_id || 0;

            const safeQuery = async (sql, params) => {
                try {
                    const [rows] = await pool.query(sql, params);
                    return rows;
                } catch (err) {
                    console.warn('[DashboardSearch] Query warning:', err.message);
                    return [];
                }
            };

            const [dokumen, links, data_makro, notulen, surat, pegawai, kegiatanAgenda, kegiatanLogbook, kegiatanDraft] = await Promise.all([
                // 1. Dokumen & File (termasuk tagging tematik)
                safeQuery(
                    `SELECT d.id, d.nama_file, d.nama_asli_unggah, d.path, d.ukuran, d.is_private, d.uploaded_by, d.uploaded_at,
                            GROUP_CONCAT(DISTINCT t.nama SEPARATOR ', ') AS tematik_names
                     FROM dokumen_upload d
                     LEFT JOIN users u ON d.uploaded_by = u.id
                     LEFT JOIN profil_pegawai pp ON u.profil_pegawai_id = pp.id
                     LEFT JOIN dokumen_tematik dt ON d.id = dt.dokumen_id
                     LEFT JOIN master_tematik t ON dt.tematik_id = t.id
                     WHERE d.is_deleted = 0
                       AND (d.is_private = 0 OR d.is_private IS NULL OR d.uploaded_by = ?)
                       AND (? = 1 OR pp.instansi_id IS NULL OR pp.instansi_id = ?)
                       AND (d.nama_file LIKE ? OR d.nama_asli_unggah LIKE ? OR t.nama LIKE ?)
                     GROUP BY d.id
                     ORDER BY d.uploaded_at DESC
                     LIMIT 8`,
                    [userId, isSuperAdmin, instansiId, like, like, like]
                ),

                // 2. Link Kerja & Aplikasi Eksternal (termasuk tagging & tematik_ids)
                safeQuery(
                    `SELECT a.id, a.nama_aplikasi, a.url, a.keterangan, a.tagging, tl.nama AS tipe_link_nama, a.target_visibilitas
                     FROM master_aplikasi_external a
                     LEFT JOIN master_tipe_link tl ON a.tipe_link_id = tl.id
                     WHERE a.deleted_at IS NULL
                       AND (? = 1 OR a.instansi_id IS NULL OR a.instansi_id = ?)
                       AND (
                         a.nama_aplikasi LIKE ? OR a.url LIKE ? OR a.keterangan LIKE ? OR a.tagging LIKE ?
                         OR EXISTS (
                           SELECT 1 FROM master_tematik mt
                           WHERE mt.nama LIKE ?
                             AND FIND_IN_SET(mt.id, REPLACE(REPLACE(REPLACE(COALESCE(a.tematik_ids, ''), '[', ''), ']', ''), ' ', '')) > 0
                         )
                       )
                     ORDER BY a.urutan ASC, a.id DESC
                     LIMIT 8`,
                    [isSuperAdmin, instansiId, like, like, like, like, like]
                ),

                // 3. Data Makro
                safeQuery(
                    `SELECT dm.id, dm.kode, dm.nama_data, dm.singkatan, dm.sumber_data, s.satuan AS satuan_nama, t.nama AS tematik_nama
                     FROM data_makro dm
                     LEFT JOIN master_satuan s ON dm.satuan_id = s.id
                     LEFT JOIN master_tematik t ON dm.tematik_id = t.id
                     WHERE dm.is_active = 1
                       AND (dm.nama_data LIKE ? OR dm.singkatan LIKE ? OR dm.kode LIKE ? OR dm.sumber_data LIKE ? OR t.nama LIKE ?)
                     ORDER BY dm.urutan ASC, dm.id ASC
                     LIMIT 8`,
                    [like, like, like, like, like]
                ),

                // 4. Notulen / Catatan
                safeQuery(
                    `SELECT n.id, n.nomor_notulen, n.perihal, n.tanggal_notulen, n.approval_status
                     FROM notulen n
                     WHERE n.is_deleted = 0
                       AND (? = 1 OR n.instansi_id IS NULL OR n.instansi_id = ?)
                       AND (n.perihal LIKE ? OR n.nomor_notulen LIKE ?)
                     ORDER BY n.tanggal_notulen DESC, n.id DESC
                     LIMIT 8`,
                    [isSuperAdmin, instansiId, like, like]
                ),

                // 5. Surat
                safeQuery(
                    `SELECT s.id, s.nomor_surat, s.perihal, s.asal_surat, s.tujuan_surat, s.tanggal_surat, s.tipe_surat
                     FROM surat s
                     WHERE s.is_deleted = 0
                       AND (? = 1 OR s.instansi_id IS NULL OR s.instansi_id = ?)
                       AND (s.perihal LIKE ? OR s.nomor_surat LIKE ? OR s.asal_surat LIKE ? OR s.tujuan_surat LIKE ?)
                     ORDER BY s.tanggal_surat DESC, s.id DESC
                     LIMIT 8`,
                    [isSuperAdmin, instansiId, like, like, like, like]
                ),

                // 6. Pegawai
                safeQuery(
                    `SELECT pp.id, pp.nama_lengkap, pp.nama, pp.nip, j.jabatan AS jabatan_nama, b.nama_bidang, b.singkatan AS bidang_singkatan
                     FROM profil_pegawai pp
                     LEFT JOIN master_jabatan j ON pp.jabatan_id = j.id
                     LEFT JOIN master_bidang_instansi b ON pp.bidang_id = b.id
                     WHERE pp.is_active = 1
                       AND (? = 1 OR pp.instansi_id IS NULL OR pp.instansi_id = ?)
                       AND (pp.nama_lengkap LIKE ? OR pp.nama LIKE ? OR pp.nip LIKE ? OR j.jabatan LIKE ? OR b.nama_bidang LIKE ?)
                     ORDER BY pp.nama_lengkap ASC
                     LIMIT 8`,
                    [isSuperAdmin, instansiId, like, like, like, like, like]
                ),

                // 7a. Agenda & Kegiatan (kegiatan_manajemen, termasuk jenis kegiatan, petugas, & tematik_ids)
                safeQuery(
                    `SELECT km.id, km.nama_kegiatan, km.keterangan, km.tanggal, km.sesi,
                            COALESCE(NULLIF(km.instansi_penyelenggara, ''), mjk.nama, 'Agenda') AS nama_lengkap,
                            'Agenda' AS sumber
                     FROM kegiatan_manajemen km
                     LEFT JOIN master_jenis_kegiatan mjk ON km.jenis_kegiatan_id = mjk.id
                     WHERE (km.is_deleted = 0 OR km.is_deleted IS NULL)
                       AND (
                         km.nama_kegiatan LIKE ? OR km.keterangan LIKE ? OR km.instansi_penyelenggara LIKE ?
                         OR mjk.nama LIKE ?
                         OR EXISTS (
                           SELECT 1 FROM master_tematik mt
                           WHERE mt.nama LIKE ?
                             AND FIND_IN_SET(mt.id, REPLACE(REPLACE(REPLACE(COALESCE(km.tematik_ids, ''), '[', ''), ']', ''), ' ', '')) > 0
                         )
                         OR EXISTS (
                           SELECT 1 FROM profil_pegawai pp
                           WHERE (pp.nama_lengkap LIKE ? OR pp.nama LIKE ?)
                             AND FIND_IN_SET(pp.id, REPLACE(REPLACE(REPLACE(COALESCE(km.petugas_ids, ''), '[', ''), ']', ''), ' ', '')) > 0
                         )
                       )
                     ORDER BY km.tanggal DESC, km.id DESC
                     LIMIT 8`,
                    [like, like, like, like, like, like, like]
                ),

                // 7b. Logbook Kegiatan Pegawai (entri yang tidak tertaut ke kegiatan_manajemen aktif)
                safeQuery(
                    `SELECT khp.id,
                            COALESCE(NULLIF(khp.nama_kegiatan, ''), NULLIF(khp.keterangan, ''), khp.tipe_kegiatan) AS nama_kegiatan,
                            khp.keterangan, khp.tanggal, khp.sesi,
                            khp.profil_pegawai_id, khp.tipe_kegiatan, khp.id_kegiatan_eksternal,
                            COALESCE(pp.nama_lengkap, pp.nama) AS nama_lengkap,
                            'Logbook' AS sumber
                     FROM kegiatan_harian_pegawai khp
                     LEFT JOIN profil_pegawai pp ON khp.profil_pegawai_id = pp.id
                     WHERE (
                       khp.id_kegiatan_eksternal IS NULL
                       OR khp.id_kegiatan_eksternal = ''
                       OR NOT EXISTS (
                         SELECT 1 FROM kegiatan_manajemen km2
                         WHERE CAST(km2.id AS CHAR) = khp.id_kegiatan_eksternal
                           AND (km2.is_deleted = 0 OR km2.is_deleted IS NULL)
                       )
                     )
                       AND (
                         khp.nama_kegiatan LIKE ? OR khp.keterangan LIKE ? OR khp.tipe_kegiatan LIKE ?
                         OR pp.nama_lengkap LIKE ? OR pp.nama LIKE ?
                       )
                     ORDER BY khp.tanggal DESC, khp.id DESC
                     LIMIT 5`,
                    [like, like, like, like, like]
                ),

                // 7c. Draft Jadwal Kegiatan (yang belum terintegrasi ke kegiatan_manajemen)
                safeQuery(
                    `SELECT djk.id, djk.nama_kegiatan, djk.keterangan, djk.tanggal_mulai AS tanggal, djk.tanggal_akhir,
                            djk.bidang_ids, djk.petugas_ids, djk.kegiatan_manajemen_id,
                            mjk.nama AS jenis_kegiatan_nama,
                            COALESCE(mjk.nama, 'Draft') AS sesi,
                            COALESCE(NULLIF(djk.lokasi_detail, ''), mjk.nama, 'Draft Jadwal') AS nama_lengkap,
                            'Draft' AS sumber
                     FROM draft_jadwal_kegiatan djk
                     LEFT JOIN master_jenis_kegiatan mjk ON djk.jenis_kegiatan_id = mjk.id
                     WHERE (djk.is_deleted = 0 OR djk.is_deleted IS NULL)
                       AND (djk.kegiatan_manajemen_id IS NULL OR djk.status != 'terintegrasi')
                       AND (
                         djk.nama_kegiatan LIKE ? OR djk.keterangan LIKE ? OR djk.lokasi_detail LIKE ?
                         OR mjk.nama LIKE ?
                         OR EXISTS (
                           SELECT 1 FROM profil_pegawai pp
                           WHERE (pp.nama_lengkap LIKE ? OR pp.nama LIKE ?)
                             AND FIND_IN_SET(pp.id, REPLACE(REPLACE(REPLACE(COALESCE(djk.petugas_ids, ''), '[', ''), ']', ''), ' ', '')) > 0
                         )
                       )
                     ORDER BY djk.tanggal_mulai DESC, djk.id DESC
                     LIMIT 5`,
                    [like, like, like, like, like, like]
                )
            ]);

            const kegiatan = [...kegiatanAgenda, ...kegiatanLogbook, ...kegiatanDraft]
                .sort((a, b) => new Date(b.tanggal || 0) - new Date(a.tanggal || 0))
                .slice(0, 8);

            res.json({
                success: true,
                data: {
                    dokumen,
                    links,
                    data_makro,
                    notulen,
                    surat,
                    pegawai,
                    kegiatan
                }
            });
        } catch (err) {
            console.error('Error in dashboard search:', err);
            res.status(500).json({ success: false, message: 'Gagal melakukan pencarian dashboard' });
        }
    }
};

module.exports = dashboardSearchController;
