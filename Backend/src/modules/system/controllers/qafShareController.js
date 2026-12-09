const db = require('../../../config/db');
const notificationService = require('../services/notificationService');

const qafShareController = {
  // Bagikan item (link / dokumen / rpjmd / menu) ke user dan/atau bidang tertentu
  createShare: async (req, res) => {
    try {
      const senderId = req.user?.id || req.user?.userId;
      if (!senderId) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
      }

      const {
        item_type,
        item_id,
        item_title,
        item_url = null,
        target_user_ids = [],
        target_bidang_ids = [],
        note = null,
      } = req.body;

      if (!item_type || !item_id || !item_title) {
        return res.status(400).json({
          success: false,
          message: 'item_type, item_id, dan item_title wajib diisi.',
        });
      }

      const userIds = Array.isArray(target_user_ids)
        ? [...new Set(target_user_ids.map(Number).filter(n => !isNaN(n) && n > 0))]
        : [];
      const bidangIds = Array.isArray(target_bidang_ids)
        ? [...new Set(target_bidang_ids.map(Number).filter(n => !isNaN(n) && n > 0))]
        : [];

      if (userIds.length === 0 && bidangIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Pilih minimal satu pegawai atau bidang tujuan.',
        });
      }

      const cleanNote = note && String(note).trim() ? String(note).trim() : null;
      const insertedIds = [];

      // Insert share targets for users
      for (const uid of userIds) {
        const [result] = await db.query(
          `INSERT INTO qaf_shared_items
            (item_type, item_id, item_title, item_url, shared_by, target_type, target_id, note)
           VALUES (?, ?, ?, ?, ?, 'user', ?, ?)`,
          [item_type, Number(item_id), String(item_title).slice(0, 255), item_url, senderId, uid, cleanNote]
        );
        insertedIds.push(result.insertId);
      }

      // Insert share targets for bidang
      for (const bid of bidangIds) {
        const [result] = await db.query(
          `INSERT INTO qaf_shared_items
            (item_type, item_id, item_title, item_url, shared_by, target_type, target_id, note)
           VALUES (?, ?, ?, ?, ?, 'bidang', ?, ?)`,
          [item_type, Number(item_id), String(item_title).slice(0, 255), item_url, senderId, bid, cleanNote]
        );
        insertedIds.push(result.insertId);
      }

      // Kirim notifikasi ke penerima (non-blocking)
      try {
        const [senderRows] = await db.query(
          `SELECT COALESCE(pp.nama_lengkap, u.username) AS sender_name
           FROM users u
           LEFT JOIN profil_pegawai pp ON u.profil_pegawai_id = pp.id
           WHERE u.id = ?`,
          [senderId]
        );
        const senderName = senderRows[0]?.sender_name || 'Rekan Kerja';
        const deepLink = `/?share_type=${encodeURIComponent(item_type)}&share_id=${encodeURIComponent(item_id)}`;
        const notifMsg = cleanNote
          ? `${senderName} membagikan "${item_title}" kepada Anda: "${cleanNote}"`
          : `${senderName} membagikan "${item_title}" kepada Anda.`;

        const notifiedUserIds = new Set(userIds);
        if (bidangIds.length > 0) {
          const [bidangUsers] = await db.query(
            `SELECT u.id
             FROM users u
             INNER JOIN profil_pegawai pp ON u.profil_pegawai_id = pp.id
             WHERE pp.bidang_id IN (?)`,
            [bidangIds]
          );
          for (const bu of bidangUsers) {
            if (Number(bu.id) !== Number(senderId)) {
              notifiedUserIds.add(Number(bu.id));
            }
          }
        }

        for (const uid of notifiedUserIds) {
          await notificationService.send(
            uid,
            'Item Dibagikan ke Anda',
            notifMsg,
            'qaf_share',
            deepLink
          );
        }
      } catch (notifErr) {
        console.warn('[qafShare] Non-fatal notification error:', notifErr.message);
      }

      return res.json({
        success: true,
        message: 'Item berhasil dibagikan.',
        data: { count: insertedIds.length, ids: insertedIds },
      });
    } catch (err) {
      console.error('Error in qafShareController.createShare:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Ambil semua item yang dibagikan ke user yang sedang login (direct user + bidang user)
  getReceived: async (req, res) => {
    try {
      const userId = req.user?.id || req.user?.userId;
      const bidangId = req.user?.bidang_id || null;

      if (!userId) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
      }

      let whereClause = `(s.target_type = 'user' AND s.target_id = ?)`;
      const params = [userId];

      if (bidangId) {
        whereClause = `((s.target_type = 'user' AND s.target_id = ?) OR (s.target_type = 'bidang' AND s.target_id = ?))`;
        params.push(bidangId);
      }

      const [rows] = await db.query(
        `SELECT
          s.id,
          s.item_type,
          s.item_id,
          s.item_title,
          s.item_url,
          s.shared_by,
          s.target_type,
          s.target_id,
          s.note,
          s.is_read,
          s.created_at,
          COALESCE(pp.nama_lengkap, u.username) AS sender_name,
          bi_sender.singkatan AS sender_bidang_singkatan,
          bi_target.nama_bidang AS target_bidang_nama,
          bi_target.singkatan AS target_bidang_singkatan,
          mae.nama_aplikasi AS live_link_title,
          mae.url AS live_link_url,
          mae.keterangan AS live_link_keterangan,
          du.nama_file AS live_doc_title,
          du.path AS live_doc_path,
          du.deleted_at AS doc_deleted_at,
          km.nama_menu AS live_menu_title,
          km.action_page AS live_menu_action_page
        FROM qaf_shared_items s
        LEFT JOIN users u ON s.shared_by = u.id
        LEFT JOIN profil_pegawai pp ON u.profil_pegawai_id = pp.id
        LEFT JOIN master_bidang_instansi bi_sender ON pp.bidang_id = bi_sender.id
        LEFT JOIN master_bidang_instansi bi_target ON s.target_type = 'bidang' AND s.target_id = bi_target.id
        LEFT JOIN master_aplikasi_external mae ON s.item_type = 'link' AND s.item_id = mae.id
        LEFT JOIN dokumen_upload du ON s.item_type = 'dokumen' AND s.item_id = du.id
        LEFT JOIN kelola_menu km ON s.item_type = 'menu' AND s.item_id = km.id
        WHERE ${whereClause}
          AND (s.item_type != 'dokumen' OR du.deleted_at IS NULL)
        ORDER BY s.created_at DESC, s.id DESC`,
        params
      );

      const formatted = rows.map(r => {
        let resolvedTitle = r.item_title;
        let resolvedUrl = r.item_url;
        let resolvedActionPage = null;

        if (r.item_type === 'link') {
          if (r.live_link_title) resolvedTitle = r.live_link_title;
          if (r.live_link_url) resolvedUrl = r.live_link_url;
        } else if (r.item_type === 'dokumen') {
          if (r.live_doc_title) resolvedTitle = r.live_doc_title;
          if (r.live_doc_path) resolvedUrl = r.live_doc_path;
        } else if (r.item_type === 'menu') {
          if (r.live_menu_title) resolvedTitle = r.live_menu_title;
          resolvedActionPage = r.live_menu_action_page || null;
        }

        return {
          id: r.id,
          item_type: r.item_type,
          item_id: r.item_id,
          title: resolvedTitle,
          url: resolvedUrl,
          action_page: resolvedActionPage,
          keterangan: r.live_link_keterangan || null,
          shared_by: r.shared_by,
          sender_name: r.sender_name || 'Pengguna SAMP',
          sender_bidang: r.sender_bidang_singkatan || null,
          target_type: r.target_type,
          target_id: r.target_id,
          target_bidang_label: r.target_bidang_singkatan || r.target_bidang_nama || null,
          note: r.note,
          is_read: Number(r.is_read) === 1,
          created_at: r.created_at,
        };
      });

      return res.json({ success: true, data: formatted });
    } catch (err) {
      console.error('Error in qafShareController.getReceived:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Resolve item untuk Deep-link (setelah login)
  resolveDeepLink: async (req, res) => {
    try {
      const { item_type, item_id } = req.query;
      if (!item_type || !item_id) {
        return res.status(400).json({ success: false, message: 'item_type dan item_id wajib diisi.' });
      }

      const id = Number(item_id);
      if (item_type === 'link') {
        const [rows] = await db.query(
          'SELECT id, nama_aplikasi AS title, url, keterangan FROM master_aplikasi_external WHERE id = ?',
          [id]
        );
        if (!rows.length) return res.status(404).json({ success: false, message: 'Link tidak ditemukan.' });
        return res.json({ success: true, data: { item_type, ...rows[0] } });
      }

      if (item_type === 'dokumen') {
        const [rows] = await db.query(
          'SELECT id, nama_file AS title, path AS url FROM dokumen_upload WHERE id = ? AND deleted_at IS NULL',
          [id]
        );
        if (!rows.length) return res.status(404).json({ success: false, message: 'Dokumen tidak ditemukan atau telah dihapus.' });
        return res.json({ success: true, data: { item_type, ...rows[0] } });
      }

      if (item_type === 'menu') {
        const [rows] = await db.query(
          'SELECT id, nama_menu AS title, action_page FROM kelola_menu WHERE id = ?',
          [id]
        );
        if (!rows.length) return res.status(404).json({ success: false, message: 'Menu tidak ditemukan.' });
        return res.json({ success: true, data: { item_type, ...rows[0] } });
      }

      if (item_type === 'rpjmd') {
        return res.json({
          success: true,
          data: { item_type, id, title: 'Dokumen RPJMD / Renstra', action_page: 'rpjmd-renstra' },
        });
      }

      return res.status(400).json({ success: false, message: 'Tipe item tidak dikenali.' });
    } catch (err) {
      console.error('Error in qafShareController.resolveDeepLink:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Tandai sudah dibaca
  markRead: async (req, res) => {
    try {
      const { id } = req.params;
      await db.query('UPDATE qaf_shared_items SET is_read = 1 WHERE id = ?', [Number(id)]);
      return res.json({ success: true });
    } catch (err) {
      console.error('Error in qafShareController.markRead:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // Hapus item share dari daftar
  removeShare: async (req, res) => {
    try {
      const userId = req.user?.id || req.user?.userId;
      const bidangId = req.user?.bidang_id || null;
      const { id } = req.params;

      const [rows] = await db.query('SELECT * FROM qaf_shared_items WHERE id = ?', [Number(id)]);
      if (!rows.length) {
        return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
      }

      const row = rows[0];
      const isRecipientUser = row.target_type === 'user' && Number(row.target_id) === Number(userId);
      const isRecipientBidang = row.target_type === 'bidang' && bidangId && Number(row.target_id) === Number(bidangId);
      const isSender = Number(row.shared_by) === Number(userId);

      if (!isRecipientUser && !isRecipientBidang && !isSender && req.user?.tipe_user_id !== 1) {
        return res.status(403).json({ success: false, message: 'Tidak memiliki akses untuk menghapus share ini.' });
      }

      await db.query('DELETE FROM qaf_shared_items WHERE id = ?', [Number(id)]);
      return res.json({ success: true, message: 'Item berhasil dihapus dari daftar dibagikan.' });
    } catch (err) {
      console.error('Error in qafShareController.removeShare:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },
};

module.exports = qafShareController;
