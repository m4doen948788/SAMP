const pool = require('../../../src/config/db');

const DEFAULT_REFERENSI = [
    // Visi Nasional & Provinsi
    {
        tingkat: 'Nasional',
        jenis: 'Visi',
        periode: '2025-2029',
        kode: 'VN',
        judul: 'Bersama Indonesia Maju, Menuju Indonesia Emas 2045',
        keterangan: 'RPJPN / RPJMN 2025-2029'
    },
    {
        tingkat: 'Provinsi',
        jenis: 'Visi',
        periode: '2025-2029',
        kode: 'VP',
        judul: 'Jabar Istimewa, Lembur Diurus, Kota Ditata',
        keterangan: 'RPJMD Provinsi Jawa Barat 2025-2029'
    },
    // 8 Misi Nasional (Asta Cita)
    {
        tingkat: 'Nasional',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '1',
        judul: 'Memperkokoh ideologi Pancasila, demokrasi, dan hak asasi manusia (HAM)',
        keterangan: 'Asta Cita 1'
    },
    {
        tingkat: 'Nasional',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '2',
        judul: 'Memantapkan sistem pertahanan keamanan negara dan mendorong kemandirian bangsa melalui swasembada pangan, energi, air, ekonomi syariah, ekonomi digital, ekonomi hijau, dan ekonomi biru',
        keterangan: 'Asta Cita 2'
    },
    {
        tingkat: 'Nasional',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '3',
        judul: 'Melanjutkan pengembangan infrastruktur dan meningkatkan lapangan kerja yang berkualitas, mendorong kewirausahaan, mengembangkan industri kreatif serta mengembangkan agromaritim industri di sentra produksi melalui peran aktif koperasi',
        keterangan: 'Asta Cita 3'
    },
    {
        tingkat: 'Nasional',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '4',
        judul: 'Memperkuat pembangunan sumber daya manusia (SDM), sains, teknologi, pendidikan, kesehatan, prestasi olahraga, kesetaraan gender, serta penguatan peran perempuan, pemuda, dan penyandang disabilitas',
        keterangan: 'Asta Cita 4'
    },
    {
        tingkat: 'Nasional',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '5',
        judul: 'Melanjutkan hilirisasi dan mengembangkan industri berbasis sumber daya alam untuk meningkatkan nilai tambah di dalam negeri',
        keterangan: 'Asta Cita 5'
    },
    {
        tingkat: 'Nasional',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '6',
        judul: 'Membangun dari desa dan dari bawah untuk penumbuhan ekonomi, pemerataan ekonomi, dan pemberantasan kemiskinan',
        keterangan: 'Asta Cita 6'
    },
    {
        tingkat: 'Nasional',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '7',
        judul: 'Memperkuat reformasi politik, hukum dan birokrasi, serta memperkuat pencegahan dan pemberantasan korupsi, narkoba, judi, dan penyelundupan',
        keterangan: 'Asta Cita 7'
    },
    {
        tingkat: 'Nasional',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '8',
        judul: 'Memperkuat penyelarasan kehidupan yang harmonis dengan lingkungan, alam dan budaya, serta peningkatan toleransi antarumat beragama untuk mencapai masyarakat yang adil dan makmur',
        keterangan: 'Asta Cita 8'
    },
    // 4 Misi Provinsi Jawa Barat
    {
        tingkat: 'Provinsi',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '1',
        judul: 'Mewujudkan sumber daya manusia berkarakter unggul',
        keterangan: 'Misi 1 Jabar'
    },
    {
        tingkat: 'Provinsi',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '2',
        judul: 'Mengembangkan ekonomi kerakyatan dan investasi berbasis kearifan lingkungan yang tidak eksploitatif',
        keterangan: 'Misi 2 Jabar'
    },
    {
        tingkat: 'Provinsi',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '3',
        judul: 'Mengurangi disparitas pembangunan daerah perkotaan pedesaan, serta miskin dan kaya',
        keterangan: 'Misi 3 Jabar'
    },
    {
        tingkat: 'Provinsi',
        jenis: 'Misi',
        periode: '2025-2029',
        kode: '4',
        judul: 'Mewujudkan masyarakat dan birokrasi yang adaptif, berorientasi pelayanan sesuai dengan prinsip good and clean governance',
        keterangan: 'Misi 4 Jabar'
    }
];

async function run() {
    try {
        console.log('--- STARTING RPJMD REFERENSI EKSTERNAL MIGRATION ---');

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

        const [cnt] = await pool.query('SELECT COUNT(*) as c FROM rpjmd_referensi_eksternal');
        if (cnt[0].c === 0) {
            for (const item of DEFAULT_REFERENSI) {
                await pool.query(
                    'INSERT INTO rpjmd_referensi_eksternal (tingkat, jenis, periode, kode, judul, keterangan) VALUES (?, ?, ?, ?, ?, ?)',
                    [item.tingkat, item.jenis, item.periode, item.kode, item.judul, item.keterangan]
                );
            }
            console.log(`✅ Seeded ${DEFAULT_REFERENSI.length} Nasional & Provinsi reference items.`);
        }

        console.log('✅ RPJMD Referensi Eksternal migration completed!');
        process.exit(0);
    } catch (err) {
        console.error('❌ Migration Error:', err);
        process.exit(1);
    }
}

run();
