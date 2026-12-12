const pool = require('../../../config/db');

let ensured = false;
let ensuringPromise = null;

/**
 * Ensure all RPJMD & Renstra tables (and rpjpd_sasaran_id link) exist.
 * Cached after first successful run.
 */
async function ensureRpjmdRenstraTables() {
    if (ensured) return;
    if (ensuringPromise) return ensuringPromise;

    ensuringPromise = (async () => {
        try {
            // Fast path: 1 query to check if core + latest tables already exist
            const [tblRows] = await pool.query(`
                SELECT TABLE_NAME FROM information_schema.TABLES
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME IN ('rpjmd_periode', 'rpjmd_visi', 'rpjmd_misi', 'rpjmd_tujuan', 'rpjmd_sasaran', 'rpjmd_strategi', 'rpjmd_arah_kebijakan', 'rpjmd_program', 'rpjmd_misi_rpjpd', 'rpjmd_referensi_eksternal', 'rpjmd_misi_eksternal_link', 'rpjmd_otoritas', 'rpjmd_dokumen', 'rpjmd_dokumen_history', 'renstra_tujuan', 'renstra_sasaran', 'renstra_sub_kegiatan', 'renstra_verifikasi')
            `);
            if (tblRows.length >= 18) {
                const [colRows] = await pool.query(`
                    SELECT COLUMN_NAME FROM information_schema.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rpjmd_sasaran'
                      AND COLUMN_NAME IN ('rpjpd_sasaran_id', 'rpjpd_indikator_id', 'data_makro_id', 'polaritas')
                `);
                const [otoColRows] = await pool.query(`
                    SELECT COLUMN_NAME FROM information_schema.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rpjmd_otoritas'
                      AND COLUMN_NAME IN ('can_edit_konten', 'can_upload_dokumen')
                `);
                if (colRows.length >= 4 && otoColRows.length >= 2) {
                    ensured = true;
                    return;
                }
            }

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_periode (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    nama_periode VARCHAR(100) NOT NULL,
                    tahun_awal INT NOT NULL,
                    tahun_akhir INT NOT NULL,
                    status_dokumen ENUM('Draft', 'Rancangan Awal', 'Rancangan Akhir', 'Ditetapkan') DEFAULT 'Draft',
                    is_active BOOLEAN DEFAULT TRUE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            const [periods] = await pool.query('SELECT COUNT(*) as count FROM rpjmd_periode');
            if (periods[0].count === 0) {
                await pool.query(`
                    INSERT INTO rpjmd_periode (nama_periode, tahun_awal, tahun_akhir, status_dokumen, is_active)
                    VALUES ('RPJMD 2025-2029', 2025, 2029, 'Draft', TRUE)
                `);
            }

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_visi (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    periode_id INT NOT NULL,
                    visi TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (periode_id) REFERENCES rpjmd_periode(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_misi (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    visi_id INT NOT NULL,
                    kode_misi VARCHAR(20) NOT NULL,
                    misi TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (visi_id) REFERENCES rpjmd_visi(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_tujuan (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    misi_id INT NOT NULL,
                    kode_tujuan VARCHAR(20) NOT NULL,
                    tujuan TEXT NOT NULL,
                    indikator TEXT,
                    satuan VARCHAR(50),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (misi_id) REFERENCES rpjmd_misi(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_sasaran (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    tujuan_id INT NOT NULL,
                    rpjpd_sasaran_id INT NULL,
                    kode_sasaran VARCHAR(20) NOT NULL,
                    sasaran TEXT NOT NULL,
                    indikator TEXT,
                    satuan VARCHAR(50),
                    baseline_t0 VARCHAR(100),
                    target_t1 VARCHAR(100),
                    target_t2 VARCHAR(100),
                    target_t3 VARCHAR(100),
                    target_t4 VARCHAR(100),
                    target_t5 VARCHAR(100),
                    target_akhir VARCHAR(100),
                    pagu_t1 DECIMAL(15,2) DEFAULT 0,
                    pagu_t2 DECIMAL(15,2) DEFAULT 0,
                    pagu_t3 DECIMAL(15,2) DEFAULT 0,
                    pagu_t4 DECIMAL(15,2) DEFAULT 0,
                    pagu_t5 DECIMAL(15,2) DEFAULT 0,
                    pagu_total DECIMAL(17,2) DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (tujuan_id) REFERENCES rpjmd_tujuan(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            const [cols] = await pool.query("SHOW COLUMNS FROM rpjmd_sasaran LIKE 'rpjpd_sasaran_id'");
            if (cols.length === 0) {
                await pool.query('ALTER TABLE rpjmd_sasaran ADD COLUMN rpjpd_sasaran_id INT NULL AFTER tujuan_id');
            }

            const extraCols = [
                { name: 'rpjpd_indikator_id', sql: 'ADD COLUMN rpjpd_indikator_id INT NULL AFTER rpjpd_sasaran_id' },
                { name: 'data_makro_id', sql: 'ADD COLUMN data_makro_id INT NULL AFTER rpjpd_indikator_id' },
                { name: 'polaritas', sql: "ADD COLUMN polaritas ENUM('Positif', 'Negatif') DEFAULT 'Positif' AFTER satuan" }
            ];
            for (const col of extraCols) {
                const [exists] = await pool.query('SHOW COLUMNS FROM rpjmd_sasaran LIKE ?', [col.name]);
                if (exists.length === 0) {
                    await pool.query(`ALTER TABLE rpjmd_sasaran ${col.sql}`);
                }
            }

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_misi_rpjpd (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    rpjmd_misi_id INT NOT NULL,
                    rpjpd_misi_id INT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE KEY uniq_misi_link (rpjmd_misi_id, rpjpd_misi_id),
                    FOREIGN KEY (rpjmd_misi_id) REFERENCES rpjmd_misi(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_strategi (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    sasaran_id INT NOT NULL,
                    kode_strategi VARCHAR(20) NOT NULL,
                    strategi TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (sasaran_id) REFERENCES rpjmd_sasaran(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_arah_kebijakan (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    strategi_id INT NOT NULL,
                    kode_arah_kebijakan VARCHAR(20) NOT NULL,
                    arah_kebijakan TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (strategi_id) REFERENCES rpjmd_strategi(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_program (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    sasaran_id INT NOT NULL,
                    arah_kebijakan_id INT NULL,
                    instansi_id INT NULL,
                    kode_program VARCHAR(50) NOT NULL,
                    nama_program VARCHAR(255) NOT NULL,
                    indikator TEXT NULL,
                    satuan VARCHAR(50) NULL,
                    pagu_t1 DECIMAL(15,2) DEFAULT 0,
                    pagu_t2 DECIMAL(15,2) DEFAULT 0,
                    pagu_t3 DECIMAL(15,2) DEFAULT 0,
                    pagu_t4 DECIMAL(15,2) DEFAULT 0,
                    pagu_t5 DECIMAL(15,2) DEFAULT 0,
                    pagu_total DECIMAL(17,2) DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (sasaran_id) REFERENCES rpjmd_sasaran(id) ON DELETE CASCADE,
                    FOREIGN KEY (arah_kebijakan_id) REFERENCES rpjmd_arah_kebijakan(id) ON DELETE SET NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_referensi_eksternal (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    tingkat ENUM('Nasional', 'Provinsi') NOT NULL,
                    jenis ENUM('Visi', 'Misi') NOT NULL,
                    periode VARCHAR(50) NULL,
                    kode VARCHAR(20) NULL,
                    judul TEXT NOT NULL,
                    keterangan TEXT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_misi_eksternal_link (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    rpjmd_misi_id INT NOT NULL,
                    referensi_id INT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE KEY uniq_misi_ext (rpjmd_misi_id, referensi_id),
                    FOREIGN KEY (rpjmd_misi_id) REFERENCES rpjmd_misi(id) ON DELETE CASCADE,
                    FOREIGN KEY (referensi_id) REFERENCES rpjmd_referensi_eksternal(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_otoritas (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    profil_pegawai_id INT NOT NULL,
                    can_edit_konten TINYINT(1) DEFAULT 1,
                    can_upload_dokumen TINYINT(1) DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE KEY uniq_rpjmd_otoritas (profil_pegawai_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            const otoExtraCols = [
                { name: 'can_edit_konten', sql: 'ADD COLUMN can_edit_konten TINYINT(1) DEFAULT 1 AFTER profil_pegawai_id' },
                { name: 'can_upload_dokumen', sql: 'ADD COLUMN can_upload_dokumen TINYINT(1) DEFAULT 0 AFTER can_edit_konten' }
            ];
            for (const col of otoExtraCols) {
                const [exists] = await pool.query('SHOW COLUMNS FROM rpjmd_otoritas LIKE ?', [col.name]);
                if (exists.length === 0) {
                    await pool.query(`ALTER TABLE rpjmd_otoritas ${col.sql}`);
                }
            }

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_dokumen (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    periode_id INT NOT NULL,
                    jenis_dokumen ENUM('reguler', 'perubahan') NOT NULL,
                    file_path VARCHAR(255) NULL,
                    file_name VARCHAR(255) NULL,
                    dokumen_id INT NULL,
                    updated_by INT NULL,
                    updated_by_name VARCHAR(255) NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY uniq_periode_jenis (periode_id, jenis_dokumen),
                    FOREIGN KEY (periode_id) REFERENCES rpjmd_periode(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS rpjmd_dokumen_history (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    periode_id INT NOT NULL,
                    jenis_dokumen ENUM('reguler', 'perubahan') NOT NULL,
                    aksi ENUM('upload', 'link', 'unlink') NOT NULL,
                    file_path VARCHAR(255) NULL,
                    file_name VARCHAR(255) NULL,
                    catatan TEXT NULL,
                    updated_by INT NULL,
                    updated_by_name VARCHAR(255) NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (periode_id) REFERENCES rpjmd_periode(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            const [refCount] = await pool.query('SELECT COUNT(*) as c FROM rpjmd_referensi_eksternal');
            if (refCount[0].c === 0) {
                const defaultRefs = [
                    ['Nasional', 'Visi', '2025-2029', 'VN', 'Bersama Indonesia Maju, Menuju Indonesia Emas 2045', 'RPJPN / RPJMN 2025-2029'],
                    ['Provinsi', 'Visi', '2025-2029', 'VP', 'Jabar Istimewa, Lembur Diurus, Kota Ditata', 'RPJMD Provinsi Jawa Barat 2025-2029'],
                    ['Nasional', 'Misi', '2025-2029', '1', 'Memperkokoh ideologi Pancasila, demokrasi, dan hak asasi manusia (HAM)', 'Asta Cita 1'],
                    ['Nasional', 'Misi', '2025-2029', '2', 'Memantapkan sistem pertahanan keamanan negara dan mendorong kemandirian bangsa melalui swasembada pangan, energi, air, ekonomi syariah, ekonomi digital, ekonomi hijau, dan ekonomi biru', 'Asta Cita 2'],
                    ['Nasional', 'Misi', '2025-2029', '3', 'Melanjutkan pengembangan infrastruktur dan meningkatkan lapangan kerja yang berkualitas, mendorong kewirausahaan, mengembangkan industri kreatif serta mengembangkan agromaritim industri di sentra produksi melalui peran aktif koperasi', 'Asta Cita 3'],
                    ['Nasional', 'Misi', '2025-2029', '4', 'Memperkuat pembangunan sumber daya manusia (SDM), sains, teknologi, pendidikan, kesehatan, prestasi olahraga, kesetaraan gender, serta penguatan peran perempuan, pemuda, dan penyandang disabilitas', 'Asta Cita 4'],
                    ['Nasional', 'Misi', '2025-2029', '5', 'Melanjutkan hilirisasi dan mengembangkan industri berbasis sumber daya alam untuk meningkatkan nilai tambah di dalam negeri', 'Asta Cita 5'],
                    ['Nasional', 'Misi', '2025-2029', '6', 'Membangun dari desa dan dari bawah untuk penumbuhan ekonomi, pemerataan ekonomi, dan pemberantasan kemiskinan', 'Asta Cita 6'],
                    ['Nasional', 'Misi', '2025-2029', '7', 'Memperkuat reformasi politik, hukum dan birokrasi, serta memperkuat pencegahan dan pemberantasan korupsi, narkoba, judi, dan penyelundupan', 'Asta Cita 7'],
                    ['Nasional', 'Misi', '2025-2029', '8', 'Memperkuat penyelarasan kehidupan yang harmonis dengan lingkungan, alam dan budaya, serta peningkatan toleransi antarumat beragama untuk mencapai masyarakat yang adil dan makmur', 'Asta Cita 8'],
                    ['Provinsi', 'Misi', '2025-2029', '1', 'Mewujudkan sumber daya manusia berkarakter unggul', 'Misi 1 Jabar'],
                    ['Provinsi', 'Misi', '2025-2029', '2', 'Mengembangkan ekonomi kerakyatan dan investasi berbasis kearifan lingkungan yang tidak eksploitatif', 'Misi 2 Jabar'],
                    ['Provinsi', 'Misi', '2025-2029', '3', 'Mengurangi disparitas pembangunan daerah perkotaan pedesaan, serta miskin dan kaya', 'Misi 3 Jabar'],
                    ['Provinsi', 'Misi', '2025-2029', '4', 'Mewujudkan masyarakat dan birokrasi yang adaptif, berorientasi pelayanan sesuai dengan prinsip good and clean governance', 'Misi 4 Jabar']
                ];
                for (const row of defaultRefs) {
                    await pool.query(
                        'INSERT INTO rpjmd_referensi_eksternal (tingkat, jenis, periode, kode, judul, keterangan) VALUES (?, ?, ?, ?, ?, ?)',
                        row
                    );
                }
            }

            await pool.query(`
                CREATE TABLE IF NOT EXISTS renstra_tujuan (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    instansi_id INT NOT NULL,
                    rpjmd_sasaran_id INT NULL,
                    kode_tujuan VARCHAR(20) NOT NULL,
                    tujuan TEXT NOT NULL,
                    indikator TEXT,
                    satuan VARCHAR(50),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (rpjmd_sasaran_id) REFERENCES rpjmd_sasaran(id) ON DELETE SET NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS renstra_sasaran (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    renstra_tujuan_id INT NOT NULL,
                    kode_sasaran VARCHAR(20) NOT NULL,
                    sasaran TEXT NOT NULL,
                    indikator TEXT,
                    satuan VARCHAR(50),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (renstra_tujuan_id) REFERENCES renstra_tujuan(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS renstra_sub_kegiatan (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    periode_id INT NOT NULL,
                    instansi_id INT NOT NULL,
                    renstra_sasaran_id INT NULL,
                    kode_program VARCHAR(50) NOT NULL,
                    nama_program VARCHAR(255) NOT NULL,
                    kode_kegiatan VARCHAR(50) NOT NULL,
                    nama_kegiatan VARCHAR(255) NOT NULL,
                    kode_sub_kegiatan VARCHAR(50) NOT NULL,
                    nama_sub_kegiatan VARCHAR(255) NOT NULL,
                    indikator TEXT,
                    satuan VARCHAR(50),
                    baseline_t0 VARCHAR(100),
                    target_t1 VARCHAR(100),
                    target_t2 VARCHAR(100),
                    target_t3 VARCHAR(100),
                    target_t4 VARCHAR(100),
                    target_t5 VARCHAR(100),
                    target_akhir VARCHAR(100),
                    pagu_t1 DECIMAL(15,2) DEFAULT 0,
                    pagu_t2 DECIMAL(15,2) DEFAULT 0,
                    pagu_t3 DECIMAL(15,2) DEFAULT 0,
                    pagu_t4 DECIMAL(15,2) DEFAULT 0,
                    pagu_t5 DECIMAL(15,2) DEFAULT 0,
                    pagu_total DECIMAL(17,2) DEFAULT 0,
                    is_quick_access BOOLEAN DEFAULT FALSE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    FOREIGN KEY (periode_id) REFERENCES rpjmd_periode(id) ON DELETE CASCADE,
                    FOREIGN KEY (renstra_sasaran_id) REFERENCES renstra_sasaran(id) ON DELETE SET NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS renstra_verifikasi (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    periode_id INT NOT NULL,
                    instansi_id INT NOT NULL,
                    status ENUM('draft', 'submitted', 'revisi', 'approved') DEFAULT 'draft',
                    is_locked BOOLEAN DEFAULT FALSE,
                    catatan_bapperida TEXT,
                    submitted_at DATETIME,
                    verified_by INT,
                    verified_at DATETIME,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY unique_periode_instansi (periode_id, instansi_id),
                    FOREIGN KEY (periode_id) REFERENCES rpjmd_periode(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            `);

            ensured = true;
        } finally {
            ensuringPromise = null;
        }
    })();

    return ensuringPromise;
}

module.exports = ensureRpjmdRenstraTables;
