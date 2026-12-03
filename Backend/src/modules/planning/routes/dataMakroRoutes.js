const express = require('express');
const router = express.Router();
const dataMakroController = require('../controllers/dataMakroController');
const { verifyToken } = require('../../../config/authMiddleware');

const optionalAuth = (req, res, next) => {
  if (req.headers.authorization) {
    return verifyToken(req, res, next);
  }
  next();
};

router.get('/', dataMakroController.getAll);
router.get('/with-nilai', dataMakroController.getWithNilai);
router.get('/user-selection', optionalAuth, dataMakroController.getUserChartSelection);
router.post('/user-selection', verifyToken, dataMakroController.saveUserChartSelection);
router.get('/user-collapsed', optionalAuth, dataMakroController.getUserCollapsedIds);
router.post('/user-collapsed', verifyToken, dataMakroController.saveUserCollapsedIds);
router.get('/user-field-heights', optionalAuth, dataMakroController.getUserFieldHeights);
router.post('/user-field-heights', verifyToken, dataMakroController.saveUserFieldHeights);
router.post('/', verifyToken, dataMakroController.create);
router.put('/:id', verifyToken, dataMakroController.update);
router.delete('/:id', verifyToken, dataMakroController.remove);

router.post('/nilai', verifyToken, dataMakroController.upsertNilai);

router.get('/:id/pegawai', dataMakroController.getPegawai);
router.post('/:id/pegawai', verifyToken, dataMakroController.setPegawai);
router.get('/:id/history', dataMakroController.getHistory);

router.get('/otoritas/list', dataMakroController.getOtoritas);
router.post('/otoritas/list', verifyToken, dataMakroController.setOtoritas);

module.exports = router;
