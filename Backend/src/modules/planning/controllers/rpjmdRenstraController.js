const pool = require('../../../config/db');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const uploadDir = path.join(__dirname, '../../../../uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'rpjmd-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const uploadMiddleware = multer({
    storage,
    limits: { fileSize: 100 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const allowedExts = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.zip', '.rar', '.7z'];
        if (allowedExts.includes(ext)) {
            cb(null, true);
        } else {
            cb(new Error('Format file harus PDF, Word, Excel, atau Arsip (.zip/.rar/.7z)!'));
        }
    }
}).single('file');

const isRpjmdAdmin = (user) => {
    if (!user) return false;
    const roleId = Number(user.tipe_user_id || user.role_id || 0);
    const roleName = String(user.tipe_user_nama || user.role_name || '').toLowerCase().trim();
    return roleId === 1 || roleId === 8 || roleName === 'super admin' || roleName === 'admin bapperida';
};

const getUserProfilId = async (user) => {
    if (!user) return null;
    if (user.profil_pegawai_id) return Number(user.profil_pegawai_id);
    if (user.id) {
        try {
            const [rows] = await pool.query('SELECT id FROM profil_pegawai WHERE user_id = ? LIMIT 1', [user.id]);
            if (rows.length > 0) return Number(rows[0].id);
        } catch (e) {}
    }
    return null;
};

const getUserNama = async (user) => {
    if (!user) return 'System';
    if (user.nama_lengkap || user.nama || user.username) {
        return user.nama_lengkap || user.nama || user.username;
    }
    const pid = await getUserProfilId(user);
    if (pid) {
        try {
            const [rows] = await pool.query('SELECT nama_lengkap FROM profil_pegawai WHERE id = ? LIMIT 1', [pid]);
            if (rows.length > 0) return rows[0].nama_lengkap;
        } catch (e) {}
    }
    return `User #${user.id || ''}`;
};

const canEditRpjmd = async (user) => {
    if (!user) return false;
    if (isRpjmdAdmin(user)) return true;
    const profilId = await getUserProfilId(user);
    if (!profilId) return false;
    try {
        const [rows] = await pool.query('SELECT id FROM rpjmd_otoritas WHERE profil_pegawai_id = ? AND can_edit_konten = 1 LIMIT 1', [profilId]);
        return rows.length > 0;
    } catch (e) {
        return false;
    }
};

const canUploadDokumenRpjmd = async (user) => {
    if (!user) return false;
    if (isRpjmdAdmin(user)) return true;
    const profilId = await getUserProfilId(user);
    if (!profilId) return false;
    try {
        const [rows] = await pool.query('SELECT id FROM rpjmd_otoritas WHERE profil_pegawai_id = ? AND can_upload_dokumen = 1 LIMIT 1', [profilId]);
        return rows.length > 0;
    } catch (e) {
        return false;
    }
};

const rpjmdRenstraController = {
    // 1. Get Periode RPJMD
    getPeriode: async (req, res) => {
        try {
            const [rows] = await pool.query('SELECT * FROM rpjmd_periode ORDER BY is_active DESC, tahun_awal DESC');
            res.json({ success: true, data: rows });
        } catch (err) {
            console.error('Error in getPeriode:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 1g. Get RPJMD Otoritas & current user permission
    getOtoritas: async (req, res) => {
        try {
            let rows = [];
            try {
                const [oRows] = await pool.query(`
                    SELECT o.*, COALESCE(pp.nama_lengkap, '') as nama_lengkap, COALESCE(pp.nip, '') as nip,
                           COALESCE(j.jabatan, '') as jabatan_nama, COALESCE(i.singkatan, i.instansi, '') as instansi_nama
                    FROM rpjmd_otoritas o
                    LEFT JOIN profil_pegawai pp ON o.profil_pegawai_id = pp.id
                    LEFT JOIN master_jabatan j ON pp.jabatan_id = j.id
                    LEFT JOIN instansi_daerah i ON pp.instansi_id = i.id
                    ORDER BY pp.nama_lengkap ASC
                `);
                rows = oRows;
            } catch (e) {
                console.warn('[rpjmd getOtoritas] note:', e.message);
            }
            const isAdmin = isRpjmdAdmin(req.user);
            const canEdit = await canEditRpjmd(req.user);
            const canUploadDokumen = await canUploadDokumenRpjmd(req.user);
            res.json({ success: true, data: rows, is_admin: isAdmin, can_edit: canEdit, can_upload_dokumen: canUploadDokumen });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 1h. Set RPJMD Otoritas (Only Super Admin / Admin Bapperida)
    setOtoritas: async (req, res) => {
        if (!isRpjmdAdmin(req.user)) {
            return res.status(403).json({ success: false, message: 'Akses ditolak: Hanya Super Admin atau Admin Bapperida yang dapat mengatur hak akses RPJMD.' });
        }
        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();
            const { permissions, profil_ids } = req.body;
            await connection.query('DELETE FROM rpjmd_otoritas');

            let entries = [];
            if (Array.isArray(permissions)) {
                entries = permissions
                    .map(p => ({
                        pid: Number(p.profil_pegawai_id),
                        edit: p.can_edit_konten ? 1 : 0,
                        upload: p.can_upload_dokumen ? 1 : 0
                    }))
                    .filter(p => !isNaN(p.pid) && p.pid > 0 && (p.edit === 1 || p.upload === 1));
            } else if (Array.isArray(profil_ids)) {
                entries = [...new Set(profil_ids.map(Number).filter(n => !isNaN(n) && n > 0))]
                    .map(pid => ({ pid, edit: 1, upload: 0 }));
            }

            if (entries.length > 0) {
                const values = entries.map(e => [e.pid, e.edit, e.upload]);
                await connection.query(
                    'INSERT INTO rpjmd_otoritas (profil_pegawai_id, can_edit_konten, can_upload_dokumen) VALUES ?',
                    [values]
                );
            }
            await connection.commit();
            res.json({ success: true, message: 'Hak akses kelola RPJMD berhasil diperbarui' });
        } catch (err) {
            await connection.rollback();
            res.status(500).json({ success: false, message: err.message });
        } finally {
            connection.release();
        }
    },

    // 1i. Dokumen Final RPJMD (Reguler & Perubahan)
    uploadDokumenMiddleware: (req, res, next) => {
        uploadMiddleware(req, res, function (err) {
            if (err instanceof multer.MulterError) {
                return res.status(400).json({ success: false, message: 'Upload error: ' + err.message });
            } else if (err) {
                return res.status(400).json({ success: false, message: err.message });
            }
            next();
        });
    },

    getDokumen: async (req, res) => {
        try {
            let { periode_id } = req.query;
            if (!periode_id || periode_id === 'undefined' || periode_id === 'null') {
                const [activePeriode] = await pool.query('SELECT id FROM rpjmd_periode ORDER BY is_active DESC, tahun_awal DESC LIMIT 1');
                if (activePeriode.length > 0) periode_id = activePeriode[0].id;
            }
            const [rows] = await pool.query('SELECT * FROM rpjmd_dokumen WHERE periode_id = ?', [periode_id]);
            const reguler = rows.find(r => r.jenis_dokumen === 'reguler') || null;
            const perubahan = rows.find(r => r.jenis_dokumen === 'perubahan') || null;
            res.json({ success: true, data: { reguler, perubahan } });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    uploadDokumenFile: async (req, res) => {
        if (!(await canUploadDokumenRpjmd(req.user))) {
            return res.status(403).json({ success: false, message: 'Akses ditolak: Anda tidak memiliki izin mengunggah dokumen final RPJMD.' });
        }
        try {
            const { periode_id, jenis_dokumen, catatan } = req.body;
            const validJenis = jenis_dokumen === 'perubahan' ? 'perubahan' : 'reguler';
            const validPeriodeId = Number(periode_id);
            if (!validPeriodeId || !req.file) {
                return res.status(400).json({ success: false, message: 'Periode dan file wajib diisi' });
            }

            const file_path = '/uploads/' + req.file.filename;
            const file_name = req.file.originalname;
            const userName = await getUserNama(req.user);

            await pool.query(`
                INSERT INTO rpjmd_dokumen (periode_id, jenis_dokumen, file_path, file_name, updated_by, updated_by_name)
                VALUES (?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    file_path = VALUES(file_path),
                    file_name = VALUES(file_name),
                    dokumen_id = NULL,
                    updated_by = VALUES(updated_by),
                    updated_by_name = VALUES(updated_by_name)
            `, [validPeriodeId, validJenis, file_path, file_name, req.user?.id || null, userName]);

            await pool.query(`
                INSERT INTO rpjmd_dokumen_history (periode_id, jenis_dokumen, aksi, file_path, file_name, catatan, updated_by, updated_by_name)
                VALUES (?, ?, 'upload', ?, ?, ?, ?, ?)
            `, [validPeriodeId, validJenis, file_path, file_name, catatan || 'Unggah file baru dari perangkat', req.user?.id || null, userName]);

            res.json({ success: true, message: `Dokumen RPJMD ${validJenis === 'perubahan' ? 'Perubahan' : 'Reguler'} berhasil diunggah` });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    linkDokumenFile: async (req, res) => {
        if (!(await canUploadDokumenRpjmd(req.user))) {
            return res.status(403).json({ success: false, message: 'Akses ditolak: Anda tidak memiliki izin menautkan dokumen final RPJMD.' });
        }
        try {
            const { periode_id, jenis_dokumen, dokumen_id, file_path, file_name, catatan } = req.body;
            const validJenis = jenis_dokumen === 'perubahan' ? 'perubahan' : 'reguler';
            const validPeriodeId = Number(periode_id);
            if (!validPeriodeId || !file_path || !file_name) {
                return res.status(400).json({ success: false, message: 'Periode, file_path, dan file_name wajib diisi' });
            }
            const userName = await getUserNama(req.user);

            await pool.query(`
                INSERT INTO rpjmd_dokumen (periode_id, jenis_dokumen, file_path, file_name, dokumen_id, updated_by, updated_by_name)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    file_path = VALUES(file_path),
                    file_name = VALUES(file_name),
                    dokumen_id = VALUES(dokumen_id),
                    updated_by = VALUES(updated_by),
                    updated_by_name = VALUES(updated_by_name)
            `, [validPeriodeId, validJenis, file_path, file_name, dokumen_id || null, req.user?.id || null, userName]);

            await pool.query(`
                INSERT INTO rpjmd_dokumen_history (periode_id, jenis_dokumen, aksi, file_path, file_name, catatan, updated_by, updated_by_name)
                VALUES (?, ?, 'link', ?, ?, ?, ?, ?)
            `, [validPeriodeId, validJenis, file_path, file_name, catatan || 'Ditautkan dari Perpustakaan Dokumen', req.user?.id || null, userName]);

            res.json({ success: true, message: `Dokumen RPJMD ${validJenis === 'perubahan' ? 'Perubahan' : 'Reguler'} berhasil dikaitkan dari Perpustakaan` });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    unlinkDokumenFile: async (req, res) => {
        if (!(await canUploadDokumenRpjmd(req.user))) {
            return res.status(403).json({ success: false, message: 'Akses ditolak: Anda tidak memiliki izin menghapus kaitan dokumen final RPJMD.' });
        }
        try {
            const { periode_id, jenis_dokumen } = req.body;
            const validJenis = jenis_dokumen === 'perubahan' ? 'perubahan' : 'reguler';
            const validPeriodeId = Number(periode_id);
            const [existing] = await pool.query(
                'SELECT file_name, file_path FROM rpjmd_dokumen WHERE periode_id = ? AND jenis_dokumen = ?',
                [validPeriodeId, validJenis]
            );
            const prevName = existing[0]?.file_name || null;
            const prevPath = existing[0]?.file_path || null;
            const userName = await getUserNama(req.user);

            await pool.query(
                'UPDATE rpjmd_dokumen SET file_path = NULL, file_name = NULL, dokumen_id = NULL, updated_by = ?, updated_by_name = ? WHERE periode_id = ? AND jenis_dokumen = ?',
                [req.user?.id || null, userName, validPeriodeId, validJenis]
            );

            await pool.query(`
                INSERT INTO rpjmd_dokumen_history (periode_id, jenis_dokumen, aksi, file_path, file_name, catatan, updated_by, updated_by_name)
                VALUES (?, ?, 'unlink', ?, ?, 'Kaitan dokumen dilepas', ?, ?)
            `, [validPeriodeId, validJenis, prevPath, prevName, req.user?.id || null, userName]);

            res.json({ success: true, message: `Kaitan dokumen RPJMD ${validJenis === 'perubahan' ? 'Perubahan' : 'Reguler'} berhasil dihapus` });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    getDokumenHistory: async (req, res) => {
        try {
            const { periode_id, jenis_dokumen } = req.query;
            const validJenis = jenis_dokumen === 'perubahan' ? 'perubahan' : 'reguler';
            const [rows] = await pool.query(
                'SELECT * FROM rpjmd_dokumen_history WHERE periode_id = ? AND jenis_dokumen = ? ORDER BY created_at DESC, id DESC',
                [Number(periode_id), validJenis]
            );
            res.json({ success: true, data: rows });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 1d. Get Referensi Eksternal (Visi & Misi Nasional & Provinsi)
    getReferensiEksternal: async (req, res) => {
        try {
            const [rows] = await pool.query(
                'SELECT * FROM rpjmd_referensi_eksternal ORDER BY tingkat ASC, jenis ASC, CAST(kode AS UNSIGNED) ASC, id ASC'
            );
            res.json({ success: true, data: rows });
        } catch (err) {
            console.error('Error in getReferensiEksternal:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 1e. Save / Update Referensi Eksternal
    saveReferensiEksternal: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const { id, tingkat, jenis, periode, kode, judul, keterangan } = req.body;
            if (!judul || !judul.trim()) {
                return res.status(400).json({ success: false, message: 'Rumusan Visi/Misi wajib diisi' });
            }
            const validTingkat = tingkat === 'Provinsi' ? 'Provinsi' : 'Nasional';
            const validJenis = jenis === 'Visi' ? 'Visi' : 'Misi';

            if (id) {
                await pool.query(
                    'UPDATE rpjmd_referensi_eksternal SET tingkat = ?, jenis = ?, periode = ?, kode = ?, judul = ?, keterangan = ? WHERE id = ?',
                    [validTingkat, validJenis, periode || '2025-2029', kode || '', judul.trim(), keterangan || '', id]
                );
            } else {
                await pool.query(
                    'INSERT INTO rpjmd_referensi_eksternal (tingkat, jenis, periode, kode, judul, keterangan) VALUES (?, ?, ?, ?, ?, ?)',
                    [validTingkat, validJenis, periode || '2025-2029', kode || '', judul.trim(), keterangan || '']
                );
            }
            res.json({ success: true, message: id ? 'Referensi berhasil diperbarui' : 'Referensi baru berhasil ditambahkan' });
        } catch (err) {
            console.error('Error in saveReferensiEksternal:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 1f. Delete Referensi Eksternal
    deleteReferensiEksternal: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const { id } = req.params;
            await pool.query('DELETE FROM rpjmd_referensi_eksternal WHERE id = ?', [id]);
            res.json({ success: true, message: 'Referensi berhasil dihapus' });
        } catch (err) {
            console.error('Error in deleteReferensiEksternal:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 1b. Save / Update Periode RPJMD
    savePeriode: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const { id, tahun_awal, tahun_akhir, is_active } = req.body;
            if (!tahun_awal || !tahun_akhir) {
                return res.status(400).json({ success: false, message: 'Tahun awal dan tahun akhir wajib diisi' });
            }

            const tAwal = Number(tahun_awal);
            const tAkhir = Number(tahun_akhir);
            const generatedNama = `RPJMD ${tAwal}-${tAkhir}`;
            const activeFlag = is_active ? 1 : 0;

            if (activeFlag) {
                await pool.query('UPDATE rpjmd_periode SET is_active = FALSE');
            }

            let savedId = id;
            if (id) {
                await pool.query(
                    'UPDATE rpjmd_periode SET nama_periode = ?, tahun_awal = ?, tahun_akhir = ?, is_active = ? WHERE id = ?',
                    [generatedNama, tAwal, tAkhir, activeFlag, id]
                );
            } else {
                const [result] = await pool.query(
                    'INSERT INTO rpjmd_periode (nama_periode, tahun_awal, tahun_akhir, status_dokumen, is_active) VALUES (?, ?, ?, ?, ?)',
                    [generatedNama, tAwal, tAkhir, 'Draft', activeFlag]
                );
                savedId = result.insertId;
            }

            res.json({ success: true, id: savedId, message: id ? 'Periode RPJMD berhasil diperbarui' : 'Periode RPJMD baru berhasil ditambahkan' });
        } catch (err) {
            console.error('Error in savePeriode:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 1c. Delete Periode RPJMD
    deletePeriode: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const { id } = req.params;
            const [countRows] = await pool.query('SELECT COUNT(*) as cnt FROM rpjmd_periode');
            if (countRows[0].cnt <= 1) {
                return res.status(400).json({ success: false, message: 'Minimal harus ada 1 periode RPJMD yang tersisa' });
            }
            await pool.query('DELETE FROM rpjmd_periode WHERE id = ?', [id]);
            res.json({ success: true, message: 'Periode RPJMD berhasil dihapus' });
        } catch (err) {
            console.error('Error in deletePeriode:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 2. Get RPJMD Data (Visi -> Misi -> Tujuan -> Sasaran -> Strategi -> Arah Kebijakan -> Program)
    // Optimized with batch IN (?) queries + Promise.all to avoid N+1 round-trips
    getRPJMD: async (req, res) => {
        try {
            let { periode_id } = req.query;
            if (!periode_id || periode_id === 'undefined' || periode_id === 'null') {
                const [activePeriode] = await pool.query('SELECT id FROM rpjmd_periode ORDER BY is_active DESC, tahun_awal DESC LIMIT 1');
                if (activePeriode.length > 0) periode_id = activePeriode[0].id;
            }

            const [visiList] = await pool.query('SELECT * FROM rpjmd_visi WHERE periode_id = ? ORDER BY id ASC', [periode_id]);
            if (visiList.length === 0) {
                return res.json({ success: true, data: [] });
            }

            const visiIds = visiList.map(v => v.id);
            const [misiList] = await pool.query(
                'SELECT * FROM rpjmd_misi WHERE visi_id IN (?) ORDER BY CAST(kode_misi AS UNSIGNED) ASC, id ASC',
                [visiIds]
            );

            let misiLinks = [];
            let eksternalLinks = [];
            let tujuanList = [];

            if (misiList.length > 0) {
                const misiIds = misiList.map(m => m.id);
                const [mlRes, elRes, tjRes] = await Promise.all([
                    pool.query(`
                        SELECT l.rpjmd_misi_id, rm.id, rm.kode_misi, rm.misi
                        FROM rpjmd_misi_rpjpd l
                        JOIN rpjpd_misi rm ON l.rpjpd_misi_id = rm.id
                        WHERE l.rpjmd_misi_id IN (?)
                        ORDER BY CAST(rm.kode_misi AS UNSIGNED) ASC, rm.id ASC
                    `, [misiIds]),
                    pool.query(`
                        SELECT mel.rpjmd_misi_id, re.id, re.tingkat, re.jenis, re.kode, re.judul, re.keterangan
                        FROM rpjmd_misi_eksternal_link mel
                        JOIN rpjmd_referensi_eksternal re ON mel.referensi_id = re.id
                        WHERE mel.rpjmd_misi_id IN (?)
                        ORDER BY re.tingkat ASC, CAST(re.kode AS UNSIGNED) ASC, re.id ASC
                    `, [misiIds]),
                    pool.query(
                        'SELECT * FROM rpjmd_tujuan WHERE misi_id IN (?) ORDER BY kode_tujuan ASC, id ASC',
                        [misiIds]
                    )
                ]);
                misiLinks = mlRes[0];
                eksternalLinks = elRes[0];
                tujuanList = tjRes[0];
            }

            let sasaranList = [];
            if (tujuanList.length > 0) {
                const tujuanIds = tujuanList.map(t => t.id);
                const [sasRes] = await pool.query(`
                    SELECT s.*,
                        rps.kode_sasaran as rpjpd_kode_sasaran,
                        rps.sasaran_pokok as rpjpd_sasaran_pokok,
                        rpi.nama_indikator as rpjpd_indikator_nama,
                        rpi.target_tahap_1 as rpjpd_target_tahap_1,
                        rpi.target_tahap_2 as rpjpd_target_tahap_2,
                        rpi.target_tahap_3 as rpjpd_target_tahap_3,
                        rpi.target_tahap_4 as rpjpd_target_tahap_4,
                        dm.nama_data as data_makro_nama,
                        dm.kode as data_makro_kode
                    FROM rpjmd_sasaran s
                    LEFT JOIN rpjpd_sasaran rps ON s.rpjpd_sasaran_id = rps.id
                    LEFT JOIN rpjpd_indikator rpi ON s.rpjpd_indikator_id = rpi.id
                    LEFT JOIN data_makro dm ON s.data_makro_id = dm.id
                    WHERE s.tujuan_id IN (?)
                    ORDER BY s.kode_sasaran ASC, s.id ASC
                `, [tujuanIds]);
                sasaranList = sasRes;
            }

            let strategiList = [];
            let programList = [];
            if (sasaranList.length > 0) {
                const sasaranIds = sasaranList.map(s => s.id);
                const [stRes, prRes] = await Promise.all([
                    pool.query(
                        'SELECT * FROM rpjmd_strategi WHERE sasaran_id IN (?) ORDER BY kode_strategi ASC, id ASC',
                        [sasaranIds]
                    ),
                    pool.query(`
                        SELECT p.*, i.instansi as instansi_nama, i.singkatan as instansi_singkatan,
                               ak.kode_arah_kebijakan, ak.arah_kebijakan
                        FROM rpjmd_program p
                        LEFT JOIN instansi_daerah i ON p.instansi_id = i.id
                        LEFT JOIN rpjmd_arah_kebijakan ak ON p.arah_kebijakan_id = ak.id
                        WHERE p.sasaran_id IN (?)
                        ORDER BY p.kode_program ASC, p.id ASC
                    `, [sasaranIds])
                ]);
                strategiList = stRes[0];
                programList = prRes[0];
            }

            let arahList = [];
            if (strategiList.length > 0) {
                const strategiIds = strategiList.map(st => st.id);
                const [akRes] = await pool.query(
                    'SELECT * FROM rpjmd_arah_kebijakan WHERE strategi_id IN (?) ORDER BY kode_arah_kebijakan ASC, id ASC',
                    [strategiIds]
                );
                arahList = akRes;
            }

            // Assemble tree in memory
            const arahByStrategi = new Map();
            for (const ak of arahList) {
                if (!arahByStrategi.has(ak.strategi_id)) arahByStrategi.set(ak.strategi_id, []);
                arahByStrategi.get(ak.strategi_id).push(ak);
            }

            const strategiBySasaran = new Map();
            for (const st of strategiList) {
                st.arah_kebijakan_list = arahByStrategi.get(st.id) || [];
                if (!strategiBySasaran.has(st.sasaran_id)) strategiBySasaran.set(st.sasaran_id, []);
                strategiBySasaran.get(st.sasaran_id).push(st);
            }

            const programBySasaran = new Map();
            for (const pr of programList) {
                if (!programBySasaran.has(pr.sasaran_id)) programBySasaran.set(pr.sasaran_id, []);
                programBySasaran.get(pr.sasaran_id).push(pr);
            }

            const sasaranByTujuan = new Map();
            for (const sas of sasaranList) {
                sas.strategi_list = strategiBySasaran.get(sas.id) || [];
                sas.program_list = programBySasaran.get(sas.id) || [];
                if (!sasaranByTujuan.has(sas.tujuan_id)) sasaranByTujuan.set(sas.tujuan_id, []);
                sasaranByTujuan.get(sas.tujuan_id).push(sas);
            }

            const tujuanByMisi = new Map();
            for (const tj of tujuanList) {
                tj.sasaran_list = sasaranByTujuan.get(tj.id) || [];
                if (!tujuanByMisi.has(tj.misi_id)) tujuanByMisi.set(tj.misi_id, []);
                tujuanByMisi.get(tj.misi_id).push(tj);
            }

            const rpjpdByMisi = new Map();
            for (const ml of misiLinks) {
                if (!rpjpdByMisi.has(ml.rpjmd_misi_id)) rpjpdByMisi.set(ml.rpjmd_misi_id, []);
                rpjpdByMisi.get(ml.rpjmd_misi_id).push({ id: ml.id, kode_misi: ml.kode_misi, misi: ml.misi });
            }

            const eksByMisi = new Map();
            for (const el of eksternalLinks) {
                if (!eksByMisi.has(el.rpjmd_misi_id)) eksByMisi.set(el.rpjmd_misi_id, []);
                eksByMisi.get(el.rpjmd_misi_id).push({
                    id: el.id, tingkat: el.tingkat, jenis: el.jenis, kode: el.kode, judul: el.judul, keterangan: el.keterangan
                });
            }

            const misiByVisi = new Map();
            for (const m of misiList) {
                m.rpjpd_misi_links = rpjpdByMisi.get(m.id) || [];
                m.eksternal_links = eksByMisi.get(m.id) || [];
                m.tujuan_list = tujuanByMisi.get(m.id) || [];
                if (!misiByVisi.has(m.visi_id)) misiByVisi.set(m.visi_id, []);
                misiByVisi.get(m.visi_id).push(m);
            }

            for (const visi of visiList) {
                visi.misi_list = misiByVisi.get(visi.id) || [];
            }

            res.json({ success: true, data: visiList });
        } catch (err) {
            console.error('Error in getRPJMD:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 3. Save / Update RPJMD Visi
    saveVisi: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            let { id, periode_id, visi } = req.body;
            if (!visi || !visi.trim()) {
                return res.status(400).json({ success: false, message: 'Visi wajib diisi' });
            }

            let validPeriodeId = Number(periode_id);
            if (!validPeriodeId || isNaN(validPeriodeId)) {
                const [activePeriode] = await pool.query('SELECT id FROM rpjmd_periode ORDER BY is_active DESC, tahun_awal DESC LIMIT 1');
                if (activePeriode.length > 0) {
                    validPeriodeId = activePeriode[0].id;
                } else {
                    validPeriodeId = 1;
                }
            }

            if (id) {
                await pool.query('UPDATE rpjmd_visi SET visi = ? WHERE id = ?', [visi, id]);
            } else {
                await pool.query('INSERT INTO rpjmd_visi (periode_id, visi) VALUES (?, ?)', [validPeriodeId, visi]);
            }
            res.json({ success: true, message: 'Visi RPJMD berhasil disimpan' });
        } catch (err) {
            console.error('Error in saveVisi:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 4. Save / Update RPJMD Misi
    saveMisi: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const { id, visi_id, kode_misi, misi, rpjpd_misi_ids, eksternal_ref_ids } = req.body;
            if (!misi || !misi.trim()) {
                return res.status(400).json({ success: false, message: 'Rumusan Misi wajib diisi' });
            }
            let targetMisiId = id;
            if (id) {
                if (kode_misi !== undefined && kode_misi !== null && String(kode_misi).trim() !== '') {
                    await pool.query('UPDATE rpjmd_misi SET kode_misi = ?, misi = ? WHERE id = ?', [String(kode_misi).trim(), misi.trim(), id]);
                } else {
                    await pool.query('UPDATE rpjmd_misi SET misi = ? WHERE id = ?', [misi.trim(), id]);
                }
            } else {
                let finalKode = kode_misi && String(kode_misi).trim() ? String(kode_misi).trim() : null;
                if (!finalKode) {
                    const [maxRows] = await pool.query(
                        'SELECT COALESCE(MAX(CAST(kode_misi AS UNSIGNED)), 0) + 1 AS next_kode FROM rpjmd_misi WHERE visi_id = ?',
                        [visi_id]
                    );
                    finalKode = String(maxRows[0]?.next_kode || 1);
                }
                const [ins] = await pool.query('INSERT INTO rpjmd_misi (visi_id, kode_misi, misi) VALUES (?, ?, ?)', [visi_id, finalKode, misi.trim()]);
                targetMisiId = ins.insertId;
            }

            if (Array.isArray(rpjpd_misi_ids) && targetMisiId) {
                await pool.query('DELETE FROM rpjmd_misi_rpjpd WHERE rpjmd_misi_id = ?', [targetMisiId]);
                const uniqueIds = [...new Set(rpjpd_misi_ids.map(Number).filter(n => !isNaN(n) && n > 0))];
                for (const rpjpdMisiId of uniqueIds) {
                    await pool.query(
                        'INSERT IGNORE INTO rpjmd_misi_rpjpd (rpjmd_misi_id, rpjpd_misi_id) VALUES (?, ?)',
                        [targetMisiId, rpjpdMisiId]
                    );
                }
            }

            if (Array.isArray(eksternal_ref_ids) && targetMisiId) {
                await pool.query('DELETE FROM rpjmd_misi_eksternal_link WHERE rpjmd_misi_id = ?', [targetMisiId]);
                const uniqueExtIds = [...new Set(eksternal_ref_ids.map(Number).filter(n => !isNaN(n) && n > 0))];
                for (const refId of uniqueExtIds) {
                    await pool.query(
                        'INSERT IGNORE INTO rpjmd_misi_eksternal_link (rpjmd_misi_id, referensi_id) VALUES (?, ?)',
                        [targetMisiId, refId]
                    );
                }
            }

            res.json({ success: true, message: 'Misi RPJMD berhasil disimpan' });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 4b. Save / Update RPJMD Tujuan
    saveTujuan: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const { id, misi_id, kode_tujuan, tujuan, indikator, satuan } = req.body;
            if (id) {
                await pool.query('UPDATE rpjmd_tujuan SET kode_tujuan = ?, tujuan = ?, indikator = ?, satuan = ? WHERE id = ?', [kode_tujuan, tujuan, indikator, satuan, id]);
            } else {
                await pool.query('INSERT INTO rpjmd_tujuan (misi_id, kode_tujuan, tujuan, indikator, satuan) VALUES (?, ?, ?, ?, ?)', [misi_id, kode_tujuan, tujuan, indikator, satuan]);
            }
            res.json({ success: true, message: 'Tujuan RPJMD berhasil disimpan' });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 5. Save / Update RPJMD Sasaran
    saveSasaran: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const {
                id, tujuan_id, rpjpd_sasaran_id, rpjpd_indikator_id, data_makro_id,
                kode_sasaran, sasaran, indikator, satuan, polaritas,
                baseline_t0, target_t1, target_t2, target_t3, target_t4, target_t5, target_akhir,
                pagu_t1, pagu_t2, pagu_t3, pagu_t4, pagu_t5
            } = req.body;

            const rpjpdId = rpjpd_sasaran_id ? Number(rpjpd_sasaran_id) : null;
            const rpjpdIndId = rpjpd_indikator_id ? Number(rpjpd_indikator_id) : null;
            const dataMakroId = data_makro_id ? Number(data_makro_id) : null;
            const validPolaritas = polaritas === 'Negatif' ? 'Negatif' : 'Positif';
            const paguTotal = (Number(pagu_t1) || 0) + (Number(pagu_t2) || 0) + (Number(pagu_t3) || 0) + (Number(pagu_t4) || 0) + (Number(pagu_t5) || 0);

            if (id) {
                await pool.query(`
                    UPDATE rpjmd_sasaran SET 
                        rpjpd_sasaran_id = ?, rpjpd_indikator_id = ?, data_makro_id = ?,
                        kode_sasaran = ?, sasaran = ?, indikator = ?, satuan = ?, polaritas = ?, baseline_t0 = ?,
                        target_t1 = ?, target_t2 = ?, target_t3 = ?, target_t4 = ?, target_t5 = ?, target_akhir = ?,
                        pagu_t1 = ?, pagu_t2 = ?, pagu_t3 = ?, pagu_t4 = ?, pagu_t5 = ?, pagu_total = ?
                    WHERE id = ?
                `, [
                    rpjpdId, rpjpdIndId, dataMakroId, kode_sasaran, sasaran, indikator, satuan, validPolaritas,
                    baseline_t0, target_t1, target_t2, target_t3, target_t4, target_t5, target_akhir,
                    pagu_t1 || 0, pagu_t2 || 0, pagu_t3 || 0, pagu_t4 || 0, pagu_t5 || 0, paguTotal, id
                ]);
            } else {
                await pool.query(`
                    INSERT INTO rpjmd_sasaran 
                    (tujuan_id, rpjpd_sasaran_id, rpjpd_indikator_id, data_makro_id, kode_sasaran, sasaran, indikator, satuan, polaritas, baseline_t0, target_t1, target_t2, target_t3, target_t4, target_t5, target_akhir, pagu_t1, pagu_t2, pagu_t3, pagu_t4, pagu_t5, pagu_total)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    tujuan_id, rpjpdId, rpjpdIndId, dataMakroId, kode_sasaran, sasaran, indikator, satuan, validPolaritas,
                    baseline_t0, target_t1, target_t2, target_t3, target_t4, target_t5, target_akhir,
                    pagu_t1 || 0, pagu_t2 || 0, pagu_t3 || 0, pagu_t4 || 0, pagu_t5 || 0, paguTotal
                ]);
            }

            res.json({ success: true, message: 'Sasaran RPJMD berhasil disimpan' });
        } catch (err) {
            console.error('Error in saveSasaran:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 5b. Save / Update Strategi RPJMD
    saveStrategi: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const { id, sasaran_id, kode_strategi, strategi } = req.body;
            if (!strategi || !strategi.trim()) {
                return res.status(400).json({ success: false, message: 'Strategi wajib diisi' });
            }
            if (id) {
                await pool.query('UPDATE rpjmd_strategi SET kode_strategi = ?, strategi = ? WHERE id = ?', [kode_strategi || '', strategi.trim(), id]);
            } else {
                let finalKode = kode_strategi && String(kode_strategi).trim() ? String(kode_strategi).trim() : null;
                if (!finalKode) {
                    const [cnt] = await pool.query('SELECT COUNT(*) as c FROM rpjmd_strategi WHERE sasaran_id = ?', [sasaran_id]);
                    finalKode = `ST.${(cnt[0]?.c || 0) + 1}`;
                }
                await pool.query('INSERT INTO rpjmd_strategi (sasaran_id, kode_strategi, strategi) VALUES (?, ?, ?)', [sasaran_id, finalKode, strategi.trim()]);
            }
            res.json({ success: true, message: 'Strategi RPJMD berhasil disimpan' });
        } catch (err) {
            console.error('Error in saveStrategi:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 5c. Save / Update Arah Kebijakan RPJMD
    saveArahKebijakan: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const { id, strategi_id, kode_arah_kebijakan, arah_kebijakan } = req.body;
            if (!arah_kebijakan || !arah_kebijakan.trim()) {
                return res.status(400).json({ success: false, message: 'Arah Kebijakan wajib diisi' });
            }
            if (id) {
                await pool.query('UPDATE rpjmd_arah_kebijakan SET kode_arah_kebijakan = ?, arah_kebijakan = ? WHERE id = ?', [kode_arah_kebijakan || '', arah_kebijakan.trim(), id]);
            } else {
                let finalKode = kode_arah_kebijakan && String(kode_arah_kebijakan).trim() ? String(kode_arah_kebijakan).trim() : null;
                if (!finalKode) {
                    const [cnt] = await pool.query('SELECT COUNT(*) as c FROM rpjmd_arah_kebijakan WHERE strategi_id = ?', [strategi_id]);
                    finalKode = `AK.${(cnt[0]?.c || 0) + 1}`;
                }
                await pool.query('INSERT INTO rpjmd_arah_kebijakan (strategi_id, kode_arah_kebijakan, arah_kebijakan) VALUES (?, ?, ?)', [strategi_id, finalKode, arah_kebijakan.trim()]);
            }
            res.json({ success: true, message: 'Arah Kebijakan RPJMD berhasil disimpan' });
        } catch (err) {
            console.error('Error in saveArahKebijakan:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 5d. Save / Update Program Prioritas RPJMD
    saveProgram: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const {
                id, sasaran_id, arah_kebijakan_id, instansi_id,
                kode_program, nama_program, indikator, satuan,
                pagu_t1, pagu_t2, pagu_t3, pagu_t4, pagu_t5
            } = req.body;
            if (!kode_program || !nama_program) {
                return res.status(400).json({ success: false, message: 'Kode program dan nama program wajib diisi' });
            }
            const akId = arah_kebijakan_id ? Number(arah_kebijakan_id) : null;
            const instId = instansi_id ? Number(instansi_id) : null;
            const paguTotal = (Number(pagu_t1) || 0) + (Number(pagu_t2) || 0) + (Number(pagu_t3) || 0) + (Number(pagu_t4) || 0) + (Number(pagu_t5) || 0);

            if (id) {
                await pool.query(`
                    UPDATE rpjmd_program SET
                        arah_kebijakan_id = ?, instansi_id = ?, kode_program = ?, nama_program = ?,
                        indikator = ?, satuan = ?,
                        pagu_t1 = ?, pagu_t2 = ?, pagu_t3 = ?, pagu_t4 = ?, pagu_t5 = ?, pagu_total = ?
                    WHERE id = ?
                `, [
                    akId, instId, kode_program.trim(), nama_program.trim(), indikator || null, satuan || null,
                    pagu_t1 || 0, pagu_t2 || 0, pagu_t3 || 0, pagu_t4 || 0, pagu_t5 || 0, paguTotal, id
                ]);
            } else {
                await pool.query(`
                    INSERT INTO rpjmd_program
                    (sasaran_id, arah_kebijakan_id, instansi_id, kode_program, nama_program, indikator, satuan, pagu_t1, pagu_t2, pagu_t3, pagu_t4, pagu_t5, pagu_total)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    sasaran_id, akId, instId, kode_program.trim(), nama_program.trim(), indikator || null, satuan || null,
                    pagu_t1 || 0, pagu_t2 || 0, pagu_t3 || 0, pagu_t4 || 0, pagu_t5 || 0, paguTotal
                ]);
            }
            res.json({ success: true, message: 'Program Prioritas RPJMD berhasil disimpan' });
        } catch (err) {
            console.error('Error in saveProgram:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // Delete RPJMD Item (Visi, Misi, Tujuan, Sasaran, Strategi, Arah Kebijakan, Program)
    deleteRPJMDItem: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak' });
            }
            const { type, id } = req.params;
            const tableMap = {
                visi: 'rpjmd_visi',
                misi: 'rpjmd_misi',
                tujuan: 'rpjmd_tujuan',
                sasaran: 'rpjmd_sasaran',
                strategi: 'rpjmd_strategi',
                arah_kebijakan: 'rpjmd_arah_kebijakan',
                program: 'rpjmd_program'
            };
            const tableName = tableMap[type];
            if (!tableName) return res.status(400).json({ success: false, message: 'Tipe item tidak valid' });

            await pool.query(`DELETE FROM ${tableName} WHERE id = ?`, [id]);
            res.json({ success: true, message: `Item ${type.toUpperCase()} RPJMD berhasil dihapus` });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 6. Get Renstra Data (Tujuan OPD -> Sub-Kegiatan + Status Verifikasi)
    getRenstra: async (req, res) => {
        try {
            const { periode_id, instansi_id } = req.query;
            let targetInstansiId = instansi_id || req.user?.instansi_id;

            if (!targetInstansiId) {
                return res.status(400).json({ success: false, message: 'Instansi ID wajib dispesifikasikan' });
            }

            let targetPeriodeId = periode_id;
            if (!targetPeriodeId) {
                const [activePeriod] = await pool.query('SELECT id FROM rpjmd_periode WHERE is_active = TRUE LIMIT 1');
                targetPeriodeId = activePeriod[0]?.id || 1;
            }

            // Get verification status
            const [verifikasi] = await pool.query(
                'SELECT * FROM renstra_verifikasi WHERE periode_id = ? AND instansi_id = ?',
                [targetPeriodeId, targetInstansiId]
            );

            // Get Sub Kegiatan OPD
            const [subKegiatanList] = await pool.query(`
                SELECT rsk.*, rs.sasaran as renstra_sasaran_nama, rjs.sasaran as rpjmd_sasaran_nama
                FROM renstra_sub_kegiatan rsk
                LEFT JOIN renstra_sasaran rs ON rsk.renstra_sasaran_id = rs.id
                LEFT JOIN renstra_tujuan rt ON rs.renstra_tujuan_id = rt.id
                LEFT JOIN rpjmd_sasaran rjs ON rt.rpjmd_sasaran_id = rjs.id
                WHERE rsk.periode_id = ? AND rsk.instansi_id = ?
                ORDER BY rsk.kode_program ASC, rsk.kode_kegiatan ASC, rsk.kode_sub_kegiatan ASC
            `, [targetPeriodeId, targetInstansiId]);

            res.json({
                success: true,
                periode_id: targetPeriodeId,
                instansi_id: targetInstansiId,
                verifikasi: verifikasi[0] || { status: 'draft', is_locked: false, catatan_bapperida: '' },
                data: subKegiatanList
            });
        } catch (err) {
            console.error('Error in getRenstra:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 7. Save / Update Sub-Kegiatan Renstra 5 Tahunan
    saveRenstraSubKegiatan: async (req, res) => {
        try {
            const {
                id, periode_id, instansi_id, renstra_sasaran_id,
                kode_program, nama_program, kode_kegiatan, nama_kegiatan, kode_sub_kegiatan, nama_sub_kegiatan,
                indikator, satuan, baseline_t0, target_t1, target_t2, target_t3, target_t4, target_t5, target_akhir,
                pagu_t1, pagu_t2, pagu_t3, pagu_t4, pagu_t5
            } = req.body;

            const targetInstansiId = instansi_id || req.user?.instansi_id;
            const isBapperida = await canEditRpjmd(req.user);

            // Access check: OPD can only edit their own instansi unless Bapperida
            if (!isBapperida && Number(targetInstansiId) !== Number(req.user?.instansi_id)) {
                return res.status(403).json({ success: false, message: 'Akses ditolak: Tidak dapat mengedit Renstra OPD lain' });
            }

            // Lock check
            const [verifikasi] = await pool.query(
                'SELECT is_locked, status FROM renstra_verifikasi WHERE periode_id = ? AND instansi_id = ?',
                [periode_id, targetInstansiId]
            );

            if (verifikasi[0]?.is_locked && !isBapperida) {
                return res.status(403).json({ success: false, message: 'Data Renstra telah dikunci oleh Bapperida. Hubungi admin untuk mengajukan perbaikan.' });
            }

            const paguTotal = (Number(pagu_t1) || 0) + (Number(pagu_t2) || 0) + (Number(pagu_t3) || 0) + (Number(pagu_t4) || 0) + (Number(pagu_t5) || 0);

            if (id) {
                await pool.query(`
                    UPDATE renstra_sub_kegiatan SET
                        renstra_sasaran_id = ?, kode_program = ?, nama_program = ?, kode_kegiatan = ?, nama_kegiatan = ?,
                        kode_sub_kegiatan = ?, nama_sub_kegiatan = ?, indikator = ?, satuan = ?, baseline_t0 = ?,
                        target_t1 = ?, target_t2 = ?, target_t3 = ?, target_t4 = ?, target_t5 = ?, target_akhir = ?,
                        pagu_t1 = ?, pagu_t2 = ?, pagu_t3 = ?, pagu_t4 = ?, pagu_t5 = ?, pagu_total = ?
                    WHERE id = ?
                `, [
                    renstra_sasaran_id || null, kode_program, nama_program, kode_kegiatan, nama_kegiatan,
                    kode_sub_kegiatan, nama_sub_kegiatan, indikator, satuan, baseline_t0,
                    target_t1, target_t2, target_t3, target_t4, target_t5, target_akhir,
                    pagu_t1, pagu_t2, pagu_t3, pagu_t4, pagu_t5, paguTotal, id
                ]);
            } else {
                await pool.query(`
                    INSERT INTO renstra_sub_kegiatan
                    (periode_id, instansi_id, renstra_sasaran_id, kode_program, nama_program, kode_kegiatan, nama_kegiatan, kode_sub_kegiatan, nama_sub_kegiatan, indikator, satuan, baseline_t0, target_t1, target_t2, target_t3, target_t4, target_t5, target_akhir, pagu_t1, pagu_t2, pagu_t3, pagu_t4, pagu_t5, pagu_total)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    periode_id, targetInstansiId, renstra_sasaran_id || null, kode_program, nama_program, kode_kegiatan, nama_kegiatan, kode_sub_kegiatan, nama_sub_kegiatan, indikator, satuan, baseline_t0, target_t1, target_t2, target_t3, target_t4, target_t5, target_akhir, pagu_t1, pagu_t2, pagu_t3, pagu_t4, pagu_t5, paguTotal
                ]);
            }

            res.json({ success: true, message: 'Sub-Kegiatan Renstra 5 Tahunan berhasil disimpan' });
        } catch (err) {
            console.error('Error in saveRenstraSubKegiatan:', err);
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 8. Delete Sub-Kegiatan Renstra
    deleteRenstraSubKegiatan: async (req, res) => {
        try {
            const { id } = req.params;
            await pool.query('DELETE FROM renstra_sub_kegiatan WHERE id = ?', [id]);
            res.json({ success: true, message: 'Item Sub-Kegiatan Renstra berhasil dihapus' });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 9. Submit Renstra PD to Bapperida
    submitRenstra: async (req, res) => {
        try {
            const { periode_id, instansi_id } = req.body;
            const targetInstansiId = instansi_id || req.user?.instansi_id;

            await pool.query(`
                INSERT INTO renstra_verifikasi (periode_id, instansi_id, status, submitted_at)
                VALUES (?, ?, 'submitted', NOW())
                ON DUPLICATE KEY UPDATE status = 'submitted', submitted_at = NOW()
            `, [periode_id, targetInstansiId]);

            res.json({ success: true, message: 'Renstra berhasil diajukan ke Bapperida untuk verifikasi' });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 10. Bapperida Verification & Locking
    verifyRenstra: async (req, res) => {
        try {
            if (!(await canEditRpjmd(req.user))) {
                return res.status(403).json({ success: false, message: 'Akses ditolak: Hanya Bapperida yang dapat melakukan verifikasi' });
            }

            const { periode_id, instansi_id, status, is_locked, catatan_bapperida } = req.body;

            await pool.query(`
                INSERT INTO renstra_verifikasi (periode_id, instansi_id, status, is_locked, catatan_bapperida, verified_by, verified_at)
                VALUES (?, ?, ?, ?, ?, ?, NOW())
                ON DUPLICATE KEY UPDATE 
                    status = VALUES(status),
                    is_locked = VALUES(is_locked),
                    catatan_bapperida = VALUES(catatan_bapperida),
                    verified_by = VALUES(verified_by),
                    verified_at = NOW()
            `, [periode_id, instansi_id, status, is_locked ? 1 : 0, catatan_bapperida || '', req.user?.id || null]);

            res.json({ success: true, message: `Status Renstra berhasil diperbarui ke '${status}'` });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // 11. QAF: Toggle Quick Access
    toggleQuickAccess: async (req, res) => {
        try {
            const { id } = req.body;
            const [rows] = await pool.query('SELECT is_quick_access FROM renstra_sub_kegiatan WHERE id = ?', [id]);
            if (!rows.length) return res.status(404).json({ success: false, message: 'Item tidak ditemukan' });

            const newStatus = !rows[0].is_quick_access;
            await pool.query('UPDATE renstra_sub_kegiatan SET is_quick_access = ? WHERE id = ?', [newStatus, id]);

            res.json({
                success: true,
                is_quick_access: newStatus,
                message: newStatus ? 'Berhasil ditambahkan ke Quick Access' : 'Dihapus dari Quick Access'
            });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    }
};

module.exports = rpjmdRenstraController;
