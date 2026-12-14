// Login con dos roles (admin: todo; lector: solo lectura) y token firmado con HMAC.
const crypto = require('crypto');

const TOKEN_MS = 8 * 60 * 60 * 1000;
const MAX_FALLOS = 5;
const BLOQUEO_MS = 15 * 60 * 1000;
// shortcut: intentos en memoria (se pierden al reiniciar); usar un almacén compartido si hay varias instancias
const intentos = new Map();

// Sin un secreto de al menos 32 caracteres la API queda cerrada
const secreto = () => {
    const s = process.env.AUTH_SECRET;
    return s && s.length >= 32 ? s : null;
};
const firmar = (datos, clave) => crypto.createHmac('sha256', clave).update(datos).digest('base64url');
const iguales = (a, b) => crypto.timingSafeEqual(
    crypto.createHash('sha256').update(String(a)).digest(),
    crypto.createHash('sha256').update(String(b)).digest()
);
const sinConfigurar = (res) => res.status(503).json({ success: false, message: 'Autenticación sin configurar en el servidor.' });

function rolDe(usuario, password) {
    const cuentas = [
        ['admin', process.env.ADMIN_USER, process.env.ADMIN_PASSWORD],
        ['lector', process.env.LECTOR_USER, process.env.LECTOR_PASSWORD]
    ];
    const cuenta = cuentas.find(([, u, p]) => u && p && iguales(u, usuario) && iguales(p, password));
    return cuenta ? cuenta[0] : null;
}

function login(req, res) {
    const clave = secreto();
    if (!clave) return sinConfigurar(res);

    const previo = intentos.get(req.ip);
    const vigente = previo && previo.hasta > Date.now() ? previo : null;
    if (vigente && vigente.fallos >= MAX_FALLOS) {
        return res.status(429).json({ success: false, message: 'Demasiados intentos. Espera 15 minutos.' });
    }

    const { usuario, password } = req.body || {};
    const rol = typeof usuario === 'string' && typeof password === 'string' ? rolDe(usuario, password) : null;
    if (!rol) {
        intentos.set(req.ip, { fallos: (vigente ? vigente.fallos : 0) + 1, hasta: Date.now() + BLOQUEO_MS });
        return res.status(401).json({ success: false, message: 'Usuario o contraseña incorrectos.' });
    }

    intentos.delete(req.ip);
    const datos = Buffer.from(JSON.stringify({ rol, exp: Date.now() + TOKEN_MS })).toString('base64url');
    res.status(200).json({ success: true, rol, token: `${datos}.${firmar(datos, clave)}` });
}

function requireAuth(req, res, next) {
    const clave = secreto();
    if (!clave) return sinConfigurar(res);

    const [datos, firma] = String(req.headers.authorization || '').replace(/^Bearer /, '').split('.');
    let sesion = null;
    if (datos && firma && iguales(firma, firmar(datos, clave))) {
        // La firma es válida, así que el contenido lo generó este servidor
        sesion = JSON.parse(Buffer.from(datos, 'base64url').toString());
    }
    if (!sesion || sesion.exp < Date.now()) {
        return res.status(401).json({ success: false, message: 'Inicia sesión: token ausente, no válido o caducado.' });
    }
    if (sesion.rol !== 'admin' && !['GET', 'HEAD'].includes(req.method)) {
        return res.status(403).json({ success: false, message: 'Tu usuario solo tiene permiso de lectura.' });
    }
    req.usuario = sesion;
    next();
}

module.exports = { login, requireAuth };
