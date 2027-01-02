const pool = require('../../../config/db');
const path = require('path');
const fs = require('fs');

let isInitialized = false;

async function ensureKksTables() {
  if (isInitialized) return true;

  try {
    // 1. Cek apakah tabel kks_periode sudah ada
    const [tables] = await pool.query("SHOW TABLES LIKE 'kks_periode'");
    const tablesExist = tables && tables.length > 0;

    if (!tablesExist) {
      console.log('🔄 [KKS Auto-Migration] Membuat tabel-tabel KKS di database...');

      await pool.query(`
        CREATE TABLE IF NOT EXISTS kks_periode (
          id INT AUTO_INCREMENT PRIMARY KEY,
          tahun INT NOT NULL UNIQUE,
          nama_periode VARCHAR(150) NOT NULL,
          status ENUM('draft', 'buka_pengisian', 'masa_verifikasi', 'selesai', 'arsip') DEFAULT 'buka_pengisian',
          tanggal_mulai_pengisian DATE NULL,
          tanggal_selesai_pengisian DATE NULL,
          target_predikat VARCHAR(50) DEFAULT 'Swasti Saba Wistara',
          keterangan TEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS kks_tatanan (
          id INT AUTO_INCREMENT PRIMARY KEY,
          tahun INT NOT NULL,
          nomor_tatanan INT NOT NULL,
          kode_tatanan VARCHAR(50) NOT NULL,
          nama_tatanan VARCHAR(255) NOT NULL,
          deskripsi TEXT NULL,
          bobot DECIMAL(5,2) DEFAULT 0.00,
          icon VARCHAR(50) DEFAULT 'Layers',
          warna_tema VARCHAR(30) DEFAULT 'emerald',
          urutan INT DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_tatanan_tahun (tahun),
          INDEX idx_tatanan_nomor (nomor_tatanan)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS kks_indikator (
          id INT AUTO_INCREMENT PRIMARY KEY,
          tahun INT NOT NULL,
          tatanan_id INT NOT NULL,
          nomor_indikator VARCHAR(50) NOT NULL,
          nama_indikator VARCHAR(500) NOT NULL,
          definisi_operasional TEXT NULL,
          sumber_data TEXT NULL,
          bukti_dukung_dibutuhkan TEXT NULL,
          instansi_pengampu_id INT NULL,
          instansi_pengampu_nama VARCHAR(150) NULL,
          crosscutting_instansi_ids VARCHAR(255) NULL,
          catatan_khusus TEXT NULL,
          urutan INT DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_indikator_tahun (tahun),
          INDEX idx_indikator_tatanan (tatanan_id),
          INDEX idx_indikator_instansi (instansi_pengampu_id),
          CONSTRAINT fk_kks_ind_tatanan FOREIGN KEY (tatanan_id) REFERENCES kks_tatanan (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS kks_kriteria_skala (
          id INT AUTO_INCREMENT PRIMARY KEY,
          indikator_id INT NOT NULL,
          skor INT NOT NULL,
          kriteria TEXT NOT NULL,
          urutan INT DEFAULT 1,
          INDEX idx_kriteria_indikator (indikator_id),
          CONSTRAINT fk_kks_kriteria_ind FOREIGN KEY (indikator_id) REFERENCES kks_indikator (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS kks_penilaian_mandiri (
          id INT AUTO_INCREMENT PRIMARY KEY,
          tahun INT NOT NULL,
          indikator_id INT NOT NULL,
          instansi_id INT NOT NULL,
          skor_mandiri INT NULL,
          skor_provinsi INT NULL,
          skor_nasional INT NULL,
          catatan_opd TEXT NULL,
          catatan TEXT NULL,
          status_pengisian ENUM('belum_diisi', 'draft', 'siap_verifikasi') DEFAULT 'belum_diisi',
          submitted_at DATETIME NULL,
          user_id_pengisi INT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uk_kks_penilaian (tahun, indikator_id, instansi_id),
          INDEX idx_penilaian_tahun_opd (tahun, instansi_id),
          CONSTRAINT fk_kks_pen_ind FOREIGN KEY (indikator_id) REFERENCES kks_indikator (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS kks_bukti_dukung (
          id INT AUTO_INCREMENT PRIMARY KEY,
          penilaian_id INT NOT NULL,
          tipe_sumber ENUM('file_upload', 'link_url') DEFAULT 'file_upload',
          tahun_dokumen INT NULL DEFAULT 2025,
          nama_berkas VARCHAR(255) NOT NULL,
          file_path VARCHAR(500) NULL,
          url_external TEXT NULL,
          ukuran_file INT NULL,
          ekstensi VARCHAR(20) NULL,
          hash VARCHAR(64) NULL,
          dokumen_id INT NULL,
          keterangan TEXT NULL,
          uploaded_by INT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_bukti_penilaian (penilaian_id),
          INDEX idx_bukti_hash (hash),
          INDEX idx_bukti_tahun_dok (tahun_dokumen),
          INDEX idx_kks_bukti_dokumen_id (dokumen_id),
          CONSTRAINT fk_kks_bukti_pen FOREIGN KEY (penilaian_id) REFERENCES kks_penilaian_mandiri (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS kks_verifikasi (
          id INT AUTO_INCREMENT PRIMARY KEY,
          penilaian_id INT NOT NULL UNIQUE,
          skor_verifikasi INT NULL,
          status_verifikasi ENUM('menunggu', 'disetujui', 'perlu_perbaikan', 'ditolak') DEFAULT 'menunggu',
          catatan_rekomendasi TEXT NULL,
          verifikator_id INT NULL,
          verified_at DATETIME NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_verifikasi_status (status_verifikasi),
          CONSTRAINT fk_kks_ver_pen FOREIGN KEY (penilaian_id) REFERENCES kks_penilaian_mandiri (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      console.log('✅ [KKS Auto-Migration] Seluruh tabel KKS berhasil dibuat.');
    }

    // Pastikan kolom-kolom tambahan ada di kks_penilaian_mandiri & kks_bukti_dukung (kompatibel MySQL 5.7/8.0 & MariaDB)
    const ensureTableColumns = async (tableName, columns) => {
      try {
        const [existingCols] = await pool.query(`SHOW COLUMNS FROM ${tableName}`);
        const existingSet = new Set(existingCols.map(c => c.Field));
        for (const col of columns) {
          if (!existingSet.has(col.name)) {
            await pool.query(`ALTER TABLE ${tableName} ADD COLUMN ${col.def}`);
          }
        }
      } catch (colErr) {
        console.warn(`⚠️ [KKS Auto-Migration] Info kolom ${tableName}:`, colErr.message);
      }
    };

    await ensureTableColumns('kks_penilaian_mandiri', [
      { name: 'skor_provinsi', def: 'skor_provinsi INT NULL AFTER skor_mandiri' },
      { name: 'skor_nasional', def: 'skor_nasional INT NULL AFTER skor_provinsi' },
      { name: 'catatan', def: 'catatan TEXT NULL AFTER catatan_opd' }
    ]);

    await ensureTableColumns('kks_bukti_dukung', [
      { name: 'tahun_dokumen', def: 'tahun_dokumen INT NULL DEFAULT 2025 AFTER tipe_sumber' },
      { name: 'hash', def: 'hash VARCHAR(64) NULL AFTER ekstensi' },
      { name: 'dokumen_id', def: 'dokumen_id INT NULL AFTER hash' }
    ]);

    // 2. Cek apakah ada data kks_periode 2026
    const [periodes] = await pool.query('SELECT id FROM kks_periode WHERE tahun = 2026');
    if (periodes.length === 0) {
      console.log('🌱 [KKS Auto-Migration] Melakukan seeding periode KKS 2026...');
      await pool.query(`
        INSERT INTO kks_periode (tahun, nama_periode, status, target_predikat)
        VALUES (2026, 'Evaluasi KKS Periode 2026-2027', 'buka_pengisian', 'Swasti Saba Wistara')
      `);
    }

    // 3. Cek apakah data tatanan & indikator sudah ada di tahun 2026
    const [tatanans] = await pool.query('SELECT COUNT(*) as total FROM kks_tatanan WHERE tahun = 2026');
    const [indicators] = await pool.query('SELECT COUNT(*) as total FROM kks_indikator WHERE tahun = 2026');

    if (tatanans[0].total === 0 || indicators[0].total === 0) {
      console.log('🌱 [KKS Auto-Migration] Melakukan seeding data tatanan & indikator 2026...');
      
      let seedFilePath = path.resolve(__dirname, 'seed_data_2026.json');
      if (!fs.existsSync(seedFilePath)) {
        seedFilePath = path.resolve(__dirname, '../seed_data_2026.json');
      }

      if (fs.existsSync(seedFilePath)) {
        const seedData = JSON.parse(fs.readFileSync(seedFilePath, 'utf8'));

        // Simpan Tatanan jika belum ada
        const tatananIdMap = {}; // oldId -> newId
        if (tatanans[0].total === 0) {
          for (const t of seedData.tatanan) {
            const [insT] = await pool.query(`
              INSERT INTO kks_tatanan (tahun, nomor_tatanan, kode_tatanan, nama_tatanan, deskripsi, bobot, icon, warna_tema, urutan)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [t.tahun, t.nomor_tatanan, t.kode_tatanan, t.nama_tatanan, t.deskripsi, t.bobot, t.icon, t.warna_tema, t.urutan]);
            tatananIdMap[t.id] = insT.insertId;
          }
        } else {
          // Ambil existing tatanan map
          const [existT] = await pool.query('SELECT id, nomor_tatanan FROM kks_tatanan WHERE tahun = 2026');
          for (const t of seedData.tatanan) {
            const found = existT.find(et => et.nomor_tatanan === t.nomor_tatanan);
            if (found) tatananIdMap[t.id] = found.id;
          }
        }

        // Simpan Indikator jika belum ada
        if (indicators[0].total === 0) {
          const indikatorIdMap = {};
          for (const ind of seedData.indikator) {
            const targetTatananId = tatananIdMap[ind.tatanan_id] || ind.tatanan_id;
            const [insInd] = await pool.query(`
              INSERT INTO kks_indikator (
                tahun, tatanan_id, nomor_indikator, nama_indikator, definisi_operasional,
                sumber_data, bukti_dukung_dibutuhkan, instansi_pengampu_id, instansi_pengampu_nama,
                crosscutting_instansi_ids, catatan_khusus, urutan
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
              ind.tahun, targetTatananId, ind.nomor_indikator, ind.nama_indikator, ind.definisi_operasional,
              ind.sumber_data, ind.bukti_dukung_dibutuhkan, ind.instansi_pengampu_id, ind.instansi_pengampu_nama,
              ind.crosscutting_instansi_ids, ind.catatan_khusus, ind.urutan
            ]);
            indikatorIdMap[ind.id] = insInd.insertId;
          }

          // Simpan Kriteria
          for (const k of seedData.kriteria) {
            const targetIndId = indikatorIdMap[k.indikator_id];
            if (targetIndId) {
              await pool.query(`
                INSERT INTO kks_kriteria_skala (indikator_id, skor, kriteria, urutan)
                VALUES (?, ?, ?, ?)
              `, [targetIndId, k.skor, k.kriteria, k.urutan]);
            }
          }
        }

        console.log(`✅ [KKS Auto-Migration] Selesai seeding: ${seedData.tatanan.length} tatanan, ${seedData.indikator.length} indikator, ${seedData.kriteria.length} skala nilai.`);
      } else {
        console.error('❌ [KKS Auto-Migration] File seed_data_2026.json tidak ditemukan di:', seedFilePath);
      }
    }

    // 4. Sinkronisasi urutan & keanggotaan 29 indikator Tatanan 1 tanpa menghapus penilaian/file bukti dukung
    try {
      const [tatRows] = await pool.query('SELECT id, nomor_tatanan FROM kks_tatanan WHERE tahun = 2026');
      const tatByNomor = new Map(tatRows.map(t => [Number(t.nomor_tatanan), t.id]));
      const tat1Id = tatByNomor.get(1);

      if (tat1Id) {
        const orderedNames = [
          'Jumlah Kematian Ibu',
          'Jumlah Kematian Neonatus',
          'Angka Harapan Hidup (AHH)',
          'Persentase fasilitas pelayanan kesehatan terdekat',
          'Akses terhadap informasi kesehatan',
          'Prevalensi Stunting pada Balita',
          'Cakupan Penemuan Kasus TBC',
          'Persentase orang terduga tuberkulosis yang mendapatkan pelayanan kesehatan sesuai standar',
          'Persentase merokok penduduk usia 10-18 tahun',
          'Angka kesakitan Dengue',
          'Persentase pangan segar yang memenuhi syarat keamanan pangan',
          'Kabupaten/Kota yang menerapkan kebijakan GERMAS',
          'Persentase penderita Diabetes Melitus yang mendapatkan pelayanan kesehatan sesuai standar',
          'Persentase penderita Hipertensi yang mendapatkan pelayanan kesehatan sesuai standar',
          'Persentase Orang Dengan Gangguan Jiwa Berat',
          'Persentase Bayi usia 0-11 bulan yang mendapatkan Imunisasi Lengkap',
          'Pesentase penduduk sesuai kelompok usia yang dilakukan skrining PTM',
          'Kabupaten/Kota yang telah eliminasi malaria',
          'Persentase Fasilitas Pelayanan Kesehatan Terakreditasi',
          'Rasio ketersediaan tempat tidur rumah sakit terhadap jumlah penduduk yang dilayani',
          'Persentase ibu hamil KEK',
          'Prevalensi Obesitas pada penduduk usia >18 tahun',
          'Jumlah Rumah Sakit dan Puskesmas telah mengelola limbah medis sesuai standar',
          'Persentase Puskesmas yang melaksanakan deteksi dini penyalahgunaan Napza',
          'Persentase penduduk usia ≥ 15 tahun yang memiliki risiko kesehatan jiwa yang mendapatkan skrining',
          'Persentase posyandu aktif di Kabupaten/Kota',
          'Adanya kebijakan Kawasan Tanpa Rokok (KTR)',
          'Persentase Puskesmas yang melakukan surveilans vektor',
          'Persentase Puskesmas minimal yang melaksanakan pelayanan ramah anak (PRAP)'
        ];

        const [tat1Inds] = await pool.query('SELECT id, nama_indikator, nomor_indikator, urutan FROM kks_indikator WHERE tahun = 2026 AND tatanan_id = ?', [tat1Id]);

        // Pindahkan indikator ekstra di Tatanan 1 ke tatanan yang sesuai tanpa menghapus penilaian/file
        const moveRules = [
          { prefix: 'Persentase Tempat Fasilitas Umum (TFU)', targetNomor: 2, nomor: '15', urutan: 15 },
          { prefix: 'Persentase penduduk yang memiliki akses listrik', targetNomor: 2, nomor: '16', urutan: 16 },
          { prefix: 'Persentase sarana akomodasi yang memiliki Sertifikat Laik Sehat', targetNomor: 5, nomor: '10', urutan: 10 },
          { prefix: 'Persentase Daya Tarik Wisata yang memiliki Sertifikat Laik Sehat', targetNomor: 5, nomor: '11', urutan: 11 },
          { prefix: 'Persentase Tempat Pengolahan Pangan (TPP)', targetNomor: 5, nomor: '12', urutan: 12 },
          { prefix: 'Persentase jumlah puskesmas membina Pos UKK', targetNomor: 7, nomor: '7', urutan: 7 },
          { prefix: 'Persentase usaha mikro sektor makanan', targetNomor: 7, nomor: '8', urutan: 8 },
          { prefix: 'Angka Kriminalitas', targetNomor: 8, nomor: '14', urutan: 14 }
        ];

        for (const ind of tat1Inds) {
          const normName = String(ind.nama_indikator || '').replace(/\s+/g, ' ').trim().toLowerCase();
          const matchIdx = orderedNames.findIndex(prefix => normName.startsWith(prefix.toLowerCase()));
          if (matchIdx !== -1) {
            const targetNo = String(matchIdx + 1);
            const targetUrutan = matchIdx + 1;
            if (ind.nomor_indikator !== targetNo || Number(ind.urutan) !== targetUrutan) {
              await pool.query('UPDATE kks_indikator SET nomor_indikator = ?, urutan = ? WHERE id = ?', [targetNo, targetUrutan, ind.id]);
            }
            continue;
          }

          const moveRule = moveRules.find(r => normName.startsWith(r.prefix.toLowerCase()));
          if (moveRule && tatByNomor.get(moveRule.targetNomor)) {
            await pool.query(
              'UPDATE kks_indikator SET tatanan_id = ?, nomor_indikator = ?, urutan = ? WHERE id = ?',
              [tatByNomor.get(moveRule.targetNomor), moveRule.nomor, moveRule.urutan, ind.id]
            );
          }
        }
      }

      // 5. Sinkronisasi urutan & keanggotaan 22 indikator Tatanan 2 tanpa menghapus penilaian/file bukti dukung
      const tat2Id = tatByNomor.get(2);
      if (tat2Id) {
        const tat2OrderedNames = [
          'Nilai Indeks Kualitas Lingkungan Hidup (IKLH)',
          'Jumlah rumah tangga memiliki akses sanitasi aman',
          'Jumlah rumah tangga yang melakukan pengelolaan sampah',
          'Luas kawasan permukiman kumuh dalam kewenangan pemerintah kota/kabupaten yang tertangani',
          'Jumlah rumah tangga yang memiliki akses air minum yang layak',
          'Persentase Tempat Fasilitas Umum (TFU) yang dilakukan inspeksi kesehatan lingkungan',
          'Adanya implementasi program langit biru',
          'Pelaksanaan car free day',
          'Adanya keterlibatan masyarakat dalam kegiatan Program Kali Bersih (PROKASIH)',
          'Adanya Penyelenggara SPAM',
          'Adanya regulasi terkait Air Limbah Domestik (ALD)',
          'Adanya pemisahan peran Operator dan Regulator dalam kelembagaan pengelola persampahan',
          'Terdapat Instalasi Pengolahan Lumpur Tinja (IPLT)',
          'Terdapat instalasi pengolahan air limbah domestik (IPALD)',
          'Adanya regulasi/kebijakan terkait persampahan',
          'Adanya pelaksanaan pemilahan sampah oleh kelompok masyarakat',
          'Persentase infrastruktur pengolahan sampah berbasis masyarakat',
          'Persentase korban kebakaran atau terdampak kebakaran',
          'Keberadaan fasilitas dan sarana di kawasan pertamanan',
          'Implementasi ketersediaan/akses tempat pengumpulan limbah B3',
          'Akses rumah tangga yang memenuhi kriteria rumah layak huni',
          'Persentase penduduk yang memiliki akses listrik (rasio elektrifikasi)'
        ];

        const [all2026Inds] = await pool.query('SELECT id, tatanan_id, nama_indikator, nomor_indikator, urutan FROM kks_indikator WHERE tahun = 2026');
        const tat2ExtraMoves = [
          { prefix: 'Jumlah kasus pencemaran lingkungan akibat industri', targetNomor: 7, nomor: '9', urutan: 9 },
          { prefix: 'Persentase perusahaan menyampaikan laporan Rencana Pengelolaan Lingkungan', targetNomor: 7, nomor: '10', urutan: 10 }
        ];

        for (const ind of all2026Inds) {
          const normName = String(ind.nama_indikator || '').replace(/\s+/g, ' ').trim().toLowerCase();
          const matchIdx = tat2OrderedNames.findIndex(prefix => normName.startsWith(prefix.toLowerCase()));
          if (matchIdx !== -1) {
            const targetNo = String(matchIdx + 1);
            const targetUrutan = matchIdx + 1;
            if (ind.tatanan_id !== tat2Id || ind.nomor_indikator !== targetNo || Number(ind.urutan) !== targetUrutan) {
              await pool.query(
                'UPDATE kks_indikator SET tatanan_id = ?, nomor_indikator = ?, urutan = ? WHERE id = ?',
                [tat2Id, targetNo, targetUrutan, ind.id]
              );
            }
            continue;
          }

          if (ind.tatanan_id === tat2Id) {
            const moveRule = tat2ExtraMoves.find(r => normName.startsWith(r.prefix.toLowerCase()));
            if (moveRule && tatByNomor.get(moveRule.targetNomor)) {
              await pool.query(
                'UPDATE kks_indikator SET tatanan_id = ?, nomor_indikator = ?, urutan = ? WHERE id = ?',
                [tatByNomor.get(moveRule.targetNomor), moveRule.nomor, moveRule.urutan, ind.id]
              );
            }
          }
        }
      }

      // 6. Sinkronisasi urutan & keanggotaan 13 indikator Tatanan 4 tanpa menghapus penilaian/file bukti dukung
      const tat4Id = tatByNomor.get(4);
      if (tat4Id) {
        const tat4OrderedNames = [
          'Adanya regulasi daerah tentang pasar sehat',
          'Adanya regulasi penanganan Pedagang Kaki Lima (PKL)',
          'Persentase pasar yang menerapkan Kawasan Tanpa Rokok (KTR)',
          'Persentase pasar yang menerapkan Kesehatan dan Keselamatan Kerja (K3)',
          'Persentase Pasar menyediakan akses air bersih/air minum yang memenuhi persyaratan',
          'Persentase pasar melakukan pengawasan internal terkait kesehatan',
          'Persentase pasar melaksanakan Komunikasi, Informasi dan Edukasi (KIE)',
          'Persentase pasar memiliki fasilitas ruang ASI',
          'Persentase pasar melakukan pengelolaan sampah dengan prinsip 3 R',
          'Persentase pasar melakukan pengelolaan limbah cair',
          'Persentase pasar memiliki fasilitas toilet yang bersih dan memadai',
          'Persentase pasar memiliki fasilitas pos kesehatan',
          'Persentase pasar terdapat pemotongan hewan di dalam pasar'
        ];

        const [allIndsForTat4] = await pool.query('SELECT id, tatanan_id, nama_indikator, nomor_indikator, urutan FROM kks_indikator WHERE tahun = 2026');
        for (const ind of allIndsForTat4) {
          const normName = String(ind.nama_indikator || '').replace(/\s+/g, ' ').trim().toLowerCase();
          const matchIdx = tat4OrderedNames.findIndex(prefix => normName.startsWith(prefix.toLowerCase()));
          if (matchIdx !== -1) {
            const targetNo = String(matchIdx + 1);
            const targetUrutan = matchIdx + 1;
            if (ind.tatanan_id !== tat4Id || ind.nomor_indikator !== targetNo || Number(ind.urutan) !== targetUrutan) {
              await pool.query(
                'UPDATE kks_indikator SET tatanan_id = ?, nomor_indikator = ?, urutan = ? WHERE id = ?',
                [tat4Id, targetNo, targetUrutan, ind.id]
              );
            }
          }
        }
      }

      // 6b. Perbaikan urutan Tatanan 5, 6, 7 & penyeragaman penamaan tatanan sesuai SIPANTAS
      await pool.query(`
        UPDATE kks_tatanan
        SET nomor_tatanan = 5, kode_tatanan = 'TATANAN_5', nama_tatanan = 'Tatanan 5: Perkantoran Perindustrian', urutan = 6
        WHERE tahun = 2026 AND LOWER(nama_tatanan) LIKE '%perkantoran%'
      `);
      await pool.query(`
        UPDATE kks_tatanan
        SET nomor_tatanan = 6, kode_tatanan = 'TATANAN_6', nama_tatanan = 'Tatanan 6: Pariwisata', urutan = 7
        WHERE tahun = 2026 AND LOWER(nama_tatanan) LIKE '%pariwisata%'
      `);
      await pool.query(`
        UPDATE kks_tatanan
        SET nomor_tatanan = 7, kode_tatanan = 'TATANAN_7', nama_tatanan = 'Tatanan 7: Lalu Lintas', urutan = 8
        WHERE tahun = 2026 AND (LOWER(nama_tatanan) LIKE '%transportasi%' OR LOWER(nama_tatanan) LIKE '%lalu lintas%')
      `);

      const sipantasNames = [
        [1, 'Tatanan 1: Sehat Mandiri'],
        [2, 'Tatanan 2: Perkim'],
        [3, 'Tatanan 3: Pendidikan'],
        [4, 'Tatanan 4: Pasar'],
        [5, 'Tatanan 5: Perkantoran Perindustrian'],
        [6, 'Tatanan 6: Pariwisata'],
        [7, 'Tatanan 7: Lalu Lintas'],
        [8, 'Tatanan 8: Perlindungan Sosial'],
        [9, 'Tatanan 9: Penanggulangan Bencana']
      ];
      for (const [nomorTat, namaBaru] of sipantasNames) {
        await pool.query(
          'UPDATE kks_tatanan SET nama_tatanan = ? WHERE tahun = 2026 AND nomor_tatanan = ? AND nama_tatanan != ?',
          [namaBaru, nomorTat, namaBaru]
        );
      }

      const [updatedTatRows] = await pool.query('SELECT id, nomor_tatanan FROM kks_tatanan WHERE tahun = 2026');
      const updatedTatByNomor = new Map(updatedTatRows.map(t => [Number(t.nomor_tatanan), t.id]));

      // 7. Sinkronisasi urutan 11 indikator Tatanan 5 (Perkantoran dan Perindustrian Sehat)
      const tat5Id = updatedTatByNomor.get(5);
      if (tat5Id) {
        const tat7OrderedNames = [
          'Persentase industri kecil dan menengah (IKM) memenuhi kewajiban perizinan berusaha',
          'Persentase tempat kerja/ perusahaan yang menerapkan Kawasan Tanpa Rokok (KTR)',
          'Jumlah tempat kerja atau perusahaan memiliki Unit Panitia Pembina Keselamatan dan Kesehatan Kerja (P2K3)',
          'Persentase tempat kerja memfasilitasi pemeriksaan kesehatan berkala',
          'Angka kecelakaan kerja di tempat kerja setahun terakhir',
          'Jumlah perusahaan mendapatkan penghargaan dibidang kesehatan',
          'Persentase jumlah puskesmas membina Pos UKK',
          'Jumlah perusahaan menerapkan Gerakan Pekerja Perempuan Sehat Produktif (GP2SP)',
          'Jumlah kasus pencemaran lingkungan akibat industri dalam setahun terakhir',
          'Persentase perusahaan menyampaikan laporan Rencana Pengelolaan Lingkungan',
          'Persentase usaha mikro sektor makanan, minuman, industri pengolahan yang memiliki Sertifikat PIRT'
        ];

        const [allIndsForTat7] = await pool.query('SELECT id, tatanan_id, nama_indikator, nomor_indikator, urutan FROM kks_indikator WHERE tahun = 2026');
        for (const ind of allIndsForTat7) {
          const normName = String(ind.nama_indikator || '').replace(/\s+/g, ' ').trim().toLowerCase();
          const matchIdx = tat7OrderedNames.findIndex(prefix => normName.startsWith(prefix.toLowerCase()));
          if (matchIdx !== -1) {
            const targetNo = String(matchIdx + 1);
            const targetUrutan = matchIdx + 1;
            if (ind.tatanan_id !== tat5Id || ind.nomor_indikator !== targetNo || Number(ind.urutan) !== targetUrutan) {
              await pool.query(
                'UPDATE kks_indikator SET tatanan_id = ?, nomor_indikator = ?, urutan = ? WHERE id = ?',
                [tat5Id, targetNo, targetUrutan, ind.id]
              );
            }
          }
        }
      }

      // 8. Sinkronisasi urutan 12 indikator Tatanan 6 (Pariwisata Sehat)
      const tatPariwisataId = updatedTatByNomor.get(6);
      if (tatPariwisataId) {
        const pariwisataOrderedNames = [
          'Keberadaan regulasi daerah tentang Pariwisata Sehat',
          'Rencana Induk Pembangunan Pariwisata Daerah (RIPPARDA)',
          'Persentase sarana akomodasi yang memiliki Sertifikat Laik Sehat (SLS)',
          'Persentase Daya Tarik Wisata yang memiliki Sertifikat Laik Sehat (SLS)',
          'Persentase Tempat Pengolahan Pangan (TPP) Siap Saji yang memiliki Sertifikat Laik Hygiene Sanitasi (SLHS)',
          'Keberadaan Daya Tarik Wisata (DTW) yang menyediakan fasilitas pelayanan kesehatan',
          'Persentase Daya Tarik Wisata (DTW) yang menerapkan pariwisata inklusif',
          'Daya Tarik Wisata (DTW) menyediakan asuransi keselamatan bagi wisatawan',
          'Tersedianya Daya Tarik Wisata (DTW) yang kondusif',
          'Kabupaten/Kota memiliki Desa/Kampung Wisata',
          'Terdapat Kelompok Sadar Wisata (Pokdarwis)',
          'Persentase Daya Tarik Wisata (DTW) yang memiliki upaya pengelolaan sampah secara mandiri'
        ];

        const [allIndsForPariwisata] = await pool.query('SELECT id, tatanan_id, nama_indikator, nomor_indikator, urutan FROM kks_indikator WHERE tahun = 2026');
        for (const ind of allIndsForPariwisata) {
          const normName = String(ind.nama_indikator || '').replace(/\s+/g, ' ').trim().toLowerCase();
          const matchIdx = pariwisataOrderedNames.findIndex(prefix => normName.startsWith(prefix.toLowerCase()));
          if (matchIdx !== -1) {
            const targetNo = String(matchIdx + 1);
            const targetUrutan = matchIdx + 1;
            if (ind.tatanan_id !== tatPariwisataId || ind.nomor_indikator !== targetNo || Number(ind.urutan) !== targetUrutan) {
              await pool.query(
                'UPDATE kks_indikator SET tatanan_id = ?, nomor_indikator = ?, urutan = ? WHERE id = ?',
                [tatPariwisataId, targetNo, targetUrutan, ind.id]
              );
            }
          }
        }
      }

      // 9. Sinkronisasi urutan 11 indikator Tatanan 7 (Transportasi & Lalu Lintas)
      const tatTransId = updatedTatByNomor.get(7);
      if (tatTransId) {
        const transOrderedNames = [
          'Adanya regulasi terkait penyediaan layanan transportasi jalan',
          'Persentase kendaraan umum yang laik jalan',
          'Persentase penurunan tingkat fatalitas akibat kecelakaan',
          'Adanya sistem layanan pertolongan kecelakaan yang cepat',
          'Adanya program pemeriksaan NAPZA atau narkoba terhadap pengemudi',
          'Terminal yang memenuhi syarat kesehatan',
          'Persentase angkutan umum yang memiliki BLUe',
          'Keberadaan fasilitas jalur pejalan kaki (trotoar)',
          'Jumlah titik fasilitas lajur sepeda',
          'Adanya Zona Selamat Sekolah (ZoSS)',
          'Pengawasan dan penindakan terhadap emisi gas buang kendaraan'
        ];

        const [allIndsForTrans] = await pool.query('SELECT id, tatanan_id, nama_indikator, nomor_indikator, urutan FROM kks_indikator WHERE tahun = 2026');
        for (const ind of allIndsForTrans) {
          const normName = String(ind.nama_indikator || '').replace(/\s+/g, ' ').trim().toLowerCase();
          const matchIdx = transOrderedNames.findIndex(prefix => normName.startsWith(prefix.toLowerCase()));
          if (matchIdx !== -1) {
            const targetNo = String(matchIdx + 1);
            const targetUrutan = matchIdx + 1;
            if (ind.tatanan_id !== tatTransId || ind.nomor_indikator !== targetNo || Number(ind.urutan) !== targetUrutan) {
              await pool.query(
                'UPDATE kks_indikator SET tatanan_id = ?, nomor_indikator = ?, urutan = ? WHERE id = ?',
                [tatTransId, targetNo, targetUrutan, ind.id]
              );
            }
          }
        }
      }

      // 10. Sinkronisasi urutan 13 indikator Tatanan 8 (Perlindungan Sosial)
      const tat8Id = tatByNomor.get(8);
      if (tat8Id) {
        const tat8OrderedNames = [
          'Adanya peraturan mengenai Penyelenggaraan Kesejahteraan Sosial di daerah',
          'Monitoring dan evaluasi program jaminan perlindungan sosial',
          'Angka Kriminalitas',
          'Persentase pelayanan komprehensif yang diberikan kepada perempuan dan anak korban kekerasan',
          'Persentase pemerlu pelayanan kesejahteraan sosial (PPKS)',
          'Adanya layanan pengaduan terkait permasalahan sosial',
          'Adanya kebijakan/program peningkatan kesejahteraan sosial',
          'Keberadaan peran Lembaga Kesejahteraan Sosial (LKS)',
          'Adanya regulasi daerah tentang penanganan kekerasan anak, perempuan dan Lansia',
          'Adanya penyelenggaraan penanganan kekerasan anak, perempuan dan lansia',
          'Adanya upaya pencegahan untuk menurunkan angka perkawinan pada usia anak',
          'Adanya penggiat penanganan kekerasan terhadap anak, perempuan, dan Lansia',
          'Persentase Tingkat Penggangguran Terbuka (TPT)'
        ];

        const [allIndsForTat8] = await pool.query('SELECT id, tatanan_id, nama_indikator, nomor_indikator, urutan FROM kks_indikator WHERE tahun = 2026');
        for (const ind of allIndsForTat8) {
          const normName = String(ind.nama_indikator || '').replace(/\s+/g, ' ').trim().toLowerCase();
          const matchIdx = tat8OrderedNames.findIndex(prefix => normName.startsWith(prefix.toLowerCase()));
          if (matchIdx !== -1) {
            const targetNo = String(matchIdx + 1);
            const targetUrutan = matchIdx + 1;
            if (ind.tatanan_id !== tat8Id || ind.nomor_indikator !== targetNo || Number(ind.urutan) !== targetUrutan) {
              await pool.query(
                'UPDATE kks_indikator SET tatanan_id = ?, nomor_indikator = ?, urutan = ? WHERE id = ?',
                [tat8Id, targetNo, targetUrutan, ind.id]
              );
            }
          }
        }
      }

      // 11. Rapikan nomor '45' -> '14' pada Tatanan 9 (Pencegahan dan Penanganan Bencana) tanpa menghapus data
      const tat9Id = tatByNomor.get(9);
      if (tat9Id) {
        await pool.query(
          "UPDATE kks_indikator SET nomor_indikator = '14', urutan = 14 WHERE tahun = 2026 AND tatanan_id = ? AND nomor_indikator = '45'",
          [tat9Id]
        );
      }
    } catch (syncErr) {
      console.warn('⚠️ [KKS Auto-Migration] Info sinkronisasi Tatanan 1:', syncErr.message);
    }

    // 12. Tabel umum penugasan pegawai lintas program tematik (KKS, Stunting, Kemiskinan, dll.)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pegawai_penugasan_tematik (
        id INT AUTO_INCREMENT PRIMARY KEY,
        profil_pegawai_id INT NOT NULL,
        instansi_id INT NOT NULL,
        kode_program VARCHAR(50) NOT NULL DEFAULT 'KKS',
        peran VARCHAR(50) NOT NULL DEFAULT 'PIC',
        is_active TINYINT(1) DEFAULT 1,
        assigned_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_penugasan_pegawai_program (profil_pegawai_id, kode_program),
        INDEX idx_penugasan_instansi_program (instansi_id, kode_program)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 13. Tabel catatan indikator KKS terpisah antara Bapperida dan Dinas (dengan info penulis)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS kks_catatan_indikator (
        id INT AUTO_INCREMENT PRIMARY KEY,
        tahun INT NOT NULL,
        indikator_id INT NOT NULL,
        user_id INT NOT NULL,
        instansi_id INT NULL,
        penulis_nama VARCHAR(255) NOT NULL,
        penulis_instansi VARCHAR(255) NULL,
        is_bapperida TINYINT(1) NOT NULL DEFAULT 0,
        catatan TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_kks_catatan_ind (tahun, indikator_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Migrasi satu kali catatan lama dari kks_penilaian_mandiri jika kks_catatan_indikator masih kosong
    const [existingCatatanCount] = await pool.query('SELECT COUNT(*) AS cnt FROM kks_catatan_indikator');
    if (Number(existingCatatanCount[0]?.cnt || 0) === 0) {
      await pool.query(`
        INSERT INTO kks_catatan_indikator (tahun, indikator_id, user_id, instansi_id, penulis_nama, penulis_instansi, is_bapperida, catatan)
        SELECT
          pm.tahun,
          pm.indikator_id,
          COALESCE(pm.user_id_pengisi, 0),
          COALESCE(pp.instansi_id, pm.instansi_id),
          COALESCE(NULLIF(TRIM(pp.nama_lengkap), ''), u.username, 'User Dinas'),
          COALESCE(inst.singkatan, inst.instansi, 'OPD'),
          CASE WHEN pp.tipe_user_id = 1 OR COALESCE(pp.instansi_id, pm.instansi_id) = 2 THEN 1 ELSE 0 END,
          TRIM(COALESCE(NULLIF(pm.catatan, ''), pm.catatan_opd))
        FROM kks_penilaian_mandiri pm
        LEFT JOIN users u ON u.id = pm.user_id_pengisi
        LEFT JOIN profil_pegawai pp ON pp.id = u.profil_pegawai_id
        LEFT JOIN master_instansi_daerah inst ON inst.id = COALESCE(pp.instansi_id, pm.instansi_id)
        WHERE TRIM(COALESCE(NULLIF(pm.catatan, ''), pm.catatan_opd, '')) != ''
      `);
    }

    isInitialized = true;

    return true;
  } catch (err) {
    console.error('❌ [KKS Auto-Migration Error]:', err);
    return false;
  }
}

module.exports = { ensureKksTables };
