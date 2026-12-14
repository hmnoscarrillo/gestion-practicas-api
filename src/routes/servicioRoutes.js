const express = require('express');
const router = express.Router();
const servicioController = require('../controllers/servicioController');
const validar = require('../middleware/validate');

router.get('/getServicios', servicioController.getServicios);
router.get('/getServicioById/:id', servicioController.getServicioById);
router.post('/createServicio', validar('servicio'), servicioController.createServicio);
router.put('/updateServicio/:id', validar('servicio'), servicioController.updateServicio);
router.delete('/deleteServicio/:id', servicioController.deleteServicio);

module.exports = router;
