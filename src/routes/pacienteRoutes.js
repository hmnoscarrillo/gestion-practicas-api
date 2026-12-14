const express = require('express');
const router = express.Router();
const pacienteController = require('../controllers/pacienteController');
const validar = require('../middleware/validate');

// Rutas con la convencion arquitectonica del docente
router.get('/getPacientes', pacienteController.getPacientes);
router.get('/getPacienteById/:id', pacienteController.getPacienteById);
router.post('/createPaciente', validar('paciente'), pacienteController.createPaciente);
router.put('/updatePaciente/:id', validar('paciente'), pacienteController.updatePaciente);
router.delete('/deletePaciente/:id', pacienteController.deletePaciente);

module.exports = router;
