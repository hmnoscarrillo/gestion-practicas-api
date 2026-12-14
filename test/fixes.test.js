// Pruebas sin base de datos ni dependencias: `npm test`
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// Sustituye el pool de MySQL por uno falso que registra las consultas
let queries = [];
let rowsForCheck = [];
const dbPath = path.join(root, 'src/config/dbConfig.js');
require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
        query: (sql, values, cb) => {
            const done = typeof values === 'function' ? values : cb;
            queries.push({ sql, values });
            done(null, sql.includes('information_schema') ? rowsForCheck : { insertId: 1 });
        }
    }
};

test('un 0 enviado al crear se guarda como 0', () => {
    const cases = [
        ['sesionModel', { escala_dolor_eva: 0, numero_sesion: 0 }],
        ['sedeModel', { capacidad_boxes: 0 }],
        ['fisioterapeutaModel', { anios_experiencia: 0 }],
        ['historiaModel', { total_sesiones_prescritas: 0 }],
        ['servicioModel', { duracion_minutos: 0 }]
    ];
    for (const [name, data] of cases) {
        queries = [];
        require(`../src/models/${name}`).create(data, () => {});
        const zeros = queries[0].values.filter((v) => v === 0).length;
        assert.strictEqual(zeros, Object.keys(data).length, name);
    }
});

test('PUT conserva los campos que no se envían', () => {
    const cases = [
        ['paciente', 'Paciente', 'cedula nombres apellidos telefono email fecha_nacimiento eps'],
        ['fisioterapeuta', 'Fisioterapeuta', 'tarjeta_profesional nombres apellidos especialidad telefono email'],
        ['servicio', 'Servicio', 'codigo_servicio nombre_servicio descripcion costo'],
        ['sede', 'Sede', 'codigo_sede nombre_sede ciudad direccion telefono'],
        ['historia', 'Historia', 'numero_expediente id_paciente fecha_apertura diagnostico_cie motivo_consulta antecedentes_medicos'],
        ['sesion', 'Sesion', 'codigo_sesion id_paciente id_fisioterapeuta id_servicio id_sede id_historia fecha_sesion hora_inicio hora_fin']
    ];
    for (const [file, suffix, required] of cases) {
        const Model = require(`../src/models/${file}Model`);
        let saved;
        Model.getById = (id, cb) => cb(null, { omitido: 'se conserva', [required.split(' ')[0]]: 'antes' });
        Model.update = (id, data, cb) => { saved = data; cb(null); };
        Model.comprobar = (data, id, cb) => cb(null, {});
        const body = Object.fromEntries(required.split(' ').map((k) => [k, 'nuevo']));
        const res = { status() { return this; }, json() {} };
        require(`../src/controllers/${file}Controller`)[`update${suffix}`]({ params: { id: '1' }, body }, res);
        assert.strictEqual(saved.omitido, 'se conserva', file);
        assert.strictEqual(saved[required.split(' ')[0]], 'nuevo', file);
    }
});

test('el arranque no borra tablas', () => {
    const initDb = require('../src/config/initDb');
    assert.doesNotMatch(read('schema.sql'), /^\s*(DROP|TRUNCATE)\b/im);

    // Base a medias: avisa y no ejecuta nada más
    queries = [];
    rowsForCheck = [{}, {}, {}];
    let error;
    initDb((e) => { error = e; });
    assert.strictEqual(queries.length, 1);
    assert.ok(error);

    // Base vacía: crea el esquema
    queries = [];
    rowsForCheck = [];
    initDb(() => {});
    assert.strictEqual(queries.length, 2);
});

test('no existe la ruta HTTP para reinicializar la base', () => {
    assert.doesNotMatch(read('index.js'), /init-db|forceReset/);
});

test('el portal escapa los datos de la API', async () => {
    const evil = '<img src=x onerror=alert(1)>';
    const row = new Proxy({}, { get: (_, k) => (k === 'costo' ? 1 : evil) });
    const elements = {};
    const element = () => ({
        innerHTML: '', textContent: '', style: {}, rows: [],
        appendChild(child) { this.rows.push(child); }
    });
    const context = {
        window: { location: { origin: '' } },
        sessionStorage: { getItem: () => 'token' },
        document: {
            addEventListener() {},
            createElement: element,
            getElementById: (id) => (elements[id] ||= element())
        },
        fetch: async () => ({ json: async () => ({ success: true, data: [row] }) })
    };
    vm.createContext(context);
    vm.runInContext(read('portal/index.html').match(/<script>([\s\S]*)<\/script>/)[1], context);

    context.renderSesiones([row]);
    const outputs = [elements.sesionesBody.rows[0].innerHTML];
    for (const view of ['Fisioterapeutas', 'Servicios', 'Sedes', 'Historias']) {
        await context[`fetch${view}`]();
        outputs.push(elements[`view-${view.toLowerCase()}`].innerHTML);
    }
    context.fetch = async () => { throw new Error(evil); };
    await context.fetchSedes();
    outputs.push(elements['view-sedes'].innerHTML);

    for (const out of outputs) {
        assert.doesNotMatch(out, /<img/);
        assert.match(out, /&lt;img/);
    }
});

test('las fechas se devuelven como AAAA-MM-DD, el mismo formato que se acepta', () => {
    assert.match(read('src/config/dbConfig.js'), /dateStrings:\s*\['DATE'\]/);
});
