const pool = require('../../../config/db');

let _regionTableEnsured = false;

const ensureAppRegionsTable = async () => {
    if (_regionTableEnsured) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS app_regions (
            id INT AUTO_INCREMENT PRIMARY KEY,
            provinsi_id INT NULL,
            provinsi_nama VARCHAR(150) NOT NULL,
            kota_kabupaten_id INT NULL,
            kota_kabupaten_nama VARCHAR(150) NULL,
            tingkat ENUM('provinsi', 'kabupaten_kota') NOT NULL DEFAULT 'kabupaten_kota',
            keterangan VARCHAR(255) NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
    `);
    const [existing] = await pool.query('SELECT COUNT(*) AS cnt FROM app_regions');
    if ((existing[0]?.cnt || 0) === 0) {
        // Seed default wilayah aktif: Kabupaten Bogor, Jawa Barat
        let provId = null;
        let kotaId = null;
        try {
            const [pRows] = await pool.query("SELECT id FROM master_provinsi WHERE nama LIKE '%Jawa Barat%' LIMIT 1");
            if (pRows.length > 0) provId = pRows[0].id;
            const [kRows] = await pool.query("SELECT id FROM master_kota_kabupaten WHERE nama LIKE '%Bogor%' AND nama LIKE '%Kabupaten%' LIMIT 1");
            if (kRows.length > 0) kotaId = kRows[0].id;
        } catch {}
        await pool.query(
            `INSERT INTO app_regions (provinsi_id, provinsi_nama, kota_kabupaten_id, kota_kabupaten_nama, tingkat, keterangan, is_active)
             VALUES (?, 'Jawa Barat', ?, 'Kabupaten Bogor', 'kabupaten_kota', 'Wilayah aktif default (Pemkab Bogor)', 1)`,
            [provId, kotaId]
        );
    }
    _regionTableEnsured = true;
};

const wilayahController = {
    // Get all provinsi
    getProvinsi: async (req, res) => {
        try {
            const [rows] = await pool.query('SELECT id, nama FROM master_provinsi ORDER BY nama');
            res.json({ success: true, data: rows });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // Get kota/kabupaten by provinsi_id
    getKotaByProvinsi: async (req, res) => {
        try {
            const { provinsiId } = req.params;
            const [rows] = await pool.query(
                'SELECT id, nama FROM master_kota_kabupaten WHERE provinsi_id = ? ORDER BY nama',
                [provinsiId]
            );
            res.json({ success: true, data: rows });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // Get ALL kota/kabupaten (for tempat lahir searchable dropdown)
    getAllKota: async (req, res) => {
        try {
            const [rows] = await pool.query(`
                SELECT k.id, k.nama, k.provinsi_id, p.nama as provinsi_nama
                FROM master_kota_kabupaten k
                LEFT JOIN master_provinsi p ON k.provinsi_id = p.id
                ORDER BY k.nama
            `);
            res.json({ success: true, data: rows });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // Get kecamatan by kota_kabupaten_id
    getKecamatanByKota: async (req, res) => {
        try {
            const { kotaId } = req.params;
            const [rows] = await pool.query(
                'SELECT id, nama FROM master_kecamatan WHERE kota_kabupaten_id = ? ORDER BY nama',
                [kotaId]
            );
            res.json({ success: true, data: rows });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // Get kelurahan by kecamatan_id
    getKelurahanByKecamatan: async (req, res) => {
        try {
            const { kecamatanId } = req.params;
            const [rows] = await pool.query(
                'SELECT id, nama, tipe FROM master_kelurahan WHERE kecamatan_id = ? ORDER BY nama',
                [kecamatanId]
            );
            res.json({ success: true, data: rows });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    // --- MANAJEMEN REGION AKTIF DASHBOARD ---
    getActiveRegion: async (req, res) => {
        try {
            await ensureAppRegionsTable();
            const [rows] = await pool.query(
                'SELECT * FROM app_regions WHERE is_active = 1 ORDER BY id ASC LIMIT 1'
            );
            if (rows.length === 0) {
                const [first] = await pool.query('SELECT * FROM app_regions ORDER BY id ASC LIMIT 1');
                return res.json({ success: true, data: first[0] || null });
            }
            res.json({ success: true, data: rows[0] });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    getRegions: async (req, res) => {
        try {
            await ensureAppRegionsTable();
            const [rows] = await pool.query('SELECT * FROM app_regions ORDER BY is_active DESC, id ASC');
            res.json({ success: true, data: rows });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    createRegion: async (req, res) => {
        try {
            await ensureAppRegionsTable();
            const { provinsi_id, provinsi_nama, kota_kabupaten_id, kota_kabupaten_nama, tingkat = 'kabupaten_kota', keterangan, is_active } = req.body;
            if (!provinsi_nama) {
                return res.status(400).json({ success: false, message: 'Nama provinsi wajib diisi.' });
            }
            if (tingkat === 'kabupaten_kota' && !kota_kabupaten_nama) {
                return res.status(400).json({ success: false, message: 'Nama kabupaten/kota wajib diisi.' });
            }
            if (is_active) {
                await pool.query('UPDATE app_regions SET is_active = 0');
            }
            const [result] = await pool.query(
                `INSERT INTO app_regions (provinsi_id, provinsi_nama, kota_kabupaten_id, kota_kabupaten_nama, tingkat, keterangan, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [provinsi_id || null, provinsi_nama.trim(), kota_kabupaten_id || null, kota_kabupaten_nama ? kota_kabupaten_nama.trim() : null, tingkat, keterangan || null, is_active ? 1 : 0]
            );
            res.status(201).json({ success: true, data: { id: result.insertId }, message: 'Region berhasil ditambahkan.' });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    updateRegion: async (req, res) => {
        try {
            await ensureAppRegionsTable();
            const { id } = req.params;
            const { provinsi_id, provinsi_nama, kota_kabupaten_id, kota_kabupaten_nama, tingkat = 'kabupaten_kota', keterangan, is_active } = req.body;
            if (!provinsi_nama) {
                return res.status(400).json({ success: false, message: 'Nama provinsi wajib diisi.' });
            }
            if (is_active) {
                await pool.query('UPDATE app_regions SET is_active = 0 WHERE id != ?', [id]);
            }
            await pool.query(
                `UPDATE app_regions
                 SET provinsi_id = ?, provinsi_nama = ?, kota_kabupaten_id = ?, kota_kabupaten_nama = ?, tingkat = ?, keterangan = ?, is_active = ?
                 WHERE id = ?`,
                [provinsi_id || null, provinsi_nama.trim(), kota_kabupaten_id || null, kota_kabupaten_nama ? kota_kabupaten_nama.trim() : null, tingkat, keterangan || null, is_active ? 1 : 0, id]
            );
            res.json({ success: true, message: 'Region berhasil diperbarui.' });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    activateRegion: async (req, res) => {
        try {
            await ensureAppRegionsTable();
            const { id } = req.params;
            const [check] = await pool.query('SELECT id FROM app_regions WHERE id = ?', [id]);
            if (check.length === 0) {
                return res.status(404).json({ success: false, message: 'Region tidak ditemukan.' });
            }
            await pool.query('UPDATE app_regions SET is_active = 0');
            await pool.query('UPDATE app_regions SET is_active = 1 WHERE id = ?', [id]);
            res.json({ success: true, message: 'Region aktif berhasil diubah.' });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    },

    deleteRegion: async (req, res) => {
        try {
            await ensureAppRegionsTable();
            const { id } = req.params;
            const [rows] = await pool.query('SELECT is_active FROM app_regions WHERE id = ?', [id]);
            if (rows.length === 0) {
                return res.status(404).json({ success: false, message: 'Region tidak ditemukan.' });
            }
            if (rows[0].is_active === 1) {
                return res.status(400).json({ success: false, message: 'Region yang sedang aktif tidak bisa dihapus. Aktifkan region lain terlebih dahulu.' });
            }
            await pool.query('DELETE FROM app_regions WHERE id = ?', [id]);
            res.json({ success: true, message: 'Region berhasil dihapus.' });
        } catch (err) {
            res.status(500).json({ success: false, message: err.message });
        }
    }
};

module.exports = wilayahController;
