const express = require('express');
const router = express.Router();
const { verifyToken } = require('../../../config/authMiddleware');
const dashboardSearchController = require('../controllers/dashboardSearchController');

router.get('/search', verifyToken, dashboardSearchController.search);

module.exports = router;
