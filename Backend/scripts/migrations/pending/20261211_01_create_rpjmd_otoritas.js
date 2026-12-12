const pool = require('../../../src/config/db');

async function run() {
    try {
        console.log('--- STARTING RPJMD OTORITAS MIGRATION ---');

        await pool.query(`
            CREATE TABLE IF NOT EXISTS rpjmd_otoritas (
                id INT AUTO_INCREMENT PRIMARY KEY,
                profil_pegawai_id INT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uniq_rpjmd_otoritas (profil_pegawai_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        console.log('✅ Table rpjmd_otoritas verified/created.');
        process.exit(0);
    } catch (err) {
        console.error('❌ Migration Error:', err);
        process.exit(1);
    }
}

run();
