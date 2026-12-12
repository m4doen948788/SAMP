const pool = require('../../../src/config/db');

async function run() {
    try {
        console.log('--- STARTING RPJMD DOKUMEN & HISTORY MIGRATION ---');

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

        const otoritasCols = [
            { name: 'can_edit_konten', sql: 'ADD COLUMN can_edit_konten TINYINT(1) DEFAULT 1 AFTER profil_pegawai_id' },
            { name: 'can_upload_dokumen', sql: 'ADD COLUMN can_upload_dokumen TINYINT(1) DEFAULT 0 AFTER can_edit_konten' }
        ];
        for (const col of otoritasCols) {
            const [exists] = await pool.query('SHOW COLUMNS FROM rpjmd_otoritas LIKE ?', [col.name]);
            if (exists.length === 0) {
                await pool.query(`ALTER TABLE rpjmd_otoritas ${col.sql}`);
            }
        }

        console.log('✅ RPJMD Dokumen & History migration completed!');
        process.exit(0);
    } catch (err) {
        console.error('❌ Migration Error:', err);
        process.exit(1);
    }
}

run();
