const express = require('express');
const router = express.Router();
const rpjmdRenstraController = require('../controllers/rpjmdRenstraController');
const ensureRpjmdRenstraTables = require('../utils/ensureRpjmdRenstra');
const { verifyToken } = require('../../../config/authMiddleware');

router.use(verifyToken);
router.use(async (req, res, next) => {
    try {
        await ensureRpjmdRenstraTables();
        next();
    } catch (err) {
        console.error('Error ensuring RPJMD/Renstra tables:', err);
        res.status(500).json({ success: false, message: 'Gagal menginisialisasi tabel RPJMD & Renstra: ' + err.message });
    }
});

// Periode & RPJMD
router.get('/periode', rpjmdRenstraController.getPeriode);
router.post('/periode', rpjmdRenstraController.savePeriode);
router.delete('/periode/:id', rpjmdRenstraController.deletePeriode);
router.get('/rpjmd', rpjmdRenstraController.getRPJMD);
router.post('/rpjmd/visi', rpjmdRenstraController.saveVisi);
router.post('/rpjmd/misi', rpjmdRenstraController.saveMisi);
router.post('/rpjmd/tujuan', rpjmdRenstraController.saveTujuan);
router.post('/rpjmd/sasaran', rpjmdRenstraController.saveSasaran);
router.delete('/rpjmd/:type/:id', rpjmdRenstraController.deleteRPJMDItem);

// Renstra Perangkat Daerah
router.get('/renstra', rpjmdRenstraController.getRenstra);
router.post('/renstra/sub-kegiatan', rpjmdRenstraController.saveRenstraSubKegiatan);
router.delete('/renstra/sub-kegiatan/:id', rpjmdRenstraController.deleteRenstraSubKegiatan);
router.post('/renstra/submit', rpjmdRenstraController.submitRenstra);
router.post('/renstra/verify', rpjmdRenstraController.verifyRenstra);
router.post('/renstra/quick-access', rpjmdRenstraController.toggleQuickAccess);

module.exports = router;
