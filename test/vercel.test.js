// Requisitos para desplegar en Vercel, sin base de datos ni dependencias: `npm test`
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

test('el portal no depende de public/ ni de express.static', () => {
    assert.ok(fs.existsSync(path.join(root, 'portal/index.html')));
    assert.ok(!fs.existsSync(path.join(root, 'public')));
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'index.js'), 'utf8'), /express\.static/);
});

test('el portal se lee con fs, para que Vercel lo incluya en la función', () => {
    assert.match(fs.readFileSync(path.join(root, 'index.js'), 'utf8'), /fs\.readFileSync\(path\.join\(__dirname, 'portal', 'index\.html'\)/);
});
