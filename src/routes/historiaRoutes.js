const express = require('express');
const router = express.Router();
const historiaController = require('../controllers/historiaController');
const validar = require('../middleware/validate');

router.get('/getHistorias', historiaController.getHistorias);
router.get('/getHistoriaById/:id', historiaController.getHistoriaById);
router.post('/createHistoria', validar('historia'), historiaController.createHistoria);
router.put('/updateHistoria/:id', validar('historia'), historiaController.updateHistoria);
router.delete('/deleteHistoria/:id', historiaController.deleteHistoria);

module.exports = router;
