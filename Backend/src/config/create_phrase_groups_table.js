const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const INITIAL_PHRASE_GROUPS = [
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Rehabilitasi Ruang Kelas',
    phrases: [
      'Rehabilitasi Ruang Kelas',
      'Rehabilitasi Ruang Kelas SD',
      'Rehabilitasi Ruang Kelas SD Negeri',
      'Rehabilitasi Ruang Kelas SMP',
      'Rehabilitasi Ruang Kelas SMP Negeri',
      'Rehabilitasi bertingkat Ruang Kelas SDN',
      'Rehab Ruang Kelas',
      'Rehab Bertingkat',
      'Rehabilitasi Bertingkat',
      'Revitalisasi Ruang Kelas',
      'Revitalisasi Ruang Kelas (Tidak Bertingkat)',
      'Revitalisasi',
      'Revitalisasi/Rehabilitasi',
      'Rehabilitasi',
      'Rehabiliitasi Ruang Kelas'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Pembangunan Ruang Kelas Baru (RKB)',
    phrases: [
      'Pembangunan Ruang Kelas Baru',
      'Pembangunan Ruang Kelas Baru (RKB)',
      'Pembangunan Ruang Kelas Baru SD',
      'Pembangunan Ruang Kelas Baru SD Negeri',
      'Pembangunan Ruang Kelas Baru SMP',
      'Pembangunan Ruang Kelas Baru SMP Negeri',
      'Pembangunan Ruang Kelas Baru SMP Negeri (RKB LANJUTAN LANTAI 2)',
      'Ruang Kelas Baru',
      'Ruang Kelas Baru (RKB)',
      'RKB'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Pembangunan Kamar Mandi / WC / Toilet',
    phrases: [
      'Pembangunan Kamar Mandi',
      'Pembangunan Kamar Mandi SD',
      'Pembangunan Kamar Mandi SD Negeri',
      'Pembangunan Kamar Mandi SMP',
      'Pembangunan Kamar Mandi SMP Negeri',
      'Pembangunan Toilet',
      'Pembangunan Toilet SD Negeri',
      'Pembangunan Toilet SMP Negeri',
      'Pembangunan KM / WC',
      'Pembangunan KM/WC'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Rehabilitasi Kamar Mandi / WC / Toilet',
    phrases: [
      'Rehabilitasi Kamar Mandi',
      'Rehabilitasi Kamar Mandi SD',
      'Rehabilitasi Kamar Mandi SD Negeri',
      'Rehabilitasi Kamar Mandi SMP',
      'Rehabilitasi Toilet',
      'Rehabilitasi KM / WC',
      'Rehabilitasi KM/WC'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Pembangunan Pagar Sekolah',
    phrases: [
      'Pembangunan Pagar',
      'Pembangunan Pagar SD',
      'Pembangunan Pagar SD Negeri',
      'Pembangunan Pagar SMP',
      'Pembangunan Pagar SMP Negeri',
      'Pembangun Pagar SD Negeri',
      'Pembangunan Pemagaran',
      'Pemagaran'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Pembangunan Turap / TPT Sekolah',
    phrases: [
      'Pembangunan TPT',
      'Pembangunan TPT SD',
      'Pembangunan TPT SD Negeri',
      'Pembangunan TPT SMP',
      'Pembangunan Turap (TPT) SD Negeri'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Pembangunan Perpustakaan',
    phrases: [
      'Pembangunan Perpustakaan',
      'Pembangunan Perpustakaan Sekolah SD Negeri',
      'Pembangunan Ruang Perpus',
      'Pembangunan Ruang Perpustakaan'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Rehabilitasi Perpustakaan',
    phrases: [
      'Rehabilitasi Perpustakaan',
      'Rehabilitasi Ruang Perpustakaan',
      'Rehabilitasi Ruang Perpustakaan SD Negeri',
      'Rehab Perpustakaan',
      'Rehab Ruang Perpustakaan',
      'Rehabiilitasi Perpustakaan'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Rehabilitasi Ruang Guru / Kepsek / TU',
    phrases: [
      'Rehabilitasi Ruang Guru',
      'Rehabilitasi Ruang Kepsek',
      'Rehabilitasi Ruang Guru/Kepala Sekolah/TU SD Negeri',
      'Rehabilitasi Ruang Guru / Kepala Sekolah SD'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Pembangunan Lapangan Sekolah',
    phrases: [
      'Pembangunan Lapangan',
      'Pembangunan Lapangan SD Negeri',
      'Pembangunan Lapangan SMP Negeri'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Pembangunan Laboratorium',
    phrases: [
      'Pembangunan Lab',
      'Pembangunan Ruang Lab',
      'Pembangunan Ruang Lab. IPA',
      'Pembangunan Ruang Lab. KOMPUTER',
      'Pembangunan Ruang Laboratoriun',
      'Pembangunan Laboratorium SMP Negeri'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Pembangunan USB / UGB',
    phrases: [
      'Pembangunan UGB / USB',
      'Pembangunan Unit Gedung Baru (UGB)',
      'Pembangunan Unit Sekolah Baru (USB) SD Negeri',
      'Pembangunan Unit Sekolah Baru (USB) SMP Negeri'
    ]
  },
  {
    urusan: 'Pendidikan',
    instansi: 'Dinas Pendidikan',
    label: 'Pengadaan Mebel / Meubelair',
    phrases: [
      'Pengadaan Mebel Ruang Kelas SD Negeri',
      'Pengadaan Mebel Ruang Kelas SD',
      'Pengadaan Mebel Ruang Kelas SMP',
      'Pengadaan Meubelair Ruang Kelas SD Negeri',
      'Pengadaan Meubelair Ruang Kelas SMP Negeri'
    ]
  }
];

async function run() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  try {
    console.log('Creating table olah_data_phrase_groups if not exists...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS olah_data_phrase_groups (
        id INT AUTO_INCREMENT PRIMARY KEY,
        urusan VARCHAR(150) NOT NULL,
        instansi VARCHAR(150) NOT NULL DEFAULT '',
        label VARCHAR(255) NOT NULL,
        phrases JSON NOT NULL,
        created_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [rows] = await connection.query('SELECT COUNT(*) AS cnt FROM olah_data_phrase_groups');
    if (rows[0].cnt === 0) {
      for (const item of INITIAL_PHRASE_GROUPS) {
        await connection.query(
          'INSERT INTO olah_data_phrase_groups (urusan, instansi, label, phrases) VALUES (?, ?, ?, ?)',
          [item.urusan, item.instansi, item.label, JSON.stringify(item.phrases)]
        );
      }
      console.log(`✅ Seeded ${INITIAL_PHRASE_GROUPS.length} initial phrase groups for Pendidikan / Disdik.`);
    } else {
      console.log(`ℹ️ Table already has ${rows[0].cnt} phrase groups, skipping seed.`);
    }
  } catch (err) {
    console.error('❌ Error creating olah_data_phrase_groups:', err);
  } finally {
    await connection.end();
  }
}

run();
