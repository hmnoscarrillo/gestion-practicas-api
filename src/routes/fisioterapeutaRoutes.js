const express = require('express');
const router = express.Router();
const fisioterapeutaController = require('../controllers/fisioterapeutaController');
const validar = require('../middleware/validate');

router.get('/getFisioterapeutas', fisioterapeutaController.getFisioterapeutas);
router.get('/getFisioterapeutaById/:id', fisioterapeutaController.getFisioterapeutaById);
router.post('/createFisioterapeuta', validar('fisioterapeuta'), fisioterapeutaController.createFisioterapeuta);
router.put('/updateFisioterapeuta/:id', validar('fisioterapeuta'), fisioterapeutaController.updateFisioterapeuta);
router.delete('/deleteFisioterapeuta/:id', fisioterapeutaController.deleteFisioterapeuta);

module.exports = router;
