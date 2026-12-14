// Requisitos para desplegar en Vercel, sin base de datos ni dependencias: `npm test`
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');

const root = path.join(__dirname, '..');
const dbConfigPath = path.join(root, 'src/config/dbConfig.js');

// Carga dbConfig con un mysql2 falso y devuelve las opciones que recibe el pool
function opcionesDelPool(env) {
    const original = Module._load;
    const antes = { ...process.env };
    let opciones;
    Module._load = function (nombre, ...resto) {
        if (nombre === 'mysql2') return { createPool: (o) => { opciones = o; return { getConnection() {} }; } };
        if (nombre === 'dotenv') return { config() {} };
        return original.call(this, nombre, ...resto);
    };
    try {
        Object.assign(process.env, env);
        delete require.cache[dbConfigPath];
        require(dbConfigPath);
    } finally {
        Module._load = original;
        process.env = antes;
        delete require.cache[dbConfigPath];
    }
    return opciones;
}

test('la conexión cifrada se activa con DB_SSL y verifica el certificado', () => {
    assert.strictEqual(opcionesDelPool({ DB_SSL: '' }).ssl, undefined);
    const { ssl } = opcionesDelPool({ DB_SSL: 'true', DB_CA: '' });
    assert.strictEqual(ssl.rejectUnauthorized, true);
    assert.strictEqual(ssl.ca, undefined);
    assert.strictEqual(opcionesDelPool({ DB_SSL: 'true', DB_CA: 'certificado' }).ssl.ca, 'certificado');
});

test('el portal no depende de public/ ni de express.static', () => {
    assert.ok(fs.existsSync(path.join(root, 'portal/index.html')));
    assert.ok(!fs.existsSync(path.join(root, 'public')));
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'index.js'), 'utf8'), /express\.static/);
});

test('el portal se lee con fs, para que Vercel lo incluya en la función', () => {
    assert.match(fs.readFileSync(path.join(root, 'index.js'), 'utf8'), /fs\.readFileSync\(path\.join\(__dirname, 'portal', 'index\.html'\)/);
});
