// Login, roles y validación, sin base de datos ni dependencias: `npm test`
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'src/config/dbConfig.js');
let dbRow = {};
require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: { query: (sql, values, cb) => cb(null, [dbRow]) }
};

const ENV = {
    AUTH_SECRET: 'secreto-solo-para-pruebas-0123456789',
    ADMIN_USER: 'admin-prueba', ADMIN_PASSWORD: 'clave-admin-prueba',
    LECTOR_USER: 'lector-prueba', LECTOR_PASSWORD: 'clave-lector-prueba'
};
Object.assign(process.env, ENV);
const { login, requireAuth } = require('../src/middleware/auth');

// Ejecuta un middleware y devuelve { status, body, pasa }
function run(mw, req) {
    const out = { status: 200, body: null, pasa: false };
    const res = {
        status(c) { out.status = c; return this; },
        json(b) { out.body = b; return this; }
    };
    mw({ headers: {}, body: {}, params: {}, ip: '10.0.0.1', method: 'GET', ...req }, res, () => { out.pasa = true; });
    return out;
}
const entrar = (usuario, password, ip) => run(login, { method: 'POST', body: { usuario, password }, ip });
const con = (token, method) => run(requireAuth, { method, headers: { authorization: `Bearer ${token}` } });

test('login: solo da token con la contraseña correcta', () => {
    assert.ok(entrar(ENV.ADMIN_USER, ENV.ADMIN_PASSWORD).body.token);
    assert.strictEqual(entrar(ENV.ADMIN_USER, 'mala').status, 401);
    assert.strictEqual(entrar(undefined, undefined).status, 401);
});

test('sin token, con token falso o caducado no se entra', (t) => {
    assert.strictEqual(run(requireAuth, {}).status, 401);
    const { token } = entrar(ENV.LECTOR_USER, ENV.LECTOR_PASSWORD).body;
    const [, firma] = token.split('.');
    const falso = Buffer.from(JSON.stringify({ rol: 'admin', exp: Date.now() + 1e6 })).toString('base64url');
    assert.strictEqual(con(`${falso}.${firma}`, 'DELETE').status, 401);
    assert.strictEqual(con('basura', 'GET').status, 401);
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 9 * 3600 * 1000 });
    assert.strictEqual(con(token, 'GET').status, 401);
});

test('el lector solo lee; el admin también escribe', () => {
    const lector = entrar(ENV.LECTOR_USER, ENV.LECTOR_PASSWORD).body.token;
    const admin = entrar(ENV.ADMIN_USER, ENV.ADMIN_PASSWORD).body.token;
    assert.ok(con(lector, 'GET').pasa);
    for (const method of ['POST', 'PUT', 'DELETE']) {
        assert.strictEqual(con(lector, method).status, 403, method);
        assert.ok(con(admin, method).pasa, method);
    }
});

test('tras 5 fallos se bloquea esa IP', () => {
    for (let i = 0; i < 5; i++) entrar(ENV.ADMIN_USER, 'mala', '10.9.9.9');
    assert.strictEqual(entrar(ENV.ADMIN_USER, ENV.ADMIN_PASSWORD, '10.9.9.9').status, 429);
    assert.ok(entrar(ENV.ADMIN_USER, ENV.ADMIN_PASSWORD, '10.9.9.8').body.token);
});

test('sin configurar, todo queda cerrado', () => {
    delete process.env.AUTH_SECRET;
    assert.strictEqual(run(requireAuth, {}).status, 503);
    assert.strictEqual(entrar(ENV.ADMIN_USER, ENV.ADMIN_PASSWORD).status, 503);
    process.env.AUTH_SECRET = ENV.AUTH_SECRET;
});

test('validación: acepta lo correcto y rechaza lo que no', () => {
    const validar = require('../src/middleware/validate');
    const ok = (entidad, body) => run(validar(entidad), { body }).pasa;

    assert.ok(ok('sesion', { id_paciente: 1, escala_dolor_eva: 0, hora_inicio: '10:00', hora_fin: '10:45:00', observaciones_evolucion: null }));
    assert.ok(ok('paciente', { cedula: 1098765432, email: 'a@b.co', fecha_nacimiento: '1990-01-31', genero: 'F' }));
    assert.ok(ok('servicio', { costo: 0, duracion_minutos: '45' }));

    const malos = [
        ['sesion', { escala_dolor_eva: 11 }],
        ['sesion', { escala_dolor_eva: '' }],
        ['sesion', { id_paciente: 'uno' }],
        ['sesion', { fecha_sesion: '2026-02-30' }],
        ['sesion', { hora_inicio: '25:00' }],
        ['sesion', { estado_sesion: 'Hecha' }],
        ['sesion', { hora_inicio: '11:00', hora_fin: '10:00' }],
        ['paciente', { email: 'sin-arroba' }],
        ['paciente', { fecha_nacimiento: '2999-01-01' }],
        ['paciente', { nombres: 'x'.repeat(81) }],
        ['paciente', { nombres: { a: 1 } }],
        ['servicio', { costo: -1 }],
        ['servicio', { costo: null }],
        ['sede', { capacidad_boxes: 2.5 }],
        ['historia', { total_sesiones_prescritas: -3 }],
        ['fisioterapeuta', { anios_experiencia: true }]
    ];
    for (const [entidad, body] of malos) {
        const r = run(validar(entidad), { body });
        assert.strictEqual(r.status, 400, `${entidad} ${JSON.stringify(body)}`);
    }
});

test('sesión: no cruza pacientes ni solapa horarios', () => {
    const Sesion = require('../src/models/sesionModel');
    const controller = require('../src/controllers/sesionController');
    Sesion.create = (data, cb) => cb(null, data);
    const body = {
        codigo_sesion: 'S', id_paciente: 1, id_fisioterapeuta: 1, id_servicio: 1, id_sede: 1,
        id_historia: 1, fecha_sesion: '2026-12-20', hora_inicio: '10:00', hora_fin: '10:45'
    };
    const crear = (row) => { dbRow = row; return run((req, res) => controller.createSesion(req, res), { body }).status; };

    assert.strictEqual(crear({ paciente_historia: 1, solapada: 0 }), 201);
    assert.strictEqual(crear({ paciente_historia: 2, solapada: 0 }), 400);
    assert.strictEqual(crear({ paciente_historia: 1, solapada: 1 }), 409);
});
