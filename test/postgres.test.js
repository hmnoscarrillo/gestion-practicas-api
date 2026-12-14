// La conexión traduce PostgreSQL al contrato que usan modelos y controladores. Sin base ni dependencias.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const Module = require('module');

const dbConfigPath = path.join(__dirname, '..', 'src/config/dbConfig.js');

// Carga dbConfig con un `pg` falso; `responder` decide qué devuelve cada consulta
function cargar(responder) {
    const enviado = {};
    class Pool {
        constructor(opciones) { enviado.opciones = opciones; }
        query(text, values, cb) {
            Object.assign(enviado, { text, values });
            const [err, res] = responder(text);
            cb(err, res);
        }
        connect() {}
    }
    const original = Module._load;
    Module._load = function (nombre, ...resto) {
        if (nombre === 'pg') return { Pool, types: { setTypeParser: (oid, fn) => { enviado.parser = [oid, fn]; } } };
        if (nombre === 'dotenv') return { config() {} };
        return original.call(this, nombre, ...resto);
    };
    try {
        delete require.cache[dbConfigPath];
        return { db: require(dbConfigPath), enviado };
    } finally {
        Module._load = original;
        delete require.cache[dbConfigPath];
    }
}
const pedir = (db, ...args) => new Promise((resolve) => db.query(...args, (err, res) => resolve({ err, res })));

test('usa DATABASE_URL y entrega las fechas como texto', () => {
    process.env.DATABASE_URL = 'postgres://ejemplo/base';
    const { enviado } = cargar(() => [null, {}]);
    delete process.env.DATABASE_URL;
    assert.strictEqual(enviado.opciones.connectionString, 'postgres://ejemplo/base');
    assert.strictEqual(enviado.parser[0], 1082);
    assert.strictEqual(enviado.parser[1]('2026-01-31'), '2026-01-31');
});

test('convierte ? en $n y devuelve filas en un SELECT', async () => {
    const { db, enviado } = cargar(() => [null, { command: 'SELECT', rows: [{ a: 1 }] }]);
    const { res } = await pedir(db, 'SELECT * FROM t WHERE a = ? AND b = ?', [1, 2]);
    assert.strictEqual(enviado.text, 'SELECT * FROM t WHERE a = $1 AND b = $2');
    assert.deepStrictEqual(res, [{ a: 1 }]);
});

test('un INSERT devuelve insertId', async () => {
    const { db, enviado } = cargar(() => [null, { command: 'INSERT', rowCount: 1, rows: [{ id_sede: 7, ciudad: 'Cali' }] }]);
    const { res } = await pedir(db, 'INSERT INTO sedes (ciudad) VALUES (?)', ['Cali']);
    assert.match(enviado.text, /VALUES \(\$1\) RETURNING \*$/);
    assert.strictEqual(res.insertId, 7);
});

test('traduce los errores a los códigos que esperan los controladores', async () => {
    const falla = async (code, sql) => (await pedir(cargar(() => [{ code }]).db, sql, [1])).err.code;
    assert.strictEqual(await falla('23505', 'INSERT INTO t VALUES (?)'), 'ER_DUP_ENTRY');
    assert.strictEqual(await falla('23503', 'UPDATE t SET a = ?'), 'ER_NO_REFERENCED_ROW_2');
    assert.strictEqual(await falla('23503', 'DELETE FROM t WHERE a = ?'), 'ER_ROW_IS_REFERENCED_2');
});

test('un id que no es número no encuentra nada (404, no 500)', async () => {
    const { db } = cargar(() => [{ code: '22P02' }]);
    const { err, res } = await pedir(db, 'SELECT * FROM t WHERE id = ?', ['abc']);
    assert.strictEqual(err, null);
    assert.deepStrictEqual(res, []);
});

test('PostgreSQL 18 avisa de ON DELETE RESTRICT con 23001', async () => {
    const { db } = cargar(() => [{ code: '23001' }]);
    const { err } = await pedir(db, 'DELETE FROM t WHERE a = ?', [1]);
    assert.strictEqual(err.code, 'ER_ROW_IS_REFERENCED_2');
});

test('las claves de texto son únicas sin distinguir mayúsculas, como en MySQL', () => {
    const esquema = require('fs').readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
    const unicas = [...esquema.matchAll(/^\s+(\w+) VARCHAR\(\d+\) NOT NULL UNIQUE/gm)].map((m) => m[1]);
    assert.strictEqual(unicas.length, 8);
    for (const columna of new Set(unicas)) {
        const indices = [...esquema.matchAll(new RegExp(`^CREATE UNIQUE INDEX .*\\(LOWER\\(${columna}\\)\\);`, 'gm'))];
        assert.strictEqual(indices.length, unicas.filter((c) => c === columna).length, columna);
    }
});
