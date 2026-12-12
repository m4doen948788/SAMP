const pool = require('../../../src/config/db');

async function run() {
    try {
        console.log('--- STARTING RPJMD TAHAP 1 ENHANCEMENTS MIGRATION ---');

        // 1. Misi RPJMD <-> Misi RPJPD junction table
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

        // 2. Extend rpjmd_sasaran with rpjpd_indikator_id, data_makro_id, polaritas
        const sasaranCols = [
            { name: 'rpjpd_indikator_id', sql: 'ADD COLUMN rpjpd_indikator_id INT NULL AFTER rpjpd_sasaran_id' },
            { name: 'data_makro_id', sql: 'ADD COLUMN data_makro_id INT NULL AFTER rpjpd_indikator_id' },
            { name: 'polaritas', sql: "ADD COLUMN polaritas ENUM('Positif', 'Negatif') DEFAULT 'Positif' AFTER satuan" }
        ];
        for (const col of sasaranCols) {
            const [exists] = await pool.query('SHOW COLUMNS FROM rpjmd_sasaran LIKE ?', [col.name]);
            if (exists.length === 0) {
                await pool.query(`ALTER TABLE rpjmd_sasaran ${col.sql}`);
            }
        }

        // 3. rpjmd_strategi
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

        // 4. rpjmd_arah_kebijakan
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

        // 5. rpjmd_program (Program Pembangunan Daerah / Prioritas)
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

        console.log('✅ RPJMD Tahap 1 enhancements migration completed!');
        process.exit(0);
    } catch (err) {
        console.error('❌ Migration Error:', err);
        process.exit(1);
    }
}

run();
