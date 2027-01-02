const pool = require('../../../config/db');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const xlsx = require('xlsx');
const ExcelJS = require('exceljs');
const bcrypt = require('bcryptjs');
const { ensureKksTables } = require('../models/kksMigration');

// Auto-ensure KKS tables and seed data on startup
ensureKksTables().catch(err => console.error('KKS auto-migration startup error:', err));

async function getKksTematikId() {
  try {
    const [rows] = await pool.query(
      "SELECT id FROM master_tematik WHERE LOWER(nama) LIKE '%kks%' OR LOWER(nama) LIKE '%kabupaten kota sehat%' ORDER BY id ASC LIMIT 1"
    );
    if (rows.length > 0) return rows[0].id;
  } catch (e) { /* ignore */ }
  return 5;
}

// Direktori upload aman (sama dengan standar SAMP)
const uploadDir = path.join(__dirname, '../../../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'kks-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.pdf' || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Format file tidak didukung! Khusus penilaian KKS, berkas bukti dukung wajib berupa file PDF.'));
    }
  }
}).single('file');

const kksController = {
  // 1. Executive Summary & Dashboard Utama
  getSummary: async (req, res) => {
    try {
      await ensureKksTables();
      const tahun = parseInt(req.query.tahun || 2026, 10);

      // Ambil data periode
      const [periodeRows] = await pool.query(
        'SELECT * FROM kks_periode WHERE tahun = ?',
        [tahun]
      );
      const periode = periodeRows[0] || { tahun, status: 'buka_pengisian', target_predikat: 'Swasti Saba Wistara' };

      const docYear1 = tahun - 1;
      const docYear2 = tahun;

      // Ambil tatanan
      const [tatananRows] = await pool.query(
        'SELECT * FROM kks_tatanan WHERE tahun = ? ORDER BY urutan ASC, nomor_tatanan ASC',
        [tahun]
      );

      // Ambil total indikator per tatanan (keterisian dihitung per 2 tahun: docYear1 & docYear2)
      const [indStats] = await pool.query(`
        SELECT 
          t.id,
          t.id AS tatanan_id,
          t.nomor_tatanan,
          t.nama_tatanan,
          t.icon,
          t.warna_tema,
          t.bobot,
          COUNT(DISTINCT i.id) AS total_indikator,
          COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL THEN i.id END) AS total_diisi,
          COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL AND COALESCE(bd.tahun_dokumen, ?) IN (?, ?) THEN CONCAT(i.id, '_', COALESCE(bd.tahun_dokumen, ?)) END) AS total_slot_terisi,
          COUNT(DISTINCT CASE WHEN v.status_verifikasi = 'disetujui' THEN pm.id END) AS total_disetujui,
          AVG(COALESCE(pm.skor_nasional, 0)) AS avg_skor
        FROM kks_tatanan t
        LEFT JOIN kks_indikator i ON i.tatanan_id = t.id AND i.tahun = t.tahun
        LEFT JOIN kks_penilaian_mandiri pm ON pm.indikator_id = i.id AND pm.tahun = t.tahun
        LEFT JOIN kks_bukti_dukung bd ON bd.penilaian_id = pm.id
        LEFT JOIN kks_verifikasi v ON v.penilaian_id = pm.id
        WHERE t.tahun = ?
        GROUP BY t.id, t.nomor_tatanan, t.nama_tatanan, t.icon, t.warna_tema, t.bobot
        ORDER BY t.urutan ASC, t.nomor_tatanan ASC
      `, [docYear1, docYear1, docYear2, docYear1, tahun]);

      // Ambil total agregat (keterisian dihitung per 2 tahun: docYear1 & docYear2)
      const [globalStats] = await pool.query(`
        SELECT 
          COUNT(DISTINCT i.id) AS total_indikator,
          COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL THEN i.id END) AS total_diisi,
          COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL AND COALESCE(bd.tahun_dokumen, ?) IN (?, ?) THEN CONCAT(i.id, '_', COALESCE(bd.tahun_dokumen, ?)) END) AS total_slot_terisi,
          COUNT(DISTINCT CASE WHEN v.status_verifikasi = 'disetujui' THEN pm.id END) AS total_disetujui,
          COUNT(DISTINCT bd.id) AS total_berkas,
          AVG(COALESCE(pm.skor_nasional, 0)) AS rata_rata_skor
        FROM kks_indikator i
        LEFT JOIN kks_penilaian_mandiri pm ON pm.indikator_id = i.id AND pm.tahun = i.tahun
        LEFT JOIN kks_bukti_dukung bd ON bd.penilaian_id = pm.id
        LEFT JOIN kks_verifikasi v ON v.penilaian_id = pm.id
        WHERE i.tahun = ?
      `, [docYear1, docYear1, docYear2, docYear1, tahun]);

      const global = globalStats[0] || {};
      const totalInd = global.total_indikator || 0;
      const totalDiisi = global.total_diisi || 0;
      const totalSlotTerisi = global.total_slot_terisi || 0;
      const totalVerified = global.total_disetujui || 0;
      const avgScore = Math.round((global.rata_rata_skor || 0) * 10) / 10;

      // Hitung persentase keterisian berdasarkan 2 tahun dokumen (totalInd * 2 slot)
      const persentaseKeterisian = totalInd > 0 ? Math.min(Math.round((totalSlotTerisi / (totalInd * 2)) * 100), 100) : 0;
      const persentaseVerifikasi = totalInd > 0 ? Math.round((totalVerified / totalInd) * 100) : 0;

      // Tentukan Predikat Swasti Saba (prioritas dari nilai paling akhir Data Makro KKS SAMP)
      let predikat = 'Belum Memenuhi Syarat';
      let makroKksTahun = null;
      try {
        const [makroRows] = await pool.query(`
          SELECT dmn.nilai, dmn.tahun, dmn.tipe
          FROM data_makro dm
          JOIN data_makro_nilai dmn ON dmn.data_makro_id = dm.id
          WHERE dm.is_active = 1
            AND dm.parent_id IS NULL
            AND (
              LOWER(dm.nama_data) LIKE '%kabupaten%sehat%'
              OR LOWER(dm.nama_data) REGEXP '(^|[^a-z])kks([^a-z]|$)'
              OR UPPER(dm.kode) = 'KKS'
            )
            AND dmn.nilai IS NOT NULL
            AND TRIM(dmn.nilai) != ''
            AND TRIM(dmn.nilai) != '-'
          ORDER BY dmn.tahun DESC, FIELD(dmn.tipe, 'realisasi', 'target') ASC
          LIMIT 1
        `);

        if (makroRows.length > 0 && makroRows[0].nilai !== null) {
          const rawNilai = String(makroRows[0].nilai).trim();
          makroKksTahun = makroRows[0].tahun;
          const numNilai = Number(rawNilai.replace(',', '.'));
          if (!isNaN(numNilai) && rawNilai !== '') {
            if (numNilai >= 90) predikat = 'Swasti Saba Wistara';
            else if (numNilai >= 80) predikat = 'Swasti Saba Wiwerda';
            else if (numNilai >= 70) predikat = 'Swasti Saba Padapa';
            else predikat = rawNilai;
          } else {
            predikat = rawNilai;
          }
        } else if (avgScore >= 90) {
          predikat = 'Potensi Swasti Saba Wistara';
        } else if (avgScore >= 80) {
          predikat = 'Potensi Swasti Saba Wiwerda';
        } else if (avgScore >= 70) {
          predikat = 'Potensi Swasti Saba Padapa';
        }
      } catch (makroErr) {
        console.warn('KKS makro lookup skipped:', makroErr.message);
      }

      res.status(200).json({
        success: true,
        data: {
          periode,
          stats: {
            totalIndikator: totalInd,
            totalDiisi: totalDiisi,
            totalVerifikasi: totalVerified,
            totalBerkas: global.total_berkas || 0,
            persentaseKeterisian,
            persentaseVerifikasi,
            rataRataSkor: avgScore,
            predikat,
            makroKksTahun
          },
          tatananSummary: indStats.map(item => ({
            ...item,
            persentase: item.total_indikator > 0 ? Math.min(Math.round((Number(item.total_slot_terisi || 0) / (item.total_indikator * 2)) * 100), 100) : 0,
            avg_skor: Math.round((item.avg_skor || 0) * 10) / 10
          }))
        }
      });
    } catch (err) {
      console.error('KKS getSummary error:', err);
      res.status(500).json({ success: false, message: 'Gagal memuat ringkasan KKS', error: err.message });
    }
  },

  // 2. Leaderboard Kinerja Upload OPD
  getLeaderboardOpd: async (req, res) => {
    try {
      await ensureKksTables();
      const tahun = parseInt(req.query.tahun || 2026, 10);
      const docYear1 = tahun - 1;
      const docYear2 = tahun;

      const [rows] = await pool.query(`
        SELECT 
          COALESCE(i.instansi_pengampu_id, 0) AS instansi_id,
          COALESCE(inst.singkatan, i.instansi_pengampu_nama, 'Lainnya') AS singkatan_opd,
          COALESCE(inst.instansi, i.instansi_pengampu_nama, 'Perangkat Daerah Lainnya') AS nama_opd,
          COUNT(DISTINCT i.id) AS total_indikator,
          COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL THEN i.id END) AS total_diisi,
          COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL AND COALESCE(bd.tahun_dokumen, ?) IN (?, ?) THEN CONCAT(i.id, '_', COALESCE(bd.tahun_dokumen, ?)) END) AS total_slot_terisi,
          COUNT(DISTINCT bd.id) AS total_bukti,
          COUNT(DISTINCT CASE WHEN COALESCE(bd.tahun_dokumen, ?) = ? THEN bd.id END) AS total_bukti_2025,
          COUNT(DISTINCT CASE WHEN bd.tahun_dokumen = ? THEN bd.id END) AS total_bukti_2026,
          COUNT(DISTINCT CASE WHEN v.status_verifikasi = 'disetujui' THEN pm.id END) AS total_disetujui,
          COUNT(DISTINCT CASE WHEN v.status_verifikasi = 'perlu_perbaikan' THEN pm.id END) AS total_revisi,
          AVG(COALESCE(pm.skor_nasional, 0)) AS avg_skor
        FROM kks_indikator i
        LEFT JOIN master_instansi_daerah inst ON inst.id = i.instansi_pengampu_id
        LEFT JOIN kks_penilaian_mandiri pm ON pm.indikator_id = i.id AND pm.tahun = i.tahun
        LEFT JOIN kks_bukti_dukung bd ON bd.penilaian_id = pm.id
        LEFT JOIN kks_verifikasi v ON v.penilaian_id = pm.id
        WHERE i.tahun = ?
        GROUP BY
          COALESCE(i.instansi_pengampu_id, 0),
          COALESCE(inst.singkatan, i.instansi_pengampu_nama, 'Lainnya'),
          COALESCE(inst.instansi, i.instansi_pengampu_nama, 'Perangkat Daerah Lainnya')
      `, [docYear1, docYear1, docYear2, docYear1, docYear1, docYear1, docYear2, tahun]);

      rows.sort((a, b) => {
        const ratioA = Number(a.total_slot_terisi || 0) / Math.max(Number(a.total_indikator || 0) * 2, 1);
        const ratioB = Number(b.total_slot_terisi || 0) / Math.max(Number(b.total_indikator || 0) * 2, 1);
        if (ratioB !== ratioA) return ratioB - ratioA;
        return Number(b.total_indikator || 0) - Number(a.total_indikator || 0);
      });

      const leaderboard = rows.map((r, idx) => {
        const pct = r.total_indikator > 0 ? Math.round((Number(r.total_slot_terisi || 0) / (r.total_indikator * 2)) * 100) : 0;
        return {
          rank: idx + 1,
          instansi_id: r.instansi_id,
          nama_opd: r.nama_opd,
          singkatan_opd: r.singkatan_opd,
          total_indikator: r.total_indikator,
          total_diisi: r.total_diisi,
          total_bukti: r.total_bukti,
          total_bukti_2025: r.total_bukti_2025 || 0,
          total_bukti_2026: r.total_bukti_2026 || 0,
          total_disetujui: r.total_disetujui,
          total_revisi: r.total_revisi,
          persentase_upload: Math.min(pct, 100),
          avg_skor: Math.round((r.avg_skor || 0) * 10) / 10
        };
      });

      res.status(200).json({ success: true, data: leaderboard });
    } catch (err) {
      console.error('KKS getLeaderboardOpd error:', err);
      res.status(500).json({ success: false, message: 'Gagal memuat peringkat OPD', error: err.message });
    }
  },

  // 3. Daftar Tatanan
  getTatananList: async (req, res) => {
    try {
      await ensureKksTables();
      const tahun = parseInt(req.query.tahun || 2026, 10);
      const opdId = req.query.opd_id ? parseInt(req.query.opd_id, 10) : (req.user?.instansi_id || null);

      let selectExtra = '0 AS total_tugas_opd';
      const params = [];
      if (opdId) {
        selectExtra = 'SUM(CASE WHEN i.instansi_pengampu_id = ? OR FIND_IN_SET(?, i.crosscutting_instansi_ids) > 0 THEN 1 ELSE 0 END) AS total_tugas_opd';
        params.push(opdId, opdId);
      }
      params.push(tahun);

      const [rows] = await pool.query(`
        SELECT 
          t.*,
          COUNT(i.id) AS total_indikator,
          ${selectExtra}
        FROM kks_tatanan t
        LEFT JOIN kks_indikator i ON i.tatanan_id = t.id AND i.tahun = t.tahun
        WHERE t.tahun = ?
        GROUP BY t.id
        ORDER BY t.urutan ASC, t.nomor_tatanan ASC
      `, params);
      res.status(200).json({ success: true, data: rows });
    } catch (err) {
      console.error('KKS getTatananList error:', err);
      res.status(500).json({ success: false, message: 'Gagal memuat tatanan', error: err.message });
    }
  },

  // 4. Daftar Indikator Lengkap (dengan kriteria, penilaian mandiri & verifikasi)
  getIndikatorList: async (req, res) => {
    try {
      await ensureKksTables();
      const tahun = parseInt(req.query.tahun || 2026, 10);
      const { tatanan_id, opd_id, search, filter_status } = req.query;

      let query = `
        SELECT 
          i.*,
          t.nama_tatanan,
          t.nomor_tatanan,
          t.warna_tema AS tatanan_warna,
          pm.id AS penilaian_id,
          pm.skor_provinsi,
          pm.skor_nasional,
          pm.skor_mandiri,
          COALESCE(pm.catatan, pm.catatan_opd) AS catatan,
          pm.catatan_opd,
          pm.status_pengisian,
          pm.submitted_at,
          v.id AS verifikasi_id,
          v.skor_verifikasi,
          v.status_verifikasi,
          v.catatan_rekomendasi,
          v.verified_at
        FROM kks_indikator i
        JOIN kks_tatanan t ON t.id = i.tatanan_id
        LEFT JOIN kks_penilaian_mandiri pm ON pm.indikator_id = i.id AND pm.tahun = i.tahun
        LEFT JOIN kks_verifikasi v ON v.penilaian_id = pm.id
        WHERE i.tahun = ?
      `;
      const params = [tahun];

      if (tatanan_id) {
        query += ' AND i.tatanan_id = ?';
        params.push(tatanan_id);
      }

      if (opd_id) {
        query += ' AND (i.instansi_pengampu_id = ? OR FIND_IN_SET(?, i.crosscutting_instansi_ids) > 0)';
        params.push(opd_id, opd_id);
      }

      if (search) {
        query += ' AND (i.nama_indikator LIKE ? OR i.definisi_operasional LIKE ? OR i.nomor_indikator LIKE ?)';
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }

      query += ' ORDER BY t.nomor_tatanan ASC, i.urutan ASC, i.id ASC';

      const [indicators] = await pool.query(query, params);

      if (indicators.length === 0) {
        return res.status(200).json({ success: true, data: [] });
      }

      const indicatorIds = indicators.map(ind => ind.id);
      const penilaianIds = indicators.map(ind => ind.penilaian_id).filter(Boolean);

      // Ambil kriteria skala
      const [kriteriaRows] = await pool.query(
        'SELECT * FROM kks_kriteria_skala WHERE indikator_id IN (?) ORDER BY skor DESC, urutan ASC',
        [indicatorIds]
      );

      // Ambil berkas bukti dukung
      let buktiRows = [];
      if (penilaianIds.length > 0) {
        const [bRows] = await pool.query(
          'SELECT * FROM kks_bukti_dukung WHERE penilaian_id IN (?) ORDER BY id DESC',
          [penilaianIds]
        );
        buktiRows = bRows;
      }

      // Ambil catatan terpisah (Bapperida vs Dinas) per indikator
      let catatanRows = [];
      if (indicatorIds.length > 0) {
        const [cRows] = await pool.query(
          'SELECT * FROM kks_catatan_indikator WHERE tahun = ? AND indikator_id IN (?) ORDER BY id ASC',
          [tahun, indicatorIds]
        );
        catatanRows = cRows;
      }

      // Gabungkan kriteria, berkas, dan catatan ke setiap indikator
      const kriteriaMap = {};
      kriteriaRows.forEach(k => {
        if (!kriteriaMap[k.indikator_id]) kriteriaMap[k.indikator_id] = [];
        kriteriaMap[k.indikator_id].push(k);
      });

      const buktiMap = {};
      buktiRows.forEach(b => {
        if (!buktiMap[b.penilaian_id]) buktiMap[b.penilaian_id] = [];
        buktiMap[b.penilaian_id].push(b);
      });

      const catatanMap = {};
      catatanRows.forEach(c => {
        if (!catatanMap[c.indikator_id]) catatanMap[c.indikator_id] = [];
        catatanMap[c.indikator_id].push(c);
      });

      const result = indicators.map(ind => ({
        ...ind,
        kriteria_skala: kriteriaMap[ind.id] || [],
        bukti_dukung_list: ind.penilaian_id ? (buktiMap[ind.penilaian_id] || []) : [],
        catatan_list: catatanMap[ind.id] || []
      }));

      res.status(200).json({ success: true, data: result });
    } catch (err) {
      console.error('KKS getIndikatorList error:', err);
      res.status(500).json({ success: false, message: 'Gagal memuat daftar indikator', error: err.message });
    }
  },

  // 5. Simpan / Update Penilaian KKS (Skor Provinsi, Skor Nasional & Catatan OPD)
  savePenilaian: async (req, res) => {
    try {
      const { tahun, indikator_id, skor_mandiri, skor_provinsi, skor_nasional, catatan, catatan_opd, status_pengisian } = req.body;
      const user = req.user || {};
      const isBapperidaOrAdmin = user.tipe_user_id === 1 || user.instansi_id === 2;
      const instansiId = req.body.instansi_id || user.instansi_id || 2; // fallback Bapperida

      if (!indikator_id || !tahun) {
        return res.status(400).json({ success: false, message: 'Indikator ID dan Tahun wajib diisi!' });
      }

      const finalCatatan = catatan !== undefined ? catatan : catatan_opd;

      // Upsert penilaian mandiri
      const [existing] = await pool.query(
        'SELECT id, skor_mandiri, skor_provinsi, skor_nasional, catatan, catatan_opd FROM kks_penilaian_mandiri WHERE tahun = ? AND indikator_id = ? AND instansi_id = ?',
        [tahun, indikator_id, instansiId]
      );

      let penilaianId;
      if (existing.length > 0) {
        penilaianId = existing[0].id;
        const cur = existing[0];
        const newSkorProv = isBapperidaOrAdmin && skor_provinsi !== undefined ? skor_provinsi : cur.skor_provinsi;
        const newSkorNas = isBapperidaOrAdmin && skor_nasional !== undefined ? skor_nasional : cur.skor_nasional;
        const newSkorMan = skor_mandiri !== undefined ? skor_mandiri : cur.skor_mandiri;
        const newCatatan = finalCatatan !== undefined ? finalCatatan : (cur.catatan || cur.catatan_opd);

        await pool.query(`
          UPDATE kks_penilaian_mandiri
          SET skor_provinsi = ?, skor_nasional = ?, skor_mandiri = ?, catatan = ?, catatan_opd = ?, status_pengisian = ?, submitted_at = NOW(), user_id_pengisi = ?
          WHERE id = ?
        `, [newSkorProv, newSkorNas, newSkorMan, newCatatan, newCatatan, status_pengisian || 'siap_verifikasi', user.id || null, penilaianId]);
      } else {
        const [ins] = await pool.query(`
          INSERT INTO kks_penilaian_mandiri (tahun, indikator_id, instansi_id, skor_provinsi, skor_nasional, skor_mandiri, catatan, catatan_opd, status_pengisian, submitted_at, user_id_pengisi)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)
        `, [
          tahun, 
          indikator_id, 
          instansiId, 
          isBapperidaOrAdmin && skor_provinsi !== undefined ? skor_provinsi : null, 
          isBapperidaOrAdmin && skor_nasional !== undefined ? skor_nasional : null, 
          skor_mandiri !== undefined ? skor_mandiri : null, 
          finalCatatan || null, 
          finalCatatan || null, 
          status_pengisian || 'siap_verifikasi', 
          user.id || null
        ]);
        penilaianId = ins.insertId;
      }

      res.status(200).json({
        success: true,
        message: 'Penilaian KKS berhasil disimpan!',
        data: { penilaian_id: penilaianId }
      });
    } catch (err) {
      console.error('KKS savePenilaian error:', err);
      res.status(500).json({ success: false, message: 'Gagal menyimpan penilaian KKS', error: err.message });
    }
  },

  // 6. Upload Bukti Dukung (File atau Link) - Auto-Sync Perpustakaan SAMP & Auto-Tagging Tematik KKS
  uploadBuktiDukung: (req, res) => {
    upload(req, res, async (err) => {
      if (err) {
        return res.status(400).json({ success: false, message: err.message });
      }

      try {
        const { penilaian_id, tipe_sumber, url_external, nama_berkas, keterangan, tahun_dokumen, tahun_dokumen_list } = req.body;
        const user = req.user || {};
        const fallbackTahun = parseInt(tahun_dokumen, 10) || 2025;

        let targetYears = [];
        if (tahun_dokumen_list) {
          try {
            const parsed = typeof tahun_dokumen_list === 'string' ? JSON.parse(tahun_dokumen_list) : tahun_dokumen_list;
            if (Array.isArray(parsed)) {
              targetYears = parsed.map(y => parseInt(y, 10)).filter(y => !isNaN(y));
            }
          } catch (e) {
            targetYears = String(tahun_dokumen_list).split(',').map(y => parseInt(y.trim(), 10)).filter(y => !isNaN(y));
          }
        }
        targetYears = Array.from(new Set(targetYears));
        if (targetYears.length === 0) {
          targetYears = [fallbackTahun];
        }

        if (!penilaian_id) {
          return res.status(400).json({ success: false, message: 'Penilaian ID wajib disertakan!' });
        }

        let filePath = null;
        let ukuranFile = null;
        let ekstensi = null;
        let finalNama = nama_berkas;
        let hashHex = null;
        let docId = null;

        if (req.file) {
          filePath = '/uploads/' + req.file.filename;
          ukuranFile = req.file.size;
          ekstensi = 'pdf';
          if (!finalNama) finalNama = req.file.originalname;

          const absolutePath = path.join(__dirname, '../../../../uploads/', req.file.filename);
          const fileBuffer = fs.readFileSync(absolutePath);
          hashHex = crypto.createHash('md5').update(fileBuffer).digest('hex');

          const kksTematikId = await getKksTematikId();

          // Cek apakah file sudah pernah diunggah di tabel dokumen_upload dalam 1 instansi yang sama
          const userInstansiId = user.instansi_id || null;
          let dupQuery = `
            SELECT d.id, d.nama_file, d.path
            FROM dokumen_upload d
            LEFT JOIN users u ON d.uploaded_by = u.id
            LEFT JOIN profil_pegawai pp ON u.profil_pegawai_id = pp.id
            WHERE d.hash = ? AND d.is_deleted = 0
          `;
          const dupParams = [hashHex];
          if (userInstansiId) {
            dupQuery += ' AND pp.instansi_id = ?';
            dupParams.push(userInstansiId);
          } else {
            dupQuery += ' AND d.uploaded_by = ?';
            dupParams.push(user.id || 0);
          }
          dupQuery += ' LIMIT 1';

          const [duplicatePerpus] = await pool.query(dupQuery, dupParams);

          if (duplicatePerpus.length > 0) {
            if (fs.existsSync(absolutePath)) {
              try { fs.unlinkSync(absolutePath); } catch (e) { /* ignore */ }
            }
            return res.status(409).json({
              success: false,
              isDuplicate: true,
              message: `File ini sudah pernah diunggah di Perpustakaan dengan nama "${duplicatePerpus[0].nama_file}". Silakan pilih melalui tombol Perpustakaan (ikon folder).`
            });
          } else {
            // Berkas baru: Daftarkan otomatis ke dokumen_upload (Perpustakaan SAMP)
            const [insDoc] = await pool.query(`
              INSERT INTO dokumen_upload (
                nama_file, nama_asli_unggah, path, ukuran, hash, jenis_dokumen_id, uploaded_by, is_private
              ) VALUES (?, ?, ?, ?, ?, 9, ?, 0)
            `, [
              finalNama,
              req.file.originalname,
              filePath,
              ukuranFile,
              hashHex,
              user.id || null
            ]);
            docId = insDoc.insertId;

            // Catat history perpustakaan
            try {
              await pool.query(
                'INSERT INTO dokumen_edit_history (dokumen_id, user_id, aksi, keterangan) VALUES (?, ?, ?, ?)',
                [docId, user.id || null, 'upload', 'File diunggah via Instrumen Penilaian KKS']
              );
            } catch (hErr) { /* ignore */ }

            // Auto-tagging ke Ruang Tematik KKS
            await pool.query(
              'INSERT IGNORE INTO dokumen_tematik (dokumen_id, tematik_id, kegiatan_id) VALUES (?, ?, 0)',
              [docId, kksTematikId]
            );
          }

        } else if (tipe_sumber === 'link_url') {
          if (!url_external) {
            return res.status(400).json({ success: false, message: 'URL/Link tautan wajib diisi!' });
          }
          if (!finalNama) finalNama = 'Tautan Aplikasi Eksternal';
        } else {
          return res.status(400).json({ success: false, message: 'Harap lampirkan file PDF atau tautan link!' });
        }

        const insertedIds = [];
        const insertedYears = [];
        const finalTipe = tipe_sumber || (req.file ? 'file_upload' : 'link_url');

        for (const yr of targetYears) {
          if (req.file) {
            const [duplicateKks] = await pool.query(
              'SELECT id FROM kks_bukti_dukung WHERE penilaian_id = ? AND tahun_dokumen = ? AND (hash = ? OR (dokumen_id IS NOT NULL AND dokumen_id = ?)) LIMIT 1',
              [penilaian_id, yr, hashHex, docId]
            );
            if (duplicateKks.length > 0) {
              continue;
            }
          }

          const [result] = await pool.query(`
            INSERT INTO kks_bukti_dukung (
              penilaian_id, tipe_sumber, tahun_dokumen, nama_berkas, file_path,
              url_external, ukuran_file, ekstensi, hash, dokumen_id, keterangan, uploaded_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            penilaian_id,
            finalTipe,
            yr,
            finalNama,
            filePath,
            url_external || null,
            ukuranFile,
            ekstensi,
            hashHex,
            docId,
            keterangan || null,
            user.id || null
          ]);

          insertedIds.push(result.insertId);
          insertedYears.push(yr);
        }

        if (insertedIds.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Dokumen ini sudah terlampir pada indikator dan tahun evaluasi yang dipilih.'
          });
        }

        res.status(200).json({
          success: true,
          message: 'Bukti dukung berhasil disimpan dan disinkronkan ke Ruang Tematik KKS SAMP!',
          data: {
            id: insertedIds[0],
            penilaian_id,
            tahun_dokumen: insertedYears[0],
            years: insertedYears,
            nama_berkas: finalNama,
            file_path: filePath,
            dokumen_id: docId,
            url_external,
            hash: hashHex
          }
        });
      } catch (uploadErr) {
        console.error('KKS uploadBuktiDukung error:', uploadErr);
        res.status(500).json({ success: false, message: 'Gagal mengunggah bukti dukung', error: uploadErr.message });
      }
    });
  },

  // 6b. Ambil Daftar Dokumen Perpustakaan SAMP (Filter KKS atau Semua)
  getPustakaKks: async (req, res) => {
    try {
      const search = req.query.search ? req.query.search.trim() : '';
      const filter = req.query.filter || 'kks'; // 'kks' | 'all'
      const page = Math.max(1, parseInt(req.query.page || 1, 10));
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || 20, 10)));
      const offset = (page - 1) * limit;

      const user = req.user || {};
      const isSuperAdmin = user.tipe_user_id === 1;
      const userInstansiId = user.instansi_id || null;

      const kksTematikId = await getKksTematikId();
      let whereClauses = ['d.is_deleted = 0'];
      const params = [];

      if (!isSuperAdmin) {
        whereClauses.push('(pp.instansi_id = ? OR d.uploaded_by = ?)');
        params.push(userInstansiId, user.id || 0);
      }

      if (filter === 'kks') {
        whereClauses.push('EXISTS (SELECT 1 FROM dokumen_tematik dt_kks WHERE dt_kks.dokumen_id = d.id AND dt_kks.tematik_id = ?)');
        params.push(kksTematikId);
      }

      if (search) {
        whereClauses.push('(d.nama_file LIKE ? OR d.nama_asli_unggah LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }

      const whereStr = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

      // Hitung total
      const [countRows] = await pool.query(`
        SELECT COUNT(DISTINCT d.id) AS total
        FROM dokumen_upload d
        LEFT JOIN users u ON d.uploaded_by = u.id
        LEFT JOIN profil_pegawai pp ON u.profil_pegawai_id = pp.id
        ${whereStr}
      `, params);
      const total = countRows[0]?.total || 0;

      // Ambil rows dokumen
      const [rows] = await pool.query(`
        SELECT 
          d.id,
          d.nama_file,
          d.nama_asli_unggah,
          d.path,
          d.ukuran,
          d.hash,
          d.uploaded_at,
          d.uploaded_by,
          COALESCE(pp.nama_lengkap, u.username, 'Sistem') AS uploader_nama,
          EXISTS (
            SELECT 1 FROM dokumen_tematik dt_kks 
            WHERE dt_kks.dokumen_id = d.id AND dt_kks.tematik_id = ?
          ) AS is_kks,
          (
            SELECT GROUP_CONCAT(DISTINCT mt.nama SEPARATOR ', ')
            FROM dokumen_tematik dt
            JOIN master_tematik mt ON mt.id = dt.tematik_id
            WHERE dt.dokumen_id = d.id
          ) AS tematik_names
        FROM dokumen_upload d
        LEFT JOIN users u ON u.id = d.uploaded_by
        LEFT JOIN profil_pegawai pp ON pp.id = u.profil_pegawai_id
        ${whereStr}
        ORDER BY d.uploaded_at DESC
        LIMIT ? OFFSET ?
      `, [kksTematikId, ...params, limit, offset]);

      res.status(200).json({
        success: true,
        data: rows,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      });
    } catch (err) {
      console.error('KKS getPustakaKks error:', err);
      res.status(500).json({ success: false, message: 'Gagal memuat dokumen perpustakaan', error: err.message });
    }
  },

  // 6c. Tautkan Dokumen Perpustakaan SAMP ke Bukti Dukung Indikator KKS
  linkLibraryDoc: async (req, res) => {
    try {
      const { penilaian_id, dokumen_id, tahun_dokumen, keterangan } = req.body;
      const user = req.user || {};
      const tahunDok = parseInt(tahun_dokumen, 10) || 2025;

      if (!penilaian_id || !dokumen_id) {
        return res.status(400).json({ success: false, message: 'Penilaian ID dan Dokumen ID wajib disertakan!' });
      }

      // Ambil file dari perpustakaan
      const [docRows] = await pool.query(`
        SELECT d.*, pp.instansi_id AS uploader_instansi_id
        FROM dokumen_upload d
        LEFT JOIN users u ON d.uploaded_by = u.id
        LEFT JOIN profil_pegawai pp ON u.profil_pegawai_id = pp.id
        WHERE d.id = ? AND d.is_deleted = 0
      `, [dokumen_id]);

      if (docRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Dokumen perpustakaan tidak ditemukan atau telah dihapus' });
      }

      const doc = docRows[0];
      if (user.tipe_user_id !== 1 && user.instansi_id && doc.uploader_instansi_id !== user.instansi_id) {
        return res.status(403).json({ success: false, message: 'Anda tidak memiliki akses ke dokumen dari instansi lain' });
      }

      // Auto-tagging ke Ruang Tematik KKS (ID 5)
      await pool.query(
        'INSERT IGNORE INTO dokumen_tematik (dokumen_id, tematik_id, kegiatan_id) VALUES (?, 5, 0)',
        [doc.id]
      );

      // Cek apakah sudah terlampir pada indikator & tahun ini
      const [existingBukti] = await pool.query(
        'SELECT id FROM kks_bukti_dukung WHERE penilaian_id = ? AND tahun_dokumen = ? AND (dokumen_id = ? OR hash = ? OR file_path = ?)',
        [penilaian_id, tahunDok, doc.id, doc.hash || '', doc.path]
      );

      if (existingBukti.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Dokumen ini sudah terlampir sebagai bukti dukung pada indikator ini.'
        });
      }

      // Tautkan ke kks_bukti_dukung
      const [ins] = await pool.query(`
        INSERT INTO kks_bukti_dukung (
          penilaian_id, tipe_sumber, tahun_dokumen, nama_berkas, file_path,
          ukuran_file, ekstensi, hash, dokumen_id, keterangan, uploaded_by
        ) VALUES (?, 'file_upload', ?, ?, ?, ?, 'pdf', ?, ?, ?, ?)
      `, [
        penilaian_id,
        tahunDok,
        doc.nama_file,
        doc.path,
        doc.ukuran,
        doc.hash,
        doc.id,
        keterangan || null,
        user.id || null
      ]);

      res.status(200).json({
        success: true,
        message: 'Dokumen perpustakaan berhasil ditautkan sebagai bukti dukung KKS!',
        data: {
          id: ins.insertId,
          penilaian_id,
          dokumen_id: doc.id,
          nama_berkas: doc.nama_file,
          file_path: doc.path,
          tahun_dokumen: tahunDok
        }
      });
    } catch (err) {
      console.error('KKS linkLibraryDoc error:', err);
      res.status(500).json({ success: false, message: 'Gagal menautkan dokumen perpustakaan', error: err.message });
    }
  },

  // 7. Hapus Bukti Dukung
  deleteBuktiDukung: async (req, res) => {
    try {
      const { id } = req.params;
      const [rows] = await pool.query('SELECT * FROM kks_bukti_dukung WHERE id = ?', [id]);
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Bukti dukung tidak ditemukan' });
      }

      await pool.query('DELETE FROM kks_bukti_dukung WHERE id = ?', [id]);
      res.status(200).json({ success: true, message: 'Bukti dukung berhasil dihapus' });
    } catch (err) {
      console.error('KKS deleteBuktiDukung error:', err);
      res.status(500).json({ success: false, message: 'Gagal menghapus bukti dukung', error: err.message });
    }
  },

  // 8. Verifikasi Penilaian (Tim Pembina / Bapperida)
  saveVerifikasi: async (req, res) => {
    try {
      const { penilaian_id, skor_verifikasi, status_verifikasi, catatan_rekomendasi } = req.body;
      const user = req.user || {};

      if (!penilaian_id) {
        return res.status(400).json({ success: false, message: 'Penilaian ID wajib diisi!' });
      }

      const [existing] = await pool.query('SELECT id FROM kks_verifikasi WHERE penilaian_id = ?', [penilaian_id]);

      if (existing.length > 0) {
        await pool.query(`
          UPDATE kks_verifikasi
          SET skor_verifikasi = ?, status_verifikasi = ?, catatan_rekomendasi = ?, verifikator_id = ?, verified_at = NOW()
          WHERE penilaian_id = ?
        `, [skor_verifikasi, status_verifikasi || 'disetujui', catatan_rekomendasi || null, user.id || null, penilaian_id]);
      } else {
        await pool.query(`
          INSERT INTO kks_verifikasi (penilaian_id, skor_verifikasi, status_verifikasi, catatan_rekomendasi, verifikator_id, verified_at)
          VALUES (?, ?, ?, ?, ?, NOW())
        `, [penilaian_id, skor_verifikasi, status_verifikasi || 'disetujui', catatan_rekomendasi || null, user.id || null]);
      }

      res.status(200).json({ success: true, message: 'Hasil verifikasi berhasil disimpan!' });
    } catch (err) {
      console.error('KKS saveVerifikasi error:', err);
      res.status(500).json({ success: false, message: 'Gagal menyimpan verifikasi', error: err.message });
    }
  },

  // 9. Kelola Periode Tahun
  getPeriodeList: async (req, res) => {
    try {
      const [rows] = await pool.query('SELECT * FROM kks_periode ORDER BY tahun DESC');
      res.status(200).json({ success: true, data: rows });
    } catch (err) {
      console.error('KKS getPeriodeList error:', err);
      res.status(500).json({ success: false, message: 'Gagal memuat periode', error: err.message });
    }
  },

  // 10. Fitur Kloning Master Instrumen ke Tahun Baru (Copy dari Tahun Sebelumnya)
  cloneYear: async (req, res) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const { tahun_asal, tahun_tujuan, nama_periode } = req.body;
      if (!tahun_asal || !tahun_tujuan) {
        return res.status(400).json({ success: false, message: 'Tahun asal dan target wajib ditentukan!' });
      }

      if (Number(tahun_asal) === Number(tahun_tujuan)) {
        return res.status(400).json({ success: false, message: 'Tahun tujuan harus berbeda dari tahun asal!' });
      }

      // 1. Buat periode tahun target
      await connection.query(`
        INSERT INTO kks_periode (tahun, nama_periode, status, target_predikat, keterangan)
        VALUES (?, ?, 'draft', 'Swasti Saba Wistara', ?)
        ON DUPLICATE KEY UPDATE nama_periode = VALUES(nama_periode)
      `, [tahun_tujuan, nama_periode || `Penilaian KKS Tahun ${tahun_tujuan}`, `Disalin dari instrumen tahun ${tahun_asal}`]);

      // 2. Ambil seluruh tatanan dari tahun asal
      const [tatananAsal] = await connection.query(
        'SELECT * FROM kks_tatanan WHERE tahun = ?',
        [tahun_asal]
      );

      if (tatananAsal.length === 0) {
        await connection.rollback();
        return res.status(404).json({ success: false, message: `Tidak ada data tatanan pada tahun ${tahun_asal}` });
      }

      // Hapus data instrumen target jika sudah pernah ada
      await connection.query('DELETE FROM kks_tatanan WHERE tahun = ?', [tahun_tujuan]);

      const tatananIdMap = {}; // old_id -> new_id

      for (const t of tatananAsal) {
        const [insT] = await connection.query(`
          INSERT INTO kks_tatanan (tahun, nomor_tatanan, kode_tatanan, nama_tatanan, deskripsi, bobot, icon, warna_tema, urutan)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [tahun_tujuan, t.nomor_tatanan, t.kode_tatanan, t.nama_tatanan, t.deskripsi, t.bobot, t.icon, t.warna_tema, t.urutan]);
        tatananIdMap[t.id] = insT.insertId;
      }

      // 3. Ambil seluruh indikator dari tahun asal
      const [indAsal] = await connection.query(
        'SELECT * FROM kks_indikator WHERE tahun = ?',
        [tahun_asal]
      );

      let totalClonedInd = 0;
      let totalClonedKriteria = 0;

      for (const ind of indAsal) {
        const newTatananId = tatananIdMap[ind.tatanan_id];
        if (!newTatananId) continue;

        const [insInd] = await connection.query(`
          INSERT INTO kks_indikator (
            tahun, tatanan_id, nomor_indikator, nama_indikator,
            definisi_operasional, sumber_data, bukti_dukung_dibutuhkan,
            instansi_pengampu_id, instansi_pengampu_nama, crosscutting_instansi_ids,
            catatan_khusus, urutan
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          tahun_tujuan, newTatananId, ind.nomor_indikator, ind.nama_indikator,
          ind.definisi_operasional, ind.sumber_data, ind.bukti_dukung_dibutuhkan,
          ind.instansi_pengampu_id, ind.instansi_pengampu_nama, ind.crosscutting_instansi_ids,
          ind.catatan_khusus, ind.urutan
        ]);

        const newIndikatorId = insInd.insertId;
        totalClonedInd++;

        // Salin kriteria skala
        const [kriteriaAsal] = await connection.query(
          'SELECT * FROM kks_kriteria_skala WHERE indikator_id = ?',
          [ind.id]
        );

        for (const k of kriteriaAsal) {
          await connection.query(`
            INSERT INTO kks_kriteria_skala (indikator_id, skor, kriteria, urutan)
            VALUES (?, ?, ?, ?)
          `, [newIndikatorId, k.skor, k.kriteria, k.urutan]);
          totalClonedKriteria++;
        }
      }

      await connection.commit();
      res.status(200).json({
        success: true,
        message: `Berhasil menyalin ${totalClonedInd} indikator dan ${totalClonedKriteria} butir kriteria dari tahun ${tahun_asal} ke ${tahun_tujuan}!`,
        data: { tahun_tujuan, totalIndikator: totalClonedInd }
      });
    } catch (err) {
      await connection.rollback();
      console.error('KKS cloneYear error:', err);
      res.status(500).json({ success: false, message: 'Gagal menduplikasi instrumen tahun', error: err.message });
    } finally {
      connection.release();
    }
  },

  // 11. Superadmin Update Master Indikator
  updateIndikator: async (req, res) => {
    try {
      const { id } = req.params;
      const {
        nomor_indikator,
        nama_indikator, definisi_operasional, sumber_data,
        bukti_dukung_dibutuhkan, instansi_pengampu_id, instansi_pengampu_nama,
        crosscutting_instansi_ids, catatan_khusus, kriteria_skala
      } = req.body;

      await pool.query(`
        UPDATE kks_indikator
        SET nomor_indikator = COALESCE(?, nomor_indikator),
            nama_indikator = ?, definisi_operasional = ?, sumber_data = ?,
            bukti_dukung_dibutuhkan = ?, instansi_pengampu_id = ?, instansi_pengampu_nama = ?,
            crosscutting_instansi_ids = ?, catatan_khusus = ?
        WHERE id = ?
      `, [
        nomor_indikator || null,
        nama_indikator, definisi_operasional, sumber_data,
        bukti_dukung_dibutuhkan, instansi_pengampu_id || null, instansi_pengampu_nama || null,
        crosscutting_instansi_ids || null, catatan_khusus || null, id
      ]);

      if (Array.isArray(kriteria_skala)) {
        await pool.query('DELETE FROM kks_kriteria_skala WHERE indikator_id = ?', [id]);
        for (let idx = 0; idx < kriteria_skala.length; idx++) {
          const k = kriteria_skala[idx];
          if (k && k.skor !== undefined && k.kriteria && k.kriteria.trim()) {
            await pool.query(
              'INSERT INTO kks_kriteria_skala (indikator_id, skor, kriteria, urutan) VALUES (?, ?, ?, ?)',
              [id, parseInt(k.skor, 10), k.kriteria.trim(), idx + 1]
            );
          }
        }
      }

      res.status(200).json({ success: true, message: 'Indikator dan panduan skala berhasil diperbarui!' });
    } catch (err) {
      console.error('KKS updateIndikator error:', err);
      res.status(500).json({ success: false, message: 'Gagal memperbarui indikator', error: err.message });
    }
  },

  // 12. Superadmin Tambah Indikator Baru
  createIndikator: async (req, res) => {
    try {
      const {
        tahun, tatanan_id, nomor_indikator, nama_indikator,
        definisi_operasional, sumber_data, bukti_dukung_dibutuhkan,
        instansi_pengampu_id, instansi_pengampu_nama, crosscutting_instansi_ids
      } = req.body;

      if (!tahun || !tatanan_id || !nama_indikator) {
        return res.status(400).json({ success: false, message: 'Tahun, Tatanan, dan Nama Indikator wajib diisi!' });
      }

      const [ins] = await pool.query(`
        INSERT INTO kks_indikator (
          tahun, tatanan_id, nomor_indikator, nama_indikator,
          definisi_operasional, sumber_data, bukti_dukung_dibutuhkan,
          instansi_pengampu_id, instansi_pengampu_nama, crosscutting_instansi_ids, urutan
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 99)
      `, [
        tahun, tatanan_id, nomor_indikator || '+', nama_indikator,
        definisi_operasional || null, sumber_data || null, bukti_dukung_dibutuhkan || null,
        instansi_pengampu_id || null, instansi_pengampu_nama || null,
        crosscutting_instansi_ids || null
      ]);

      const newId = ins.insertId;
      await pool.query(`
        INSERT INTO kks_kriteria_skala (indikator_id, skor, kriteria, urutan)
        VALUES 
          (?, 100, 'Memenuhi seluruh standar kriteria dan melampirkan bukti lengkap', 1),
          (?, 50, 'Memenuhi sebagian standar kriteria atau bukti belum lengkap', 2),
          (?, 0, 'Tidak memenuhi standar kriteria atau tidak melampirkan bukti', 3)
      `, [newId, newId, newId]);

      res.status(200).json({ success: true, message: 'Indikator baru berhasil ditambahkan!', data: { id: newId } });
    } catch (err) {
      console.error('KKS createIndikator error:', err);
      res.status(500).json({ success: false, message: 'Gagal membuat indikator baru', error: err.message });
    }
  },

  // 13. Superadmin Hapus Indikator
  deleteIndikator: async (req, res) => {
    try {
      const { id } = req.params;
      await pool.query('DELETE FROM kks_indikator WHERE id = ?', [id]);
      res.status(200).json({ success: true, message: 'Indikator berhasil dihapus' });
    } catch (err) {
      console.error('KKS deleteIndikator error:', err);
      res.status(500).json({ success: false, message: 'Gagal menghapus indikator', error: err.message });
    }
  },

  // 14. Superadmin Tambah Tatanan Baru
  createTatanan: async (req, res) => {
    try {
      const { tahun, nomor_tatanan, kode_tatanan, nama_tatanan, deskripsi, bobot, icon, warna_tema, urutan } = req.body;
      if (!tahun || nomor_tatanan === undefined || !nama_tatanan) {
        return res.status(400).json({ success: false, message: 'Tahun, nomor tatanan, dan nama tatanan wajib diisi!' });
      }
      const kode = kode_tatanan || `tatanan_${nomor_tatanan}`;
      const [ins] = await pool.query(`
        INSERT INTO kks_tatanan (tahun, nomor_tatanan, kode_tatanan, nama_tatanan, deskripsi, bobot, icon, warna_tema, urutan)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        tahun,
        nomor_tatanan,
        kode,
        nama_tatanan,
        deskripsi || null,
        bobot || 0,
        icon || 'Layers',
        warna_tema || 'emerald',
        urutan || nomor_tatanan
      ]);
      res.status(200).json({ success: true, message: 'Tatanan baru berhasil ditambahkan!', data: { id: ins.insertId } });
    } catch (err) {
      console.error('KKS createTatanan error:', err);
      res.status(500).json({ success: false, message: 'Gagal membuat tatanan baru', error: err.message });
    }
  },

  // 15. Superadmin Ubah Tatanan
  updateTatanan: async (req, res) => {
    try {
      const { id } = req.params;
      const { nomor_tatanan, nama_tatanan, deskripsi, bobot, icon, warna_tema, urutan } = req.body;
      await pool.query(`
        UPDATE kks_tatanan
        SET nomor_tatanan = COALESCE(?, nomor_tatanan),
            nama_tatanan = COALESCE(?, nama_tatanan),
            deskripsi = ?,
            bobot = COALESCE(?, bobot),
            icon = COALESCE(?, icon),
            warna_tema = COALESCE(?, warna_tema),
            urutan = COALESCE(?, urutan)
        WHERE id = ?
      `, [nomor_tatanan, nama_tatanan, deskripsi || null, bobot, icon, warna_tema, urutan, id]);
      res.status(200).json({ success: true, message: 'Tatanan berhasil diperbarui!' });
    } catch (err) {
      console.error('KKS updateTatanan error:', err);
      res.status(500).json({ success: false, message: 'Gagal memperbarui tatanan', error: err.message });
    }
  },

  // 16. Superadmin Hapus Tatanan
  deleteTatanan: async (req, res) => {
    try {
      const { id } = req.params;
      const [inds] = await pool.query('SELECT COUNT(*) as cnt FROM kks_indikator WHERE tatanan_id = ?', [id]);
      if (inds[0].cnt > 0) {
        return res.status(400).json({
          success: false,
          message: `Tidak dapat menghapus tatanan ini karena masih memiliki ${inds[0].cnt} indikator. Harap hapus atau pindahkan indikatornya terlebih dahulu.`
        });
      }
      await pool.query('DELETE FROM kks_tatanan WHERE id = ?', [id]);
      res.status(200).json({ success: true, message: 'Tatanan berhasil dihapus' });
    } catch (err) {
      console.error('KKS deleteTatanan error:', err);
      res.status(500).json({ success: false, message: 'Gagal menghapus tatanan', error: err.message });
    }
  },

  // 17. Sinkronisasi Paksa Data Master (Tatanan & Indikator Seed)
  syncMasterData: async (req, res) => {
    try {
      await ensureKksTables();
      const [tatanans] = await pool.query('SELECT COUNT(*) as total FROM kks_tatanan WHERE tahun = 2026');
      const [indicators] = await pool.query('SELECT COUNT(*) as total FROM kks_indikator WHERE tahun = 2026');
      res.status(200).json({
        success: true,
        message: 'Master KKS synchronized successfully',
        data: {
          tatananCount: tatanans[0]?.total || 0,
          indikatorCount: indicators[0]?.total || 0
        }
      });
    } catch (err) {
      console.error('KKS syncMasterData error:', err);
      res.status(500).json({ success: false, message: 'Gagal sinkronisasi data master KKS', error: err.message });
    }
  },

  // 18. Profil Dinas User yang Login (Nama Dinas, PIC, Indikator & Tingkat Keterisian)
  getOpdProfile: async (req, res) => {
    try {
      await ensureKksTables();
      const user = req.user || {};
      const isBapperidaOrAdmin = user.tipe_user_id === 1 || user.instansi_id === 2;
      const requestedInstansiId = req.query.instansi_id ? parseInt(req.query.instansi_id, 10) : null;
      const instansiId = (isBapperidaOrAdmin && requestedInstansiId) ? requestedInstansiId : user.instansi_id;
      const tahun = parseInt(req.query.tahun || 2026, 10);

      if (!instansiId) {
        return res.status(400).json({
          success: false,
          message: 'Akun Anda belum terhubung ke instansi/dinas tertentu.'
        });
      }

      // 1. Data Instansi / Dinas
      const [instRows] = await pool.query(
        'SELECT id, instansi, singkatan FROM master_instansi_daerah WHERE id = ? LIMIT 1',
        [instansiId]
      );
      if (instRows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Data instansi/dinas tidak ditemukan.'
        });
      }
      const instansi = instRows[0];

      // 2. Daftar PIC KKS (dari tabel penugasan tematik kode_program = 'KKS')
      const [picRows] = await pool.query(`
        SELECT
          ppt.id AS penugasan_id,
          pp.id,
          ppt.peran,
          ppt.kode_program,
          COALESCE(
            NULLIF(TRIM(pp.nama_lengkap), ''),
            CONCAT(
              IF(pp.gelar_depan IS NOT NULL AND pp.gelar_depan != '', CONCAT(pp.gelar_depan, ' '), ''),
              pp.nama,
              IF(pp.gelar_belakang IS NOT NULL AND pp.gelar_belakang != '', CONCAT(', ', pp.gelar_belakang), '')
            )
          ) AS nama_lengkap,
          pp.nip,
          pp.email,
          pp.no_hp,
          j.jabatan AS jabatan_nama,
          b.nama_bidang AS bidang_nama,
          b.singkatan AS bidang_singkatan,
          u.username,
          pp.tipe_user_id
        FROM pegawai_penugasan_tematik ppt
        JOIN profil_pegawai pp ON pp.id = ppt.profil_pegawai_id
        LEFT JOIN master_jabatan j ON pp.jabatan_id = j.id
        LEFT JOIN master_bidang_instansi b ON pp.bidang_id = b.id
        LEFT JOIN users u ON u.profil_pegawai_id = pp.id
        WHERE ppt.instansi_id = ?
          AND ppt.kode_program = 'KKS'
          AND ppt.is_active = 1
          AND (pp.is_active IS NULL OR pp.is_active = 1)
        ORDER BY FIELD(ppt.peran, 'Koordinator', 'PIC', 'Operator', 'Tim Teknis') ASC, nama_lengkap ASC
      `, [instansiId]);

      // 3. Daftar Indikator yang Diampu (Pengampu Utama + Crosscutting) & Keterisian pada Periode Terpilih
      const [indRows] = await pool.query(`
        SELECT
          i.id,
          i.tahun,
          i.tatanan_id,
          t.nomor_tatanan,
          t.nama_tatanan,
          i.nomor_indikator,
          i.nama_indikator,
          i.instansi_pengampu_id,
          i.crosscutting_instansi_ids,
          CASE WHEN i.instansi_pengampu_id = ? THEN 1 ELSE 0 END AS is_pengampu_utama,
          pm.id AS penilaian_id,
          pm.skor_provinsi,
          pm.skor_nasional,
          pm.skor_mandiri,
          pm.catatan,
          COUNT(DISTINCT bd.id) AS total_bukti,
          COUNT(DISTINCT CASE WHEN COALESCE(bd.tahun_dokumen, 2025) = 2025 THEN bd.id END) AS total_bukti_2025,
          COUNT(DISTINCT CASE WHEN bd.tahun_dokumen = 2026 THEN bd.id END) AS total_bukti_2026
        FROM kks_indikator i
        JOIN kks_tatanan t ON t.id = i.tatanan_id
        LEFT JOIN kks_penilaian_mandiri pm ON pm.indikator_id = i.id AND pm.tahun = i.tahun
        LEFT JOIN kks_bukti_dukung bd ON bd.penilaian_id = pm.id
        WHERE i.tahun = ?
          AND (
            i.instansi_pengampu_id = ?
            OR FIND_IN_SET(?, REPLACE(COALESCE(i.crosscutting_instansi_ids, ''), ' ', '')) > 0
          )
        GROUP BY
          i.id, i.tahun, i.tatanan_id, t.nomor_tatanan, t.nama_tatanan, t.urutan,
          i.nomor_indikator, i.nama_indikator, i.instansi_pengampu_id, i.crosscutting_instansi_ids, i.urutan,
          pm.id, pm.skor_provinsi, pm.skor_nasional, pm.skor_mandiri, pm.catatan
        ORDER BY t.urutan ASC, t.nomor_tatanan ASC, CAST(i.nomor_indikator AS UNSIGNED) ASC, i.urutan ASC
      `, [instansiId, tahun, instansiId, String(instansiId)]);

      const totalIndikator = indRows.length;
      const totalPengampuUtama = indRows.filter(r => Number(r.is_pengampu_utama) === 1).length;
      const totalCrosscutting = totalIndikator - totalPengampuUtama;
      const totalTerisiBerkas = indRows.filter(r => Number(r.total_bukti) > 0).length;
      const totalBukti = indRows.reduce((sum, r) => sum + Number(r.total_bukti || 0), 0);
      const totalBukti2025 = indRows.reduce((sum, r) => sum + Number(r.total_bukti_2025 || 0), 0);
      const totalBukti2026 = indRows.reduce((sum, r) => sum + Number(r.total_bukti_2026 || 0), 0);
      const persentaseKeterisian = totalIndikator > 0 ? Math.round((totalTerisiBerkas / totalIndikator) * 100) : 0;

      const avgSkorRaw = totalIndikator > 0
        ? indRows.reduce((sum, r) => sum + Number(r.skor_nasional ?? 0), 0) / totalIndikator
        : 0;
      const avgSkor = Math.round(avgSkorRaw * 10) / 10;

      res.status(200).json({
        success: true,
        data: {
          instansi: {
            id: instansi.id,
            nama: instansi.instansi,
            singkatan: instansi.singkatan || instansi.instansi
          },
          tahun,
          can_manage_pic: isBapperidaOrAdmin,
          pics: picRows,
          summary: {
            total_indikator: totalIndikator,
            total_pengampu_utama: totalPengampuUtama,
            total_crosscutting: totalCrosscutting,
            total_terisi_berkas: totalTerisiBerkas,
            persentase_keterisian: persentaseKeterisian,
            total_bukti: totalBukti,
            total_bukti_2025: totalBukti2025,
            total_bukti_2026: totalBukti2026,
            avg_skor: avgSkor
          },
          indikator: indRows
        }
      });
    } catch (err) {
      console.error('KKS getOpdProfile error:', err);
      res.status(500).json({ success: false, message: 'Gagal memuat profil dinas', error: err.message });
    }
  },

  // 19. Laporan Keterisian (Semua / Per Tatanan / Per Dinas)
  getLaporanKeterisian: async (req, res) => {
    try {
      await ensureKksTables();
      const user = req.user || {};
      const isBapperidaOrAdmin = user.tipe_user_id === 1 || user.instansi_id === 2;
      const tahun = parseInt(req.query.tahun || 2026, 10);
      const tatananId = req.query.tatanan_id ? parseInt(req.query.tatanan_id, 10) : null;
      const reqInstansiId = req.query.instansi_id ? parseInt(req.query.instansi_id, 10) : null;
      const scopedInstansiId = isBapperidaOrAdmin ? reqInstansiId : (user.instansi_id || -1);

      const data = await buildLaporanKeterisianData({
        tahun,
        tatananId,
        instansiId: scopedInstansiId
      });

      res.status(200).json({
        success: true,
        data: {
          tahun,
          scoped_instansi_id: scopedInstansiId,
          ...data
        }
      });
    } catch (err) {
      console.error('KKS getLaporanKeterisian error:', err);
      res.status(500).json({ success: false, message: 'Gagal memuat laporan keterisian', error: err.message });
    }
  },

  // 20. Export Excel Laporan Keterisian (.xlsx) dengan styling rapi & modern (ExcelJS)
  exportLaporanKeterisian: async (req, res) => {
    try {
      await ensureKksTables();
      const user = req.user || {};
      const isBapperidaOrAdmin = user.tipe_user_id === 1 || user.instansi_id === 2;
      const tahun = parseInt(req.query.tahun || 2026, 10);
      const mode = String(req.query.mode || 'all');
      const tatananId = req.query.tatanan_id ? parseInt(req.query.tatanan_id, 10) : null;
      const reqInstansiId = req.query.instansi_id ? parseInt(req.query.instansi_id, 10) : null;
      const scopedInstansiId = isBapperidaOrAdmin ? reqInstansiId : (user.instansi_id || -1);

      const data = await buildLaporanKeterisianData({
        tahun,
        tatananId,
        instansiId: scopedInstansiId
      });

      const docYear1 = tahun - 1;
      const docYear2 = tahun;
      const labelTahun = tahun === 2026 ? 2027 : tahun;
      const printedDate = new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      });

      const wb = new ExcelJS.Workbook();
      wb.creator = 'SAMP - Sistem Kabupaten Kota Sehat';
      wb.created = new Date();

      const buildStyledSheet = (sheetName, subtitleText, columns, rows) => {
        const ws = wb.addWorksheet(sheetName, {
          views: [{ state: 'frozen', ySplit: 4 }]
        });

        const colCount = columns.length;
        const lastColLetter = ws.getColumn(colCount).letter;

        // Row 1: Title Banner
        ws.mergeCells(`A1:${lastColLetter}1`);
        const titleCell = ws.getCell('A1');
        titleCell.value = 'LAPORAN KETERISIAN BUKTI DUKUNG KABUPATEN KOTA SEHAT (KKS)';
        titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF065F46' } };
        titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
        titleCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
        ws.getRow(1).height = 28;

        // Row 2: Subtitle
        ws.mergeCells(`A2:${lastColLetter}2`);
        const subCell = ws.getCell('A2');
        subCell.value = `${subtitleText}  •  Periode Penilaian ${labelTahun}  •  Dicetak ${printedDate}`;
        subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
        subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        subCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
        ws.getRow(2).height = 20;

        // Row 3: Spacer
        ws.getRow(3).height = 8;

        // Column widths & properties
        columns.forEach((col, i) => {
          const excelCol = ws.getColumn(i + 1);
          excelCol.width = col.width;
        });

        // Row 4: Table Header
        const headerRow = ws.getRow(4);
        headerRow.height = 28;
        columns.forEach((col, i) => {
          const cell = headerRow.getCell(i + 1);
          cell.value = col.header;
          cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
          cell.alignment = {
            horizontal: col.align || 'center',
            vertical: 'middle',
            wrapText: true
          };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FF047857' } },
            bottom: { style: 'medium', color: { argb: 'FF047857' } },
            left: { style: 'thin', color: { argb: 'FF10B981' } },
            right: { style: 'thin', color: { argb: 'FF10B981' } }
          };
        });

        ws.autoFilter = `A4:${lastColLetter}4`;

        // Data Rows
        rows.forEach((rowObj, rIdx) => {
          const excelRow = ws.getRow(5 + rIdx);
          excelRow.height = 24;
          const isEven = rIdx % 2 === 1;
          const baseFill = isEven ? 'FFF8FAFC' : 'FFFFFFFF';

          columns.forEach((col, cIdx) => {
            const cell = excelRow.getCell(cIdx + 1);
            const val = rowObj[col.key];
            cell.value = val;
            cell.font = { name: 'Calibri', size: 10.5, color: { argb: 'FF1E293B' }, bold: Boolean(col.bold) };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseFill } };
            cell.alignment = {
              horizontal: col.align || 'left',
              vertical: 'middle',
              wrapText: Boolean(col.wrap)
            };
            cell.border = {
              top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
            };

            if (col.numFmt) {
              cell.numFmt = col.numFmt;
            }

            // Conditional badge style for percentage column
            if (col.key === 'persentase_upload') {
              const pct = Number(val || 0);
              cell.font = {
                name: 'Calibri',
                size: 10.5,
                bold: true,
                color: { argb: pct >= 80 ? 'FF166534' : pct >= 50 ? 'FF92400E' : 'FF9F1239' }
              };
              cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: pct >= 80 ? 'FFDCFCE7' : pct >= 50 ? 'FFFEF3C7' : 'FFFFE4E6' }
              };
            }
          });
        });

        // Summary Total Row
        if (rows.length > 0) {
          const totalRowIdx = 5 + rows.length;
          const totalRow = ws.getRow(totalRowIdx);
          totalRow.height = 26;

          const sumInd = rows.reduce((s, r) => s + Number(r.total_indikator || 0), 0);
          const sumDiisi = rows.reduce((s, r) => s + Number(r.total_diisi || 0), 0);
          const sumB25 = rows.reduce((s, r) => s + Number(r.total_bukti_2025 || 0), 0);
          const sumB26 = rows.reduce((s, r) => s + Number(r.total_bukti_2026 || 0), 0);
          const sumBukti = rows.reduce((s, r) => s + Number(r.total_bukti || 0), 0);
          const avgPct = Math.round((rows.reduce((s, r) => s + Number(r.persentase_upload || 0), 0) / rows.length) * 10) / 10;
          const avgScore = Math.round((rows.reduce((s, r) => s + Number(r.avg_skor || 0), 0) / rows.length) * 10) / 10;

          columns.forEach((col, cIdx) => {
            const cell = totalRow.getCell(cIdx + 1);
            if (cIdx === 0) {
              cell.value = '';
            } else if (cIdx === 1) {
              cell.value = 'TOTAL / RATA-RATA';
            } else if (col.key === 'total_indikator') {
              cell.value = sumInd;
            } else if (col.key === 'total_diisi') {
              cell.value = sumDiisi;
            } else if (col.key === 'total_bukti_2025') {
              cell.value = sumB25;
            } else if (col.key === 'total_bukti_2026') {
              cell.value = sumB26;
            } else if (col.key === 'total_bukti') {
              cell.value = sumBukti;
            } else if (col.key === 'persentase_upload') {
              cell.value = avgPct;
            } else if (col.key === 'avg_skor') {
              cell.value = avgScore;
            } else {
              cell.value = '';
            }

            cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
            cell.alignment = { horizontal: col.align || 'left', vertical: 'middle' };
            cell.border = {
              top: { style: 'medium', color: { argb: 'FF059669' } },
              bottom: { style: 'medium', color: { argb: 'FF059669' } },
              left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
              right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
            };
          });
        }
      };

      const tatananCols = [
        { key: 'no', header: 'No', width: 6, align: 'center' },
        { key: 'tatanan_kode', header: 'Tatanan', width: 16, align: 'left', bold: true },
        { key: 'nama_tatanan', header: 'Nama Tatanan', width: 42, align: 'left', wrap: true },
        { key: 'total_indikator', header: 'Jml Indikator', width: 15, align: 'center', numFmt: '#,##0' },
        { key: 'total_diisi', header: 'Indikator Terisi', width: 16, align: 'center', numFmt: '#,##0' },
        { key: 'persentase_upload', header: 'Keterisian (%)', width: 15, align: 'center', numFmt: '0"%"' },
        { key: 'total_bukti_2025', header: `Berkas ${docYear1}`, width: 14, align: 'center', numFmt: '#,##0' },
        { key: 'total_bukti_2026', header: `Berkas ${docYear2}`, width: 14, align: 'center', numFmt: '#,##0' },
        { key: 'total_bukti', header: 'Total Berkas', width: 14, align: 'center', numFmt: '#,##0', bold: true },
        { key: 'avg_skor', header: 'Rata-Rata Skor', width: 16, align: 'right', numFmt: '0.0', bold: true }
      ];

      const opdCols = [
        { key: 'no', header: 'No', width: 6, align: 'center' },
        { key: 'singkatan_opd', header: 'Singkatan OPD', width: 18, align: 'left', bold: true },
        { key: 'nama_opd', header: 'Nama Perangkat Daerah (OPD)', width: 44, align: 'left', wrap: true },
        { key: 'total_indikator', header: 'Jml Indikator', width: 15, align: 'center', numFmt: '#,##0' },
        { key: 'total_diisi', header: 'Indikator Terisi', width: 16, align: 'center', numFmt: '#,##0' },
        { key: 'persentase_upload', header: 'Keterisian (%)', width: 15, align: 'center', numFmt: '0"%"' },
        { key: 'total_bukti_2025', header: `Berkas ${docYear1}`, width: 14, align: 'center', numFmt: '#,##0' },
        { key: 'total_bukti_2026', header: `Berkas ${docYear2}`, width: 14, align: 'center', numFmt: '#,##0' },
        { key: 'total_bukti', header: 'Total Berkas', width: 14, align: 'center', numFmt: '#,##0', bold: true },
        { key: 'avg_skor', header: 'Rata-Rata Skor', width: 16, align: 'right', numFmt: '0.0', bold: true }
      ];

      const matrixCols = [
        { key: 'no', header: 'No', width: 6, align: 'center' },
        { key: 'tatanan_kode', header: 'Tatanan', width: 15, align: 'left', bold: true },
        { key: 'nama_tatanan', header: 'Nama Tatanan', width: 34, align: 'left', wrap: true },
        { key: 'singkatan_opd', header: 'Singkatan OPD', width: 16, align: 'left', bold: true },
        { key: 'nama_opd', header: 'Nama Perangkat Daerah (OPD)', width: 36, align: 'left', wrap: true },
        { key: 'total_indikator', header: 'Jml Indikator', width: 14, align: 'center', numFmt: '#,##0' },
        { key: 'total_diisi', header: 'Indikator Terisi', width: 15, align: 'center', numFmt: '#,##0' },
        { key: 'persentase_upload', header: 'Keterisian (%)', width: 15, align: 'center', numFmt: '0"%"' },
        { key: 'total_bukti_2025', header: `Berkas ${docYear1}`, width: 13, align: 'center', numFmt: '#,##0' },
        { key: 'total_bukti_2026', header: `Berkas ${docYear2}`, width: 13, align: 'center', numFmt: '#,##0' },
        { key: 'total_bukti', header: 'Total Berkas', width: 14, align: 'center', numFmt: '#,##0', bold: true },
        { key: 'avg_skor', header: 'Rata-Rata Skor', width: 15, align: 'right', numFmt: '0.0', bold: true }
      ];

      const prepTatananRows = data.per_tatanan.map((r, i) => ({
        ...r,
        no: i + 1,
        tatanan_kode: r.nomor_tatanan === 0 ? 'Kelembagaan' : `Tatanan ${r.nomor_tatanan}`
      }));
      const prepOpdRows = data.per_opd.map((r, i) => ({ ...r, no: i + 1 }));
      const prepMatrixRows = data.tatanan_x_opd.map((r, i) => ({
        ...r,
        no: i + 1,
        tatanan_kode: r.nomor_tatanan === 0 ? 'Kelembagaan' : `Tatanan ${r.nomor_tatanan}`
      }));

      if (mode === 'tatanan') {
        buildStyledSheet('Per Tatanan', 'Rekapitulasi Per Tatanan', tatananCols, prepTatananRows);
      } else if (mode === 'opd') {
        buildStyledSheet('Per Dinas', 'Rekapitulasi Per Perangkat Daerah (OPD)', opdCols, prepOpdRows);
      } else {
        buildStyledSheet('Per Tatanan & Dinas', 'Rekapitulasi Per Tatanan dan Perangkat Daerah', matrixCols, prepMatrixRows);
        buildStyledSheet('Ringkasan Tatanan', 'Rekapitulasi Per Tatanan', tatananCols, prepTatananRows);
        if (!scopedInstansiId) {
          buildStyledSheet('Ringkasan Dinas', 'Rekapitulasi Per Perangkat Daerah (OPD)', opdCols, prepOpdRows);
        }
      }

      const buf = await wb.xlsx.writeBuffer();
      const filename = `Laporan_Keterisian_KKS_${labelTahun}_${mode}.xlsx`;

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(Buffer.from(buf));
    } catch (err) {
      console.error('KKS exportLaporanKeterisian error:', err);
      res.status(500).json({ success: false, message: 'Gagal mengunduh laporan Excel', error: err.message });
    }
  },

  // 21. Kelola PIC KKS (Ambil Daftar PIC & Kandidat Pegawai SAMP pada OPD)
  getOpdPicList: async (req, res) => {
    try {
      await ensureKksTables();
      const user = req.user || {};
      const isBapperidaOrAdmin = user.tipe_user_id === 1 || user.instansi_id === 2;
      const reqInstansiId = req.query.instansi_id ? parseInt(req.query.instansi_id, 10) : null;
      const instansiId = (isBapperidaOrAdmin && reqInstansiId) ? reqInstansiId : user.instansi_id;

      if (!instansiId) {
        return res.status(400).json({ success: false, message: 'Instansi ID wajib disertakan!' });
      }

      const [pics] = await pool.query(`
        SELECT
          ppt.id AS penugasan_id,
          pp.id,
          ppt.instansi_id,
          ppt.peran,
          ppt.kode_program,
          ppt.is_active,
          COALESCE(
            NULLIF(TRIM(pp.nama_lengkap), ''),
            CONCAT(
              IF(pp.gelar_depan IS NOT NULL AND pp.gelar_depan != '', CONCAT(pp.gelar_depan, ' '), ''),
              pp.nama,
              IF(pp.gelar_belakang IS NOT NULL AND pp.gelar_belakang != '', CONCAT(', ', pp.gelar_belakang), '')
            )
          ) AS nama_lengkap,
          pp.nip,
          pp.email,
          pp.no_hp,
          j.jabatan AS jabatan_nama,
          b.nama_bidang AS bidang_nama,
          b.singkatan AS bidang_singkatan,
          u.username
        FROM pegawai_penugasan_tematik ppt
        JOIN profil_pegawai pp ON pp.id = ppt.profil_pegawai_id
        LEFT JOIN master_jabatan j ON pp.jabatan_id = j.id
        LEFT JOIN master_bidang_instansi b ON pp.bidang_id = b.id
        LEFT JOIN users u ON u.profil_pegawai_id = pp.id
        WHERE ppt.instansi_id = ?
          AND ppt.kode_program = 'KKS'
          AND ppt.is_active = 1
          AND (pp.is_active IS NULL OR pp.is_active = 1)
        ORDER BY FIELD(ppt.peran, 'Koordinator', 'PIC', 'Operator', 'Tim Teknis') ASC, nama_lengkap ASC
      `, [instansiId]);

      const [candidates] = await pool.query(`
        SELECT
          pp.id,
          COALESCE(
            NULLIF(TRIM(pp.nama_lengkap), ''),
            CONCAT(
              IF(pp.gelar_depan IS NOT NULL AND pp.gelar_depan != '', CONCAT(pp.gelar_depan, ' '), ''),
              pp.nama,
              IF(pp.gelar_belakang IS NOT NULL AND pp.gelar_belakang != '', CONCAT(', ', pp.gelar_belakang), '')
            )
          ) AS nama_lengkap,
          pp.nip,
          pp.email,
          pp.no_hp,
          j.jabatan AS jabatan_nama,
          b.nama_bidang AS bidang_nama,
          u.username
        FROM profil_pegawai pp
        LEFT JOIN master_jabatan j ON pp.jabatan_id = j.id
        LEFT JOIN master_bidang_instansi b ON pp.bidang_id = b.id
        LEFT JOIN users u ON u.profil_pegawai_id = pp.id
        LEFT JOIN pegawai_penugasan_tematik ppt
          ON ppt.profil_pegawai_id = pp.id AND ppt.kode_program = 'KKS' AND ppt.is_active = 1
        WHERE pp.instansi_id = ?
          AND (pp.is_active IS NULL OR pp.is_active = 1)
          AND ppt.id IS NULL
        ORDER BY nama_lengkap ASC
      `, [instansiId]);

      res.status(200).json({
        success: true,
        data: { instansi_id: instansiId, pics, candidates }
      });
    } catch (err) {
      console.error('KKS getOpdPicList error:', err);
      res.status(500).json({ success: false, message: 'Gagal memuat daftar PIC KKS', error: err.message });
    }
  },

  // 22. Tambah PIC KKS (Pilih dari SAMP atau Daftarkan Pegawai Baru SAMP + Assign PIC KKS)
  addOpdPic: async (req, res) => {
    const conn = await pool.getConnection();
    try {
      await ensureKksTables();
      const user = req.user || {};
      const isBapperidaOrAdmin = user.tipe_user_id === 1 || user.instansi_id === 2;
      const {
        instansi_id,
        profil_pegawai_id,
        peran = 'PIC',
        create_new_user = false,
        nama_lengkap,
        nip,
        email,
        no_hp,
        username,
        password
      } = req.body;

      const targetInstansiId = isBapperidaOrAdmin && instansi_id ? parseInt(instansi_id, 10) : user.instansi_id;
      if (!targetInstansiId) {
        conn.release();
        return res.status(400).json({ success: false, message: 'Instansi/Dinas wajib dipilih!' });
      }
      if (!isBapperidaOrAdmin) {
        conn.release();
        return res.status(403).json({ success: false, message: 'Hanya user Bapperida / Superadmin yang dapat mengelola PIC KKS.' });
      }

      await conn.beginTransaction();
      let finalProfilId = profil_pegawai_id ? parseInt(profil_pegawai_id, 10) : null;

      if (create_new_user) {
        if (!nama_lengkap || !username || !password) {
          await conn.rollback();
          conn.release();
          return res.status(400).json({ success: false, message: 'Nama lengkap, username, dan password wajib diisi!' });
        }

        const cleanUsername = String(username).trim();
        const [dupUser] = await conn.query('SELECT id FROM users WHERE username = ? LIMIT 1', [cleanUsername]);
        if (dupUser.length > 0) {
          await conn.rollback();
          conn.release();
          return res.status(400).json({ success: false, message: `Username "${cleanUsername}" sudah digunakan di SAMP!` });
        }

        const hashedPassword = await bcrypt.hash(String(password), 10);
        const [insPp] = await conn.query(`
          INSERT INTO profil_pegawai (
            nama, nama_lengkap, nip, email, no_hp, instansi_id, tipe_user_id, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, 2, 1)
        `, [
          String(nama_lengkap).trim(),
          String(nama_lengkap).trim(),
          nip ? String(nip).trim() : null,
          email ? String(email).trim() : null,
          no_hp ? String(no_hp).trim() : null,
          targetInstansiId
        ]);
        finalProfilId = insPp.insertId;

        await conn.query(
          'INSERT INTO users (username, password, profil_pegawai_id) VALUES (?, ?, ?)',
          [cleanUsername, hashedPassword, finalProfilId]
        );
      } else {
        if (!finalProfilId) {
          await conn.rollback();
          conn.release();
          return res.status(400).json({ success: false, message: 'Harap pilih pegawai terlebih dahulu!' });
        }
        const [ppRows] = await conn.query(
          'SELECT id, instansi_id FROM profil_pegawai WHERE id = ? LIMIT 1',
          [finalProfilId]
        );
        if (ppRows.length === 0) {
          await conn.rollback();
          conn.release();
          return res.status(404).json({ success: false, message: 'Data pegawai tidak ditemukan di SAMP.' });
        }
      }

      await conn.query(`
        INSERT INTO pegawai_penugasan_tematik (
          profil_pegawai_id, instansi_id, kode_program, peran, is_active, assigned_by
        ) VALUES (?, ?, 'KKS', ?, 1, ?)
        ON DUPLICATE KEY UPDATE
          instansi_id = VALUES(instansi_id),
          peran = VALUES(peran),
          is_active = 1,
          assigned_by = VALUES(assigned_by)
      `, [finalProfilId, targetInstansiId, String(peran || 'PIC').trim(), user.id || null]);

      await conn.commit();
      conn.release();

      res.status(200).json({
        success: true,
        message: create_new_user
          ? 'Pegawai baru berhasil didaftarkan ke SAMP & ditugaskan sebagai PIC KKS!'
          : 'Pegawai berhasil ditambahkan sebagai PIC KKS!'
      });
    } catch (err) {
      try { await conn.rollback(); } catch (e) { /* ignore */ }
      conn.release();
      console.error('KKS addOpdPic error:', err);
      res.status(500).json({ success: false, message: 'Gagal menambahkan PIC KKS', error: err.message });
    }
  },

  // 23. Edit Peran PIC KKS
  updateOpdPic: async (req, res) => {
    try {
      await ensureKksTables();
      const user = req.user || {};
      const isBapperidaOrAdmin = user.tipe_user_id === 1 || user.instansi_id === 2;
      const { id } = req.params;
      const { peran } = req.body;

      const [rows] = await pool.query(
        "SELECT id, instansi_id FROM pegawai_penugasan_tematik WHERE id = ? AND kode_program = 'KKS' LIMIT 1",
        [id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Data penugasan PIC KKS tidak ditemukan.' });
      }
      if (!isBapperidaOrAdmin) {
        return res.status(403).json({ success: false, message: 'Hanya user Bapperida / Superadmin yang dapat mengubah PIC KKS.' });
      }

      await pool.query(
        'UPDATE pegawai_penugasan_tematik SET peran = ? WHERE id = ?',
        [String(peran || 'PIC').trim(), id]
      );

      res.status(200).json({ success: true, message: 'Peran PIC KKS berhasil diperbarui!' });
    } catch (err) {
      console.error('KKS updateOpdPic error:', err);
      res.status(500).json({ success: false, message: 'Gagal memperbarui PIC KKS', error: err.message });
    }
  },

  // 24. Hapus Penugasan PIC KKS (Pegawai & Akun SAMP tetap aman)
  deleteOpdPic: async (req, res) => {
    try {
      await ensureKksTables();
      const user = req.user || {};
      const isBapperidaOrAdmin = user.tipe_user_id === 1 || user.instansi_id === 2;
      const { id } = req.params;

      const [rows] = await pool.query(
        "SELECT id, instansi_id FROM pegawai_penugasan_tematik WHERE id = ? AND kode_program = 'KKS' LIMIT 1",
        [id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Data penugasan PIC KKS tidak ditemukan.' });
      }
      if (!isBapperidaOrAdmin) {
        return res.status(403).json({ success: false, message: 'Hanya user Bapperida / Superadmin yang dapat menghapus PIC KKS.' });
      }

      await pool.query("DELETE FROM pegawai_penugasan_tematik WHERE id = ? AND kode_program = 'KKS'", [id]);
      res.status(200).json({ success: true, message: 'Penugasan PIC KKS berhasil dihapus (akun SAMP tetap aktif).' });
    } catch (err) {
      console.error('KKS deleteOpdPic error:', err);
      res.status(500).json({ success: false, message: 'Gagal menghapus PIC KKS', error: err.message });
    }
  },

  // 25. Tambah Catatan Indikator (Terpisah antara Bapperida & Dinas, dengan keterangan penulis)
  addCatatanIndikator: async (req, res) => {
    try {
      await ensureKksTables();
      const user = req.user || {};
      const { tahun, indikator_id, catatan } = req.body;
      const cleanText = String(catatan || '').trim();

      if (!tahun || !indikator_id || !cleanText) {
        return res.status(400).json({ success: false, message: 'Tahun, indikator, dan isi catatan wajib diisi!' });
      }

      const isBapperida = (user.tipe_user_id === 1 || user.instansi_id === 2) ? 1 : 0;

      // Ambil nama penulis & instansi terbaru dari profil_pegawai
      let penulisNama = user.nama_lengkap || user.username || 'User';
      let penulisInstansi = user.instansi_singkatan || user.instansi_nama || (isBapperida ? 'Bapperida' : 'OPD');
      let instansiId = user.instansi_id || null;

      if (user.id) {
        const [uRows] = await pool.query(`
          SELECT
            COALESCE(NULLIF(TRIM(pp.nama_lengkap), ''), u.username) AS nama_lengkap,
            pp.instansi_id,
            COALESCE(inst.singkatan, inst.instansi) AS instansi_label
          FROM users u
          LEFT JOIN profil_pegawai pp ON pp.id = u.profil_pegawai_id
          LEFT JOIN master_instansi_daerah inst ON inst.id = pp.instansi_id
          WHERE u.id = ?
          LIMIT 1
        `, [user.id]);
        if (uRows.length > 0) {
          penulisNama = uRows[0].nama_lengkap || penulisNama;
          instansiId = uRows[0].instansi_id || instansiId;
          penulisInstansi = uRows[0].instansi_label || penulisInstansi;
        }
      }

      // Validasi akses dinas pengampu/crosscutting untuk non-Bapperida
      if (!isBapperida) {
        const [indRows] = await pool.query(
          'SELECT instansi_pengampu_id, crosscutting_instansi_ids FROM kks_indikator WHERE id = ? LIMIT 1',
          [indikator_id]
        );
        if (indRows.length === 0) {
          return res.status(404).json({ success: false, message: 'Indikator tidak ditemukan.' });
        }
        const ind = indRows[0];
        const isMain = Number(ind.instansi_pengampu_id) === Number(instansiId);
        const crossIds = String(ind.crosscutting_instansi_ids || '')
          .split(',')
          .map(s => Number(s.trim()))
          .filter(n => !isNaN(n) && n > 0);
        const isCross = crossIds.includes(Number(instansiId));
        if (!isMain && !isCross) {
          return res.status(403).json({
            success: false,
            message: 'Anda hanya dapat menambahkan catatan pada indikator dinas Anda.'
          });
        }
      }

      const [ins] = await pool.query(`
        INSERT INTO kks_catatan_indikator (
          tahun, indikator_id, user_id, instansi_id, penulis_nama, penulis_instansi, is_bapperida, catatan
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [tahun, indikator_id, user.id || 0, instansiId, penulisNama, penulisInstansi, isBapperida, cleanText]);

      const [created] = await pool.query('SELECT * FROM kks_catatan_indikator WHERE id = ?', [ins.insertId]);

      res.status(200).json({
        success: true,
        message: 'Catatan berhasil ditambahkan!',
        data: created[0]
      });
    } catch (err) {
      console.error('KKS addCatatanIndikator error:', err);
      res.status(500).json({ success: false, message: 'Gagal menambahkan catatan', error: err.message });
    }
  },

  // 26. Edit Catatan Indikator (Bapperida tidak bisa ubah catatan dinas lain, begitu pula sebaliknya)
  updateCatatanIndikator: async (req, res) => {
    try {
      await ensureKksTables();
      const user = req.user || {};
      const { id } = req.params;
      const cleanText = String(req.body.catatan || '').trim();
      if (!cleanText) {
        return res.status(400).json({ success: false, message: 'Isi catatan tidak boleh kosong!' });
      }

      const [rows] = await pool.query('SELECT * FROM kks_catatan_indikator WHERE id = ? LIMIT 1', [id]);
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Catatan tidak ditemukan.' });
      }

      const note = rows[0];
      const userIsBapperida = user.tipe_user_id === 1 || user.instansi_id === 2;

      if (userIsBapperida && Number(note.is_bapperida) !== 1) {
        return res.status(403).json({
          success: false,
          message: 'User Bapperida tidak dapat mengubah catatan milik dinas lain.'
        });
      }
      if (!userIsBapperida && (Number(note.is_bapperida) === 1 || Number(note.instansi_id) !== Number(user.instansi_id))) {
        return res.status(403).json({
          success: false,
          message: 'Anda tidak memiliki izin untuk mengubah catatan ini.'
        });
      }

      await pool.query('UPDATE kks_catatan_indikator SET catatan = ? WHERE id = ?', [cleanText, id]);
      res.status(200).json({ success: true, message: 'Catatan berhasil diperbarui!' });
    } catch (err) {
      console.error('KKS updateCatatanIndikator error:', err);
      res.status(500).json({ success: false, message: 'Gagal memperbarui catatan', error: err.message });
    }
  },

  // 27. Hapus Catatan Indikator (Bapperida tidak bisa hapus catatan dinas lain, begitu pula sebaliknya)
  deleteCatatanIndikator: async (req, res) => {
    try {
      await ensureKksTables();
      const user = req.user || {};
      const { id } = req.params;

      const [rows] = await pool.query('SELECT * FROM kks_catatan_indikator WHERE id = ? LIMIT 1', [id]);
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Catatan tidak ditemukan.' });
      }

      const note = rows[0];
      const userIsBapperida = user.tipe_user_id === 1 || user.instansi_id === 2;

      if (userIsBapperida && Number(note.is_bapperida) !== 1) {
        return res.status(403).json({
          success: false,
          message: 'User Bapperida tidak dapat menghapus catatan milik dinas lain.'
        });
      }
      if (!userIsBapperida && (Number(note.is_bapperida) === 1 || Number(note.instansi_id) !== Number(user.instansi_id))) {
        return res.status(403).json({
          success: false,
          message: 'Anda tidak memiliki izin untuk menghapus catatan ini.'
        });
      }

      await pool.query('DELETE FROM kks_catatan_indikator WHERE id = ?', [id]);
      res.status(200).json({ success: true, message: 'Catatan berhasil dihapus.' });
    } catch (err) {
      console.error('KKS deleteCatatanIndikator error:', err);
      res.status(500).json({ success: false, message: 'Gagal menghapus catatan', error: err.message });
    }
  }
};

async function buildLaporanKeterisianData({ tahun, tatananId = null, instansiId = null }) {
  const docYear1 = tahun - 1;
  const docYear2 = tahun;

  const whereParts = ['i.tahun = ?'];
  const params = [docYear1, docYear1, docYear2, docYear1, docYear1, docYear1, docYear2, tahun];

  if (tatananId) {
    whereParts.push('i.tatanan_id = ?');
    params.push(tatananId);
  }
  if (instansiId) {
    whereParts.push('(i.instansi_pengampu_id = ? OR FIND_IN_SET(?, REPLACE(COALESCE(i.crosscutting_instansi_ids, ""), " ", "")) > 0)');
    params.push(instansiId, String(instansiId));
  }

  const whereSql = whereParts.join(' AND ');

  const formatMetricRow = (r) => {
    const totalInd = Number(r.total_indikator || 0);
    const totalSlot = Number(r.total_slot_terisi || 0);
    const pct = totalInd > 0 ? Math.min(Math.round((totalSlot / (totalInd * 2)) * 100), 100) : 0;
    return {
      ...r,
      total_indikator: totalInd,
      total_diisi: Number(r.total_diisi || 0),
      total_bukti: Number(r.total_bukti || 0),
      total_bukti_2025: Number(r.total_bukti_2025 || 0),
      total_bukti_2026: Number(r.total_bukti_2026 || 0),
      persentase_upload: pct,
      avg_skor: Math.round((Number(r.avg_skor) || 0) * 10) / 10
    };
  };

  const [tatananRows] = await pool.query(`
    SELECT
      t.id AS tatanan_id,
      t.nomor_tatanan,
      t.nama_tatanan,
      t.urutan,
      COUNT(DISTINCT i.id) AS total_indikator,
      COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL THEN i.id END) AS total_diisi,
      COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL AND COALESCE(bd.tahun_dokumen, ?) IN (?, ?) THEN CONCAT(i.id, '_', COALESCE(bd.tahun_dokumen, ?)) END) AS total_slot_terisi,
      COUNT(DISTINCT bd.id) AS total_bukti,
      COUNT(DISTINCT CASE WHEN COALESCE(bd.tahun_dokumen, ?) = ? THEN bd.id END) AS total_bukti_2025,
      COUNT(DISTINCT CASE WHEN bd.tahun_dokumen = ? THEN bd.id END) AS total_bukti_2026,
      AVG(COALESCE(pm.skor_nasional, 0)) AS avg_skor
    FROM kks_indikator i
    JOIN kks_tatanan t ON t.id = i.tatanan_id
    LEFT JOIN kks_penilaian_mandiri pm ON pm.indikator_id = i.id AND pm.tahun = i.tahun
    LEFT JOIN kks_bukti_dukung bd ON bd.penilaian_id = pm.id
    LEFT JOIN kks_verifikasi v ON v.penilaian_id = pm.id
    WHERE ${whereSql}
    GROUP BY t.id, t.nomor_tatanan, t.nama_tatanan, t.urutan
    ORDER BY t.urutan ASC, t.nomor_tatanan ASC
  `, params);

  const [opdRows] = await pool.query(`
    SELECT
      COALESCE(i.instansi_pengampu_id, 0) AS instansi_id,
      COALESCE(inst.singkatan, i.instansi_pengampu_nama, 'Lainnya') AS singkatan_opd,
      COALESCE(inst.instansi, i.instansi_pengampu_nama, 'Perangkat Daerah Lainnya') AS nama_opd,
      COUNT(DISTINCT i.id) AS total_indikator,
      COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL THEN i.id END) AS total_diisi,
      COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL AND COALESCE(bd.tahun_dokumen, ?) IN (?, ?) THEN CONCAT(i.id, '_', COALESCE(bd.tahun_dokumen, ?)) END) AS total_slot_terisi,
      COUNT(DISTINCT bd.id) AS total_bukti,
      COUNT(DISTINCT CASE WHEN COALESCE(bd.tahun_dokumen, ?) = ? THEN bd.id END) AS total_bukti_2025,
      COUNT(DISTINCT CASE WHEN bd.tahun_dokumen = ? THEN bd.id END) AS total_bukti_2026,
      AVG(COALESCE(pm.skor_nasional, 0)) AS avg_skor
    FROM kks_indikator i
    LEFT JOIN master_instansi_daerah inst ON inst.id = i.instansi_pengampu_id
    LEFT JOIN kks_penilaian_mandiri pm ON pm.indikator_id = i.id AND pm.tahun = i.tahun
    LEFT JOIN kks_bukti_dukung bd ON bd.penilaian_id = pm.id
    LEFT JOIN kks_verifikasi v ON v.penilaian_id = pm.id
    WHERE ${whereSql}
    GROUP BY
      COALESCE(i.instansi_pengampu_id, 0),
      COALESCE(inst.singkatan, i.instansi_pengampu_nama, 'Lainnya'),
      COALESCE(inst.instansi, i.instansi_pengampu_nama, 'Perangkat Daerah Lainnya')
    ORDER BY singkatan_opd ASC
  `, params);

  const [matrixRows] = await pool.query(`
    SELECT
      t.id AS tatanan_id,
      t.nomor_tatanan,
      t.nama_tatanan,
      t.urutan,
      COALESCE(i.instansi_pengampu_id, 0) AS instansi_id,
      COALESCE(inst.singkatan, i.instansi_pengampu_nama, 'Lainnya') AS singkatan_opd,
      COALESCE(inst.instansi, i.instansi_pengampu_nama, 'Perangkat Daerah Lainnya') AS nama_opd,
      COUNT(DISTINCT i.id) AS total_indikator,
      COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL THEN i.id END) AS total_diisi,
      COUNT(DISTINCT CASE WHEN bd.id IS NOT NULL AND COALESCE(bd.tahun_dokumen, ?) IN (?, ?) THEN CONCAT(i.id, '_', COALESCE(bd.tahun_dokumen, ?)) END) AS total_slot_terisi,
      COUNT(DISTINCT bd.id) AS total_bukti,
      COUNT(DISTINCT CASE WHEN COALESCE(bd.tahun_dokumen, ?) = ? THEN bd.id END) AS total_bukti_2025,
      COUNT(DISTINCT CASE WHEN bd.tahun_dokumen = ? THEN bd.id END) AS total_bukti_2026,
      AVG(COALESCE(pm.skor_nasional, 0)) AS avg_skor
    FROM kks_indikator i
    JOIN kks_tatanan t ON t.id = i.tatanan_id
    LEFT JOIN master_instansi_daerah inst ON inst.id = i.instansi_pengampu_id
    LEFT JOIN kks_penilaian_mandiri pm ON pm.indikator_id = i.id AND pm.tahun = i.tahun
    LEFT JOIN kks_bukti_dukung bd ON bd.penilaian_id = pm.id
    LEFT JOIN kks_verifikasi v ON v.penilaian_id = pm.id
    WHERE ${whereSql}
    GROUP BY
      t.id, t.nomor_tatanan, t.nama_tatanan, t.urutan,
      COALESCE(i.instansi_pengampu_id, 0),
      COALESCE(inst.singkatan, i.instansi_pengampu_nama, 'Lainnya'),
      COALESCE(inst.instansi, i.instansi_pengampu_nama, 'Perangkat Daerah Lainnya')
    ORDER BY t.urutan ASC, t.nomor_tatanan ASC, singkatan_opd ASC
  `, params);

  return {
    per_tatanan: tatananRows.map(formatMetricRow),
    per_opd: opdRows.map(formatMetricRow),
    tatanan_x_opd: matrixRows.map(formatMetricRow)
  };
}

module.exports = kksController;
