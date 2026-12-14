require('dotenv').config();
const { Pool, types } = require('pg');

// Las columnas DATE viajan como 'AAAA-MM-DD', sin hora ni zona horaria
types.setTypeParser(1082, (valor) => valor);

// DATABASE_URL (la da Neon, con TLS incluido). Sin ella, pg usa PGHOST, PGUSER, PGPASSWORD, etc.
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

// Modelos y controladores usan `?`, `insertId` y los códigos ER_*: aquí se traducen
function traducirError(err, sql) {
    if (err.code === '23505') err.code = 'ER_DUP_ENTRY';
    if (err.code === '23001') err.code = 'ER_ROW_IS_REFERENCED_2'; // ON DELETE RESTRICT en PostgreSQL 18
    if (err.code === '23503') err.code = /^\s*DELETE/i.test(sql) ? 'ER_ROW_IS_REFERENCED_2' : 'ER_NO_REFERENCED_ROW_2';
    return err;
}

function query(sql, values, callback) {
    if (typeof values === 'function') [callback, values] = [values, undefined];
    let n = 0;
    let text = values ? sql.replace(/\?/g, () => `$${++n}`) : sql;
    const esInsert = values && /^\s*INSERT/i.test(text);
    if (esInsert) text += ' RETURNING *';

    pool.query(text, values, (err, result) => {
        if (err) {
            // Un id de ruta que no es un número válido no encuentra nada
            if (/^\s*SELECT/i.test(sql) && ['22P02', '22003'].includes(err.code)) return callback(null, []);
            return callback(traducirError(err, sql));
        }
        if (result.command === 'SELECT') return callback(null, result.rows);
        // La clave primaria es la primera columna de cada tabla
        callback(null, { insertId: esInsert ? Object.values(result.rows[0])[0] : undefined, affectedRows: result.rowCount });
    });
}

module.exports = { query, end: (callback) => pool.end(callback) };
