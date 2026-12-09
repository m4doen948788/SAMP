const pool = require('../../../config/db');
const { ensureDataMakroTablesAndData } = require('../utils/ensureDataMakro');

let historyTableEnsured = false;
let singkatanAndParentsEnsured = false;

async function ensureSingkatanAndParentsSchema() {
    if (singkatanAndParentsEnsured) return;
    try {
        // 1. Ensure singkatan, rumus, definisi columns on data_makro
        const [cols] = await pool.query("SHOW COLUMNS FROM data_makro LIKE 'singkatan'");
        if (cols.length === 0) {
            await pool.query("ALTER TABLE data_makro ADD COLUMN singkatan VARCHAR(100) NULL AFTER nama_data");
        }
        const [rumusCols] = await pool.query("SHOW COLUMNS FROM data_makro LIKE 'rumus'");
        if (rumusCols.length === 0) {
            await pool.query("ALTER TABLE data_makro ADD COLUMN rumus TEXT NULL AFTER singkatan");
        }
        const [defCols] = await pool.query("SHOW COLUMNS FROM data_makro LIKE 'definisi'");
        if (defCols.length === 0) {
            await pool.query("ALTER TABLE data_makro ADD COLUMN definisi TEXT NULL AFTER rumus");
        }
        const [urlCols] = await pool.query("SHOW COLUMNS FROM data_makro LIKE 'sumber_url'");
        if (urlCols.length === 0) {
            await pool.query("ALTER TABLE data_makro ADD COLUMN sumber_url TEXT NULL AFTER sumber_data");
        }

        // 2. Ensure data_makro_parents table (many-to-many parent-child)
        await pool.query(`
            CREATE TABLE IF NOT EXISTS data_makro_parents (
                id INT AUTO_INCREMENT PRIMARY KEY,
                data_makro_id INT NOT NULL,
                parent_id INT NOT NULL,
                UNIQUE KEY uniq_dm_parent (data_makro_id, parent_id),
                INDEX idx_dm_parent (parent_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // Backfill from legacy single parent_id if data_makro_parents is empty
        await pool.query(`
            INSERT IGNORE INTO data_makro_parents (data_makro_id, parent_id)
            SELECT id, parent_id FROM data_makro WHERE parent_id IS NOT NULL
        `);

        // 3. One-time migration: move trailing abbreviations (" - IPM" or "(IPM)") from nama_data to singkatan
        try {
            const [flagRows] = await pool.query(
                "SELECT setting_value FROM user_dashboard_settings WHERE user_id = 0 AND setting_key = 'makro_singkatan_migrated_v2'"
            );
            if (flagRows.length === 0) {
                const [allDm] = await pool.query("SELECT id, nama_data, singkatan FROM data_makro");
                const unitBlacklist = /^(tahun|persen|jiwa|rupiah|poin|indeks|orang|unit|buah|hari|bulan|persentase|rp)$/i;
                for (const row of allDm) {
                    const name = String(row.nama_data || '').trim();
                    let match = name.match(/^(.*?)\s+[-–—]\s+([A-Za-z0-9./-]{2,25})\s*$/);
                    if (!match) {
                        match = name.match(/^(.*?)\s*\(([^()]{2,25})\)\s*$/);
                    }
                    if (!match) continue;
                    const cleanName = match[1].trim();
                    const abbr = match[2].trim();
                    if (!cleanName || unitBlacklist.test(abbr)) continue;
                    if (/[A-Z]{2,}/.test(abbr)) {
                        const finalSingkatan = (row.singkatan && String(row.singkatan).trim()) ? String(row.singkatan).trim() : abbr;
                        await pool.query(
                            "UPDATE data_makro SET nama_data = ?, singkatan = ? WHERE id = ?",
                            [cleanName, finalSingkatan, row.id]
                        );
                    }
                }
                await pool.query(
                    "INSERT INTO user_dashboard_settings (user_id, setting_key, setting_value) VALUES (0, 'makro_singkatan_migrated_v2', 'true') ON DUPLICATE KEY UPDATE setting_value = 'true'"
                );
            }
        } catch (migErr) {
            console.warn('[dataMakro] Singkatan migration note:', migErr.message);
        }

        singkatanAndParentsEnsured = true;
    } catch (e) {
        console.warn('[dataMakro] Schema ensure warning:', e.message);
    }
}

async function ensureHistoryTable() {
    if (historyTableEnsured) return;
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS data_makro_history (
                id INT AUTO_INCREMENT PRIMARY KEY,
                data_makro_id INT NOT NULL,
                action_type ENUM('nilai', 'indikator', 'pegawai') NOT NULL DEFAULT 'nilai',
                tahun INT NULL,
                tipe VARCHAR(20) NULL,
                nilai_lama VARCHAR(255) NULL,
                nilai_baru VARCHAR(255) NULL,
                keterangan VARCHAR(255) NULL,
                updated_by INT NULL,
                updated_by_name VARCHAR(255) NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_makro_history (data_makro_id, created_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        historyTableEnsured = true;
    } catch (e) {
        console.warn('[dataMakroHistory] Table ensure warning:', e.message);
    }
}

async function resolveActor(req) {
    let profilId = req.user?.profil_pegawai_id || req.body?.updated_by || null;
    let actorName = req.user?.nama_lengkap || null;
    if ((!profilId || !actorName) && req.user?.id) {
        try {
            const [uRows] = await pool.query(
                `SELECT u.profil_pegawai_id, COALESCE(pp.nama_lengkap, u.nama_lengkap, u.username) AS actor_name
                 FROM users u
                 LEFT JOIN profil_pegawai pp ON u.profil_pegawai_id = pp.id
                 WHERE u.id = ?`,
                [req.user.id]
            );
            if (uRows.length > 0) {
                if (!profilId) profilId = uRows[0].profil_pegawai_id || null;
                if (!actorName) actorName = uRows[0].actor_name || null;
            }
        } catch (e) {}
    }
    return { profilId, actorName };
}

async function logMakroHistory(entry) {
    try {
        await ensureHistoryTable();
        await pool.query(
            `INSERT INTO data_makro_history
             (data_makro_id, action_type, tahun, tipe, nilai_lama, nilai_baru, keterangan, updated_by, updated_by_name)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                entry.data_makro_id,
                entry.action_type || 'nilai',
                entry.tahun || null,
                entry.tipe || null,
                entry.nilai_lama ?? null,
                entry.nilai_baru ?? null,
                entry.keterangan || null,
                entry.updated_by || null,
                entry.updated_by_name || null
            ]
        );
    } catch (e) {
        console.warn('[dataMakroHistory] Log warning:', e.message);
    }
}

// 1. Get all indikator rows (basic info)
const getAll = async (req, res) => {
    try {
        await ensureSingkatanAndParentsSchema();
        let [rows] = await pool.query(`
            SELECT dm.*, COALESCE(ms.satuan, '') as satuan_nama
            FROM data_makro dm
            LEFT JOIN master_satuan ms ON dm.satuan_id = ms.id
            ORDER BY dm.urutan ASC, dm.id ASC
        `);

        // If no indicators exist, automatically initialize default indicators & values
        if (rows.length === 0) {
            await ensureDataMakroTablesAndData();
            const [reloadedRows] = await pool.query(`
                SELECT dm.*, COALESCE(ms.satuan, '') as satuan_nama
                FROM data_makro dm
                LEFT JOIN master_satuan ms ON dm.satuan_id = ms.id
                ORDER BY dm.urutan ASC, dm.id ASC
            `);
            rows = reloadedRows;
        }

        // Fetch all multi-tematiks safely
        let dmtRows = [];
        try {
            const [tRows] = await pool.query(`
                SELECT dmt.data_makro_id, dmt.tematik_id, COALESCE(mt.nama, '') as tematik_nama
                FROM data_makro_tematik dmt
                LEFT JOIN master_tematik mt ON dmt.tematik_id = mt.id
            `);
            dmtRows = tRows;
        } catch (e) {
            console.warn('[getAll] Note on data_makro_tematik:', e.message);
        }

        // Fetch all assigned pegawai safely
        let pegawaiRows = [];
        try {
            const [pRows] = await pool.query(`
                SELECT dmp.data_makro_id, dmp.profil_pegawai_id, COALESCE(pp.nama_lengkap, '') as nama_lengkap
                FROM data_makro_pegawai dmp
                LEFT JOIN profil_pegawai pp ON dmp.profil_pegawai_id = pp.id
            `);
            pegawaiRows = pRows;
        } catch (e) {
            console.warn('[getAll] Note on data_makro_pegawai:', e.message);
        }

        // Fetch all multi-parents safely
        let parentRows = [];
        try {
            const [prRows] = await pool.query('SELECT data_makro_id, parent_id FROM data_makro_parents');
            parentRows = prRows;
        } catch (e) {
            console.warn('[getAll] Note on data_makro_parents:', e.message);
        }

        const data = rows.map(row => {
            const rowTematiks = dmtRows.filter(t => t.data_makro_id === row.id);
            const tematikIds = rowTematiks.map(t => t.tematik_id);
            const tematikNames = rowTematiks.map(t => t.tematik_nama).filter(Boolean);
            const assignedPegawaiRows = pegawaiRows.filter(p => p.data_makro_id === row.id);
            const assignedPegawai = assignedPegawaiRows.map(p => p.profil_pegawai_id);
            const assignedPegawaiNames = assignedPegawaiRows.map(p => p.nama_lengkap).filter(Boolean);
            const rowParentIds = parentRows.filter(p => p.data_makro_id === row.id).map(p => p.parent_id);
            const parentIds = rowParentIds.length > 0 ? rowParentIds : (row.parent_id ? [row.parent_id] : []);
            const subIds = parentRows.filter(p => p.parent_id === row.id).map(p => p.data_makro_id);

            return {
                ...row,
                parent_ids: parentIds,
                sub_ids: subIds,
                tematik_ids: tematikIds,
                tematik_nama: tematikNames.length > 0 ? tematikNames.join(', ') : '',
                assigned_pegawai_ids: assignedPegawai,
                assigned_pegawai_names: assignedPegawaiNames
            };
        });

        res.json({ success: true, data });
    } catch (err) {
        console.error('[getAll] Error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

// 2. Get rows with values (pivoted for the main view)
const getWithNilai = async (req, res) => {
    try {
        await ensureSingkatanAndParentsSchema();
        const { tahun_start, tahun_end } = req.query;
        const start = tahun_start ? parseInt(tahun_start) : 2015;
        const end = tahun_end ? parseInt(tahun_end) : 2035;

        // Fetch indicators
        let [rows] = await pool.query(`
            SELECT dm.*, COALESCE(ms.satuan, '') as satuan_nama
            FROM data_makro dm
            LEFT JOIN master_satuan ms ON dm.satuan_id = ms.id
            WHERE dm.is_active = 1 OR dm.is_active IS NULL
            ORDER BY dm.urutan ASC, dm.id ASC
        `);

        // If table empty or no active indicators found, auto-ensure tables and seed indicators
        if (rows.length === 0) {
            await ensureDataMakroTablesAndData();
            const [reloadedRows] = await pool.query(`
                SELECT dm.*, COALESCE(ms.satuan, '') as satuan_nama
                FROM data_makro dm
                LEFT JOIN master_satuan ms ON dm.satuan_id = ms.id
                WHERE dm.is_active = 1 OR dm.is_active IS NULL
                ORDER BY dm.urutan ASC, dm.id ASC
            `);
            rows = reloadedRows;
        }

        // Fetch values for the range safely
        let nilaiRows = [];
        try {
            const [nRows] = await pool.query(`
                SELECT dmn.*, COALESCE(pp.nama_lengkap, '') as updated_by_nama
                FROM data_makro_nilai dmn
                LEFT JOIN profil_pegawai pp ON dmn.updated_by = pp.id
                WHERE dmn.tahun BETWEEN ? AND ?
            `, [start, end]);
            nilaiRows = nRows;

            // If nilai is completely empty in database, trigger auto-seed and re-fetch
            if (nilaiRows.length === 0) {
                await ensureDataMakroTablesAndData();
                const [reloadedNilai] = await pool.query(`
                    SELECT dmn.*, COALESCE(pp.nama_lengkap, '') as updated_by_nama
                    FROM data_makro_nilai dmn
                    LEFT JOIN profil_pegawai pp ON dmn.updated_by = pp.id
                    WHERE dmn.tahun BETWEEN ? AND ?
                `, [start, end]);
                nilaiRows = reloadedNilai;
            }
        } catch (queryErr) {
            if (queryErr.message && queryErr.message.includes("updated_by")) {
                try {
                    await pool.query("ALTER TABLE data_makro_nilai ADD COLUMN updated_by INT NULL");
                } catch (e) {}
                try {
                    const [fallbackRows] = await pool.query(`
                        SELECT dmn.*, '' as updated_by_nama
                        FROM data_makro_nilai dmn
                        WHERE dmn.tahun BETWEEN ? AND ?
                    `, [start, end]);
                    nilaiRows = fallbackRows;
                } catch (e) {}
            } else {
                console.warn('[getWithNilai] Note on data_makro_nilai:', queryErr.message);
            }
        }

        // Fetch all assignments for these indicators safely
        let pegawaiRows = [];
        try {
            const [pRows] = await pool.query(`
                SELECT dmp.data_makro_id, dmp.profil_pegawai_id, COALESCE(pp.nama_lengkap, '') as nama_lengkap
                FROM data_makro_pegawai dmp
                LEFT JOIN profil_pegawai pp ON dmp.profil_pegawai_id = pp.id
            `);
            pegawaiRows = pRows;
        } catch (e) {
            console.warn('[getWithNilai] Note on data_makro_pegawai:', e.message);
        }

        // Fetch all multi-tematiks safely
        let dmtRows = [];
        try {
            const [tRows] = await pool.query(`
                SELECT dmt.data_makro_id, dmt.tematik_id, COALESCE(mt.nama, '') as tematik_nama
                FROM data_makro_tematik dmt
                LEFT JOIN master_tematik mt ON dmt.tematik_id = mt.id
            `);
            dmtRows = tRows;
        } catch (e) {
            console.warn('[getWithNilai] Note on data_makro_tematik:', e.message);
        }

        // Fetch all multi-parents safely
        let parentRows = [];
        try {
            const [prRows] = await pool.query('SELECT data_makro_id, parent_id FROM data_makro_parents');
            parentRows = prRows;
        } catch (e) {
            console.warn('[getWithNilai] Note on data_makro_parents:', e.message);
        }

        // Merge values and assignments into indicators
        const data = rows.map(row => {
            const values = nilaiRows.filter(nv => nv.data_makro_id === row.id);
            const nilaiMap = {};
            const nilaiMetaMap = {};
            values.forEach(v => {
                const key = `${v.tahun}_${v.tipe}`;
                nilaiMap[key] = v.nilai;
                nilaiMetaMap[key] = {
                    nilai: v.nilai,
                    updated_at: v.updated_at,
                    updated_by: v.updated_by,
                    updated_by_nama: v.updated_by_nama || null
                };
            });

            const assignedPegawaiRows = pegawaiRows.filter(p => p.data_makro_id === row.id);
            const assignedPegawai = assignedPegawaiRows.map(p => p.profil_pegawai_id);
            const assignedPegawaiNames = assignedPegawaiRows.map(p => p.nama_lengkap).filter(Boolean);

            const rowTematiks = dmtRows.filter(t => t.data_makro_id === row.id);
            const tematikIds = rowTematiks.map(t => t.tematik_id);
            const tematikNames = rowTematiks.map(t => t.tematik_nama).filter(Boolean);
            const rowParentIds = parentRows.filter(p => p.data_makro_id === row.id).map(p => p.parent_id);
            const parentIds = rowParentIds.length > 0 ? rowParentIds : (row.parent_id ? [row.parent_id] : []);
            const subIds = parentRows.filter(p => p.parent_id === row.id).map(p => p.data_makro_id);

            return { 
                ...row, 
                parent_ids: parentIds,
                sub_ids: subIds,
                nilai: nilaiMap,
                nilai_meta: nilaiMetaMap,
                assigned_pegawai_ids: assignedPegawai,
                assigned_pegawai_names: assignedPegawaiNames,
                tematik_ids: tematikIds,
                tematik_nama: tematikNames.length > 0 ? tematikNames.join(', ') : ''
            };
        });

        res.json({ success: true, data });
    } catch (err) {
        console.error('[getWithNilai] Error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

// 3. Create indikator
const create = async (req, res) => {
    try {
        await ensureSingkatanAndParentsSchema();
        const { nama_data, singkatan, rumus, definisi, kode, tematik_id, tematik_ids, sumber_data, sumber_url, satuan_id, urutan, parent_id, parent_ids } = req.body;
        if (!nama_data) {
            return res.status(400).json({ success: false, message: 'Nama data wajib diisi' });
        }
        const effectiveTematikIds = Array.isArray(tematik_ids) ? tematik_ids : (tematik_id ? [tematik_id] : []);
        const firstTematikId = effectiveTematikIds[0] || null;
        const effectiveParentIds = Array.isArray(parent_ids)
            ? parent_ids.map(Number).filter(n => !Number.isNaN(n))
            : (parent_id ? [Number(parent_id)] : []);
        const firstParentId = effectiveParentIds[0] || null;

        const [result] = await pool.query(
            'INSERT INTO data_makro (nama_data, singkatan, rumus, definisi, kode, tematik_id, sumber_data, sumber_url, satuan_id, urutan, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [nama_data, singkatan || null, rumus || null, definisi || null, kode || '', firstTematikId, sumber_data || '', sumber_url ? String(sumber_url).trim() : null, satuan_id || null, urutan || 0, firstParentId]
        );
        const newId = result.insertId;

        if (effectiveTematikIds.length > 0) {
            const values = effectiveTematikIds.map(tid => [newId, tid]);
            await pool.query('INSERT INTO data_makro_tematik (data_makro_id, tematik_id) VALUES ?', [values]);
        }

        if (effectiveParentIds.length > 0) {
            const pValues = effectiveParentIds.map(pid => [newId, pid]);
            await pool.query('INSERT IGNORE INTO data_makro_parents (data_makro_id, parent_id) VALUES ?', [pValues]);
        }

        res.status(201).json({ success: true, data: { id: newId, ...req.body, parent_id: firstParentId, parent_ids: effectiveParentIds, tematik_ids: effectiveTematikIds, nilai: {}, nilai_meta: {}, assigned_pegawai_ids: [], assigned_pegawai_names: [], tematik_nama: '', satuan_nama: '' } });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 4. Update indikator
const update = async (req, res) => {
    try {
        await ensureSingkatanAndParentsSchema();
        const { nama_data, singkatan, rumus, definisi, kode, tematik_id, tematik_ids, sumber_data, sumber_url, satuan_id, urutan, parent_id, parent_ids, sub_ids, is_active } = req.body;
        const effectiveTematikIds = Array.isArray(tematik_ids) ? tematik_ids : (tematik_id ? [tematik_id] : (tematik_ids === null ? [] : undefined));
        const firstTematikId = effectiveTematikIds !== undefined ? (effectiveTematikIds[0] || null) : tematik_id;

        const effectiveParentIds = Array.isArray(parent_ids)
            ? parent_ids.map(Number).filter(n => !Number.isNaN(n) && n !== Number(req.params.id))
            : (parent_id !== undefined ? (parent_id ? [Number(parent_id)] : []) : undefined);
        const firstParentId = effectiveParentIds !== undefined ? (effectiveParentIds[0] || null) : (parent_id || null);

        const [result] = await pool.query(
            'UPDATE data_makro SET nama_data = ?, singkatan = ?, rumus = ?, definisi = ?, kode = ?, tematik_id = ?, sumber_data = ?, sumber_url = ?, satuan_id = ?, urutan = ?, parent_id = ?, is_active = ? WHERE id = ?',
            [nama_data, singkatan || null, rumus || null, definisi || null, kode || '', firstTematikId ?? null, sumber_data || '', sumber_url ? String(sumber_url).trim() : null, satuan_id || null, urutan || 0, firstParentId, is_active ?? 1, req.params.id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Data tidak ditemukan' });
        }

        if (effectiveTematikIds !== undefined) {
            await pool.query('DELETE FROM data_makro_tematik WHERE data_makro_id = ?', [req.params.id]);
            if (effectiveTematikIds.length > 0) {
                const values = effectiveTematikIds.map(tid => [req.params.id, tid]);
                await pool.query('INSERT INTO data_makro_tematik (data_makro_id, tematik_id) VALUES ?', [values]);
            }
        }

        if (effectiveParentIds !== undefined) {
            await pool.query('DELETE FROM data_makro_parents WHERE data_makro_id = ?', [req.params.id]);
            if (effectiveParentIds.length > 0) {
                const pValues = effectiveParentIds.map(pid => [req.params.id, pid]);
                await pool.query('INSERT IGNORE INTO data_makro_parents (data_makro_id, parent_id) VALUES ?', [pValues]);
            }
        }

        if (Array.isArray(sub_ids)) {
            const targetParentId = Number(req.params.id);
            const cleanSubIds = sub_ids.map(Number).filter(n => !Number.isNaN(n) && n !== targetParentId);
            await pool.query('DELETE FROM data_makro_parents WHERE parent_id = ?', [targetParentId]);
            if (cleanSubIds.length > 0) {
                const sValues = cleanSubIds.map(cid => [cid, targetParentId]);
                await pool.query('INSERT IGNORE INTO data_makro_parents (data_makro_id, parent_id) VALUES ?', [sValues]);
                // Clean up any reversed parent link if this parent previously pointed to one of its new children
                await pool.query('DELETE FROM data_makro_parents WHERE data_makro_id = ? AND parent_id IN (?)', [targetParentId, cleanSubIds]);
                await pool.query('UPDATE data_makro SET parent_id = NULL WHERE id = ? AND parent_id IN (?)', [targetParentId, cleanSubIds]);
            }
        }

        const actor = await resolveActor(req);
        await logMakroHistory({
            data_makro_id: Number(req.params.id),
            action_type: 'indikator',
            keterangan: `Memperbarui informasi indikator (${nama_data || '-'})`,
            updated_by: actor.profilId,
            updated_by_name: actor.actorName
        });

        res.json({ success: true, message: 'Data berhasil diperbarui' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 5. Delete indikator
const remove = async (req, res) => {
    try {
        await pool.query('DELETE FROM data_makro_tematik WHERE data_makro_id = ?', [req.params.id]);
        await pool.query('DELETE FROM data_makro_pegawai WHERE data_makro_id = ?', [req.params.id]);
        await pool.query('DELETE FROM data_makro_nilai WHERE data_makro_id = ?', [req.params.id]);
        try {
            await pool.query('DELETE FROM data_makro_parents WHERE data_makro_id = ? OR parent_id = ?', [req.params.id, req.params.id]);
        } catch (e) {}
        try {
            await pool.query('DELETE FROM data_makro_history WHERE data_makro_id = ?', [req.params.id]);
        } catch (e) {}
        const [result] = await pool.query('DELETE FROM data_makro WHERE id = ?', [req.params.id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Data tidak ditemukan' });
        }
        res.json({ success: true, message: 'Data berhasil dihapus' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 6. Upsert Nilai (Target/Realisasi)
const upsertNilai = async (req, res) => {
    try {
        const { data_makro_id, tahun, tipe, nilai } = req.body;
        if (!data_makro_id || !tahun || !tipe) {
            return res.status(400).json({ success: false, message: 'Data ID, tahun, dan tipe wajib diisi' });
        }

        const targetDataMakroId = parseInt(data_makro_id);
        const targetTahun = parseInt(tahun);
        const targetTipe = String(tipe).toLowerCase().trim();
        const targetNilai = (nilai !== undefined && nilai !== null) ? String(nilai).trim() : '';

        // Resolve user profil ID
        let userProfilId = req.user?.profil_pegawai_id || req.body.updated_by || null;
        if (!userProfilId && req.user?.id) {
            try {
                const [uRows] = await pool.query('SELECT profil_pegawai_id FROM users WHERE id = ?', [req.user.id]);
                if (uRows.length > 0 && uRows[0].profil_pegawai_id) {
                    userProfilId = uRows[0].profil_pegawai_id;
                }
            } catch (e) {}
        }

        // Check backend permission if user token is present
        if (req.user) {
            const userRoleId = Number(req.user.tipe_user_id || 0);
            const userRoleName = (req.user.tipe_user_nama || '').toLowerCase();
            const jabatanNama = (req.user.jabatan_nama || '').toLowerCase();
            const bidangNama = (req.user.bidang_nama || '').toLowerCase();
            const isBapperida = Number(req.user.instansi_id) === 2 || (req.user.instansi_nama || '').toLowerCase().includes('bapperida');

            const isAdminInstansi = [1, 2, 7, 8].includes(userRoleId) || userRoleName.includes('admin') || userRoleName.includes('administrator');
            const isKepalaBadan = userRoleId === 5 || userRoleName.includes('kepala badan') || jabatanNama.includes('kepala badan') || (jabatanNama === 'kepala' && isBapperida);
            const isSekretariatBadan = bidangNama.includes('sekretariat') || jabatanNama.includes('sekretaris');

            if (!isAdminInstansi && !isKepalaBadan && !isSekretariatBadan && !isBapperida) {
                let isAuthorized = false;

                // 1. Check assignment in data_makro_pegawai
                try {
                    const [pegRows] = await pool.query(
                        'SELECT id FROM data_makro_pegawai WHERE data_makro_id = ? AND profil_pegawai_id = ?',
                        [targetDataMakroId, userProfilId]
                    );
                    if (pegRows.length > 0) isAuthorized = true;
                } catch (e) {}

                // 2. Check general macro authority in data_makro_otoritas
                if (!isAuthorized && userProfilId) {
                    try {
                        const [otoRows] = await pool.query(
                            'SELECT id FROM data_makro_otoritas WHERE profil_pegawai_id = ?',
                            [userProfilId]
                        );
                        if (otoRows.length > 0) isAuthorized = true;
                    } catch (e) {}
                }

                if (!isAuthorized) {
                    return res.status(403).json({ success: false, message: 'Akses ditolak: Hanya pegawai yang ditugaskan, Admin Instansi, Sekretariat Badan, dan Kepala Badan yang dapat mengubah nilai data makro.' });
                }
            }
        }
        
        // Read previous value for change history
        let oldNilai = null;
        try {
            const [prevRows] = await pool.query(
                'SELECT nilai FROM data_makro_nilai WHERE data_makro_id = ? AND tahun = ? AND tipe = ? LIMIT 1',
                [targetDataMakroId, targetTahun, targetTipe]
            );
            if (prevRows.length > 0) {
                oldNilai = prevRows[0].nilai ?? '';
            }
        } catch (e) {}

        // Bulletproof upsert: Delete existing row first then insert to guarantee no constraint collision
        await pool.query(
            'DELETE FROM data_makro_nilai WHERE data_makro_id = ? AND tahun = ? AND tipe = ?',
            [targetDataMakroId, targetTahun, targetTipe]
        );

        // Attempt insert with self-healing for missing columns in production database
        try {
            await pool.query(`
                INSERT INTO data_makro_nilai (data_makro_id, tahun, tipe, nilai, updated_by, updated_at) 
                VALUES (?, ?, ?, ?, ?, NOW())
            `, [targetDataMakroId, targetTahun, targetTipe, targetNilai, userProfilId]);
        } catch (dbErr) {
            if (dbErr.message && dbErr.message.includes("Unknown column 'updated_by'")) {
                try {
                    await pool.query("ALTER TABLE data_makro_nilai ADD COLUMN updated_by INT NULL");
                    await pool.query(`
                        INSERT INTO data_makro_nilai (data_makro_id, tahun, tipe, nilai, updated_by, updated_at) 
                        VALUES (?, ?, ?, ?, ?, NOW())
                    `, [targetDataMakroId, targetTahun, targetTipe, targetNilai, userProfilId]);
                } catch (retryErr) {
                    await pool.query(`
                        INSERT INTO data_makro_nilai (data_makro_id, tahun, tipe, nilai) 
                        VALUES (?, ?, ?, ?)
                    `, [targetDataMakroId, targetTahun, targetTipe, targetNilai]);
                }
            } else if (dbErr.message && dbErr.message.includes("Unknown column 'updated_at'")) {
                try {
                    await pool.query("ALTER TABLE data_makro_nilai ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP");
                    await pool.query(`
                        INSERT INTO data_makro_nilai (data_makro_id, tahun, tipe, nilai, updated_by, updated_at) 
                        VALUES (?, ?, ?, ?, ?, NOW())
                    `, [targetDataMakroId, targetTahun, targetTipe, targetNilai, userProfilId]);
                } catch (retryErr) {
                    await pool.query(`
                        INSERT INTO data_makro_nilai (data_makro_id, tahun, tipe, nilai) 
                        VALUES (?, ?, ?, ?)
                    `, [targetDataMakroId, targetTahun, targetTipe, targetNilai]);
                }
            } else {
                throw dbErr;
            }
        }

        const prevNormalized = (oldNilai ?? '').toString().trim();
        if (prevNormalized !== targetNilai) {
            const actor = await resolveActor(req);
            await logMakroHistory({
                data_makro_id: targetDataMakroId,
                action_type: 'nilai',
                tahun: targetTahun,
                tipe: targetTipe,
                nilai_lama: prevNormalized || null,
                nilai_baru: targetNilai || null,
                keterangan: `Mengubah ${targetTipe === 'target' ? 'Target' : 'Realisasi'} tahun ${targetTahun}`,
                updated_by: actor.profilId || userProfilId,
                updated_by_name: actor.actorName
            });
        }

        res.json({ success: true, message: 'Nilai berhasil disimpan', data: { data_makro_id: targetDataMakroId, tahun: targetTahun, tipe: targetTipe, nilai: targetNilai } });
    } catch (err) {
        console.error('[upsertNilai] Error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

// 7. Get assigned pegawai
const getPegawai = async (req, res) => {
    try {
        let rows = [];
        try {
            const [pRows] = await pool.query(`
                SELECT dmp.*, COALESCE(pp.nama_lengkap, '') as nama_lengkap, COALESCE(pp.nip, '') as nip, COALESCE(j.jabatan, '') as jabatan_nama
                FROM data_makro_pegawai dmp
                LEFT JOIN profil_pegawai pp ON dmp.profil_pegawai_id = pp.id
                LEFT JOIN master_jabatan j ON pp.jabatan_id = j.id
                WHERE dmp.data_makro_id = ?
            `, [req.params.id]);
            rows = pRows;
        } catch (tableErr) {
            console.warn('[getPegawai] Note on table:', tableErr.message);
        }
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 8. Set assigned pegawai
const setPegawai = async (req, res) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const { profil_ids } = req.body;
        const data_makro_id = req.params.id;

        await connection.query('DELETE FROM data_makro_pegawai WHERE data_makro_id = ?', [data_makro_id]);

        if (profil_ids && profil_ids.length > 0) {
            const values = profil_ids.map(pid => [data_makro_id, pid]);
            await connection.query('INSERT INTO data_makro_pegawai (data_makro_id, profil_pegawai_id) VALUES ?', [values]);
        }

        await connection.commit();

        const actor = await resolveActor(req);
        let assignedNamesText = 'Tidak ada';
        if (profil_ids && profil_ids.length > 0) {
            try {
                const [pRows] = await pool.query('SELECT nama_lengkap FROM profil_pegawai WHERE id IN (?)', [profil_ids]);
                if (pRows.length > 0) {
                    assignedNamesText = pRows.map(r => r.nama_lengkap).join(', ');
                }
            } catch (e) {}
        }
        await logMakroHistory({
            data_makro_id: Number(data_makro_id),
            action_type: 'pegawai',
            nilai_baru: assignedNamesText,
            keterangan: 'Memperbarui penanggung jawab update data',
            updated_by: actor.profilId,
            updated_by_name: actor.actorName
        });

        res.json({ success: true, message: 'Pegawai berhasil ditugaskan' });
    } catch (err) {
        await connection.rollback();
        res.status(500).json({ success: false, message: err.message });
    } finally {
        connection.release();
    }
};

// 9. Get all authorized users for adding macro data
const getOtoritas = async (req, res) => {
    try {
        let rows = [];
        try {
            const [oRows] = await pool.query(`
                SELECT dmo.*, COALESCE(pp.nama_lengkap, '') as nama_lengkap, COALESCE(pp.nip, '') as nip, COALESCE(j.jabatan, '') as jabatan_nama
                FROM data_makro_otoritas dmo
                LEFT JOIN profil_pegawai pp ON dmo.profil_pegawai_id = pp.id
                LEFT JOIN master_jabatan j ON pp.jabatan_id = j.id
            `);
            rows = oRows;
        } catch (tableErr) {
            console.warn('[getOtoritas] Note on table:', tableErr.message);
        }
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 10. Set authorized users for adding macro data
const setOtoritas = async (req, res) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const { profil_ids } = req.body;

        await connection.query('DELETE FROM data_makro_otoritas');

        if (profil_ids && profil_ids.length > 0) {
            const values = profil_ids.map(pid => [pid]);
            await connection.query('INSERT INTO data_makro_otoritas (profil_pegawai_id) VALUES ?', [values]);
        }

        await connection.commit();
        res.json({ success: true, message: 'Otorisasi berhasil diperbarui' });
    } catch (err) {
        await connection.rollback();
        res.status(500).json({ success: false, message: err.message });
    } finally {
        connection.release();
    }
};

// 11. Get user chart selection
const getUserChartSelection = async (req, res) => {
    try {
        const currentUserId = req.user?.id || req.user?.userId || null;
        if (!currentUserId) {
            return res.json({ success: true, data: [] });
        }
        let rows = [];
        try {
            const [sRows] = await pool.query(
                "SELECT setting_value FROM user_dashboard_settings WHERE user_id = ? AND setting_key = 'data_makro_chart_selection'",
                [currentUserId]
            );
            rows = sRows;
        } catch (e) {
            console.warn('[getUserChartSelection] Note on table:', e.message);
        }

        let selectedIds = [];
        if (rows.length > 0 && rows[0].setting_value) {
            try {
                selectedIds = JSON.parse(rows[0].setting_value);
            } catch (e) {
                selectedIds = [];
            }
        }
        res.json({ success: true, data: selectedIds });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 12. Save user chart selection
const saveUserChartSelection = async (req, res) => {
    try {
        const currentUserId = req.user?.id || req.user?.userId || null;
        if (!currentUserId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }
        const { indicator_ids } = req.body;
        if (!Array.isArray(indicator_ids)) {
            return res.status(400).json({ success: false, message: 'indicator_ids harus berupa array' });
        }

        const jsonValue = JSON.stringify(indicator_ids);
        await pool.query(
            `INSERT INTO user_dashboard_settings (user_id, setting_key, setting_value)
             VALUES (?, 'data_makro_chart_selection', ?)
             ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
            [currentUserId, jsonValue]
        );

        res.json({ success: true, message: 'Pilihan grafik berhasil disimpan', data: indicator_ids });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 13. Get change history for an indicator
const getHistory = async (req, res) => {
    try {
        await ensureHistoryTable();
        const [rows] = await pool.query(
            `SELECT h.*, COALESCE(NULLIF(h.updated_by_name, ''), pp.nama_lengkap, 'Petugas') AS actor_name
             FROM data_makro_history h
             LEFT JOIN profil_pegawai pp ON h.updated_by = pp.id
             WHERE h.data_makro_id = ?
             ORDER BY h.created_at DESC, h.id DESC
             LIMIT 100`,
            [req.params.id]
        );
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 14. Get user collapsed parent indicator IDs (persisted in DB)
const getUserCollapsedIds = async (req, res) => {
    try {
        const currentUserId = req.user?.id || req.user?.userId || null;
        if (!currentUserId) {
            return res.json({ success: true, data: [] });
        }
        let rows = [];
        try {
            const [sRows] = await pool.query(
                "SELECT setting_value FROM user_dashboard_settings WHERE user_id = ? AND setting_key = 'data_makro_collapsed_ids'",
                [currentUserId]
            );
            rows = sRows;
        } catch (e) {
            console.warn('[getUserCollapsedIds] Note on table:', e.message);
        }

        let collapsedIds = [];
        if (rows.length > 0 && rows[0].setting_value) {
            try {
                const parsed = JSON.parse(rows[0].setting_value);
                if (Array.isArray(parsed)) {
                    collapsedIds = parsed.map(Number).filter(n => !Number.isNaN(n));
                }
            } catch (e) {
                collapsedIds = [];
            }
        }
        res.json({ success: true, data: collapsedIds });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 15. Save user collapsed parent indicator IDs (persisted in DB)
const saveUserCollapsedIds = async (req, res) => {
    try {
        const currentUserId = req.user?.id || req.user?.userId || null;
        if (!currentUserId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }
        const { collapsed_ids } = req.body;
        if (!Array.isArray(collapsed_ids)) {
            return res.status(400).json({ success: false, message: 'collapsed_ids harus berupa array' });
        }

        const cleanIds = Array.from(new Set(collapsed_ids.map(Number).filter(n => !Number.isNaN(n))));
        const jsonValue = JSON.stringify(cleanIds);
        await pool.query(
            `INSERT INTO user_dashboard_settings (user_id, setting_key, setting_value)
             VALUES (?, 'data_makro_collapsed_ids', ?)
             ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
            [currentUserId, jsonValue]
        );

        res.json({ success: true, message: 'Preferensi tampilan berhasil disimpan', data: cleanIds });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 16. Get user preferred textarea heights for Rumus & Definisi (persisted in DB)
const getUserFieldHeights = async (req, res) => {
    try {
        const currentUserId = req.user?.id || req.user?.userId || null;
        if (!currentUserId) {
            return res.json({ success: true, data: {} });
        }
        let rows = [];
        try {
            const [sRows] = await pool.query(
                "SELECT setting_value FROM user_dashboard_settings WHERE user_id = ? AND setting_key = 'data_makro_field_heights'",
                [currentUserId]
            );
            rows = sRows;
        } catch (e) {
            console.warn('[getUserFieldHeights] Note on table:', e.message);
        }

        let heights = {};
        if (rows.length > 0 && rows[0].setting_value) {
            try {
                const parsed = JSON.parse(rows[0].setting_value);
                if (parsed && typeof parsed === 'object') {
                    heights = parsed;
                }
            } catch (e) {}
        }
        res.json({ success: true, data: heights });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 17. Save user preferred textarea heights for Rumus & Definisi (persisted in DB)
const saveUserFieldHeights = async (req, res) => {
    try {
        const currentUserId = req.user?.id || req.user?.userId || null;
        if (!currentUserId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }
        const { rumus, definisi } = req.body || {};
        const clamp = (v) => {
            const n = Number(v);
            if (Number.isNaN(n) || n <= 0) return undefined;
            return Math.min(480, Math.max(60, Math.round(n)));
        };

        const payload = {};
        const rH = clamp(rumus);
        const dH = clamp(definisi);
        if (rH !== undefined) payload.rumus = rH;
        if (dH !== undefined) payload.definisi = dH;

        await pool.query(
            `INSERT INTO user_dashboard_settings (user_id, setting_key, setting_value)
             VALUES (?, 'data_makro_field_heights', ?)
             ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
            [currentUserId, JSON.stringify(payload)]
        );

        res.json({ success: true, data: payload });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

module.exports = { 
    getAll, 
    getWithNilai, 
    create, 
    update, 
    remove, 
    upsertNilai, 
    getPegawai, 
    setPegawai, 
    getHistory,
    getOtoritas, 
    setOtoritas,
    getUserChartSelection,
    saveUserChartSelection,
    getUserCollapsedIds,
    saveUserCollapsedIds,
    getUserFieldHeights,
    saveUserFieldHeights
};
