const express = require('express');
const router = express.Router();
const sedeController = require('../controllers/sedeController');
const validar = require('../middleware/validate');

router.get('/getSedes', sedeController.getSedes);
router.get('/getSedeById/:id', sedeController.getSedeById);
router.post('/createSede', validar('sede'), sedeController.createSede);
router.put('/updateSede/:id', validar('sede'), sedeController.updateSede);
router.delete('/deleteSede/:id', sedeController.deleteSede);

module.exports = router;
