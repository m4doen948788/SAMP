const express = require('express');
const router = express.Router();
const qafShareController = require('../controllers/qafShareController');

router.post('/', qafShareController.createShare);
router.get('/received', qafShareController.getReceived);
router.get('/resolve', qafShareController.resolveDeepLink);
router.put('/:id/read', qafShareController.markRead);
router.delete('/:id', qafShareController.removeShare);

module.exports = router;
