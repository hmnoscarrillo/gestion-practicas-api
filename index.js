require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

// Importar rutas de cada modulo del Centro de Fisioterapia
const pacienteRoutes = require('./src/routes/pacienteRoutes');
const fisioterapeutaRoutes = require('./src/routes/fisioterapeutaRoutes');
const servicioRoutes = require('./src/routes/servicioRoutes');
const sedeRoutes = require('./src/routes/sedeRoutes');
const historiaRoutes = require('./src/routes/historiaRoutes');
const sesionRoutes = require('./src/routes/sesionRoutes');

// Modulo de inicializacion automatica de BD
const initDb = require('./src/config/initDb');
const { login, requireAuth } = require('./src/middleware/auth');

const app = express();
const port = process.env.PORT || 3000;

// Detras del proxy de Railway, para que req.ip sea la del cliente
app.set('trust proxy', 1);

// Middlewares globales
// Sin CORS_ORIGIN solo puede llamar el propio dominio (el portal)
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : false }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Portal web. Leido con fs para que el empaquetado de Vercel lo incluya en la funcion
const portal = fs.readFileSync(path.join(__dirname, 'portal', 'index.html'), 'utf8');
app.get('/web', (req, res) => res.type('html').send(portal));

// Redireccionar /portal a /web
app.get('/portal', (req, res) => {
    res.redirect('/web');
});

// Endpoint raiz informativo
app.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        nombre: 'API REST - Sistema de Gestion Clinica y Terapeutica "FisioSalud"',
        tematica: 'Centro de Fisioterapia y Rehabilitacion Integral',
        version: '1.0.0',
        autor: 'Ivan Carrillo',
        estado: 'En linea y operativo',
        despliegue: 'Railway Cloud Platform',
        portal_web: '/web',
        modulos: {
            pacientes: '/api/pacientes/getPacientes',
            fisioterapeutas: '/api/fisioterapeutas/getFisioterapeutas',
            servicios: '/api/servicios/getServicios',
            sedes: '/api/sedes/getSedes',
            historias_clinicas: '/api/historias/getHistorias',
            sesiones_terapia: '/api/sesiones/getSesiones'
        },
        documentacion: 'Consulta la coleccion de Postman adjunta y el archivo README.md.'
    });
});

// Endpoint de verificacion de salud (Health Check)
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'UP',
        servicio: 'FisioSalud API',
        timestamp: new Date().toISOString()
    });
});

// Login publico; el resto de /api exige token
app.post('/api/auth/login', login);
app.use('/api', requireAuth);

// Registrar rutas de la API segun la arquitectura del docente
app.use('/api/pacientes', pacienteRoutes);
app.use('/api/fisioterapeutas', fisioterapeutaRoutes);
app.use('/api/servicios', servicioRoutes);
app.use('/api/sedes', sedeRoutes);
app.use('/api/historias', historiaRoutes);
app.use('/api/sesiones', sesionRoutes);

// Manejador para rutas no encontradas (404)
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `La ruta solicitada [${req.method} ${req.originalUrl}] no existe en esta API.`
    });
});

// Manejador global de errores (500)
app.use((err, req, res, next) => {
    // Errores del cliente (p. ej. JSON mal formado) conservan su codigo 4xx
    const status = err.status || 500;
    if (status >= 500) console.error('Error no controlado en la aplicacion:', err.stack);
    res.status(status).json({
        success: false,
        message: status < 500 ? 'La peticion no es valida.' : 'Ocurrio un error interno en el servidor.'
    });
});

// Iniciar servidor y verificar base de datos
app.listen(port, () => {
    console.log(`=======================================================`);
    console.log(` Servidor FisioSalud Express iniciado exitosamente`);
    console.log(` URL local: http://localhost:${port}`);
    console.log(` Entorno: ${process.env.NODE_ENV || 'development'}`);
    console.log(`=======================================================`);
    
    // Auto-inicializar tablas y datos si aun no existen
    initDb((err) => {
        if (err) {
            console.warn('Aviso durante la comprobacion inicial de la BD:', err.message);
        }
    });
});

module.exports = app;
