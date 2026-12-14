// Comprueba tipo, formato y rango de los campos enviados.
// Los campos obligatorios los siguen exigiendo los controladores.
const texto = (max) => (v) =>
    (typeof v === 'string' || typeof v === 'number') && String(v).trim() !== '' && String(v).length <= max;
const entero = (min, max = 2147483647) => (v) =>
    (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isInteger(Number(v)) && v >= min && v <= max;
const decimal = (v) =>
    (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number(v) >= 0 && Number(v) <= 99999999.99;
const unoDe = (...opciones) => (v) => opciones.includes(v);
const fecha = (v) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
};
const nacimiento = (v) => fecha(v) && new Date(`${v}T00:00:00Z`) <= new Date();
const hora = (v) => /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v);
const email = (v) => texto(100)(v) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const opcional = (v) => v === null || (typeof v === 'string' && v.length <= 65535);
const largo = texto(65535);
const id = entero(1);
const activo = unoDe('Activo', 'Inactivo');

const ESQUEMAS = {
    paciente: {
        cedula: texto(20), nombres: texto(80), apellidos: texto(80), telefono: texto(20), email,
        fecha_nacimiento: nacimiento, genero: unoDe('M', 'F', 'Otro'), eps: texto(60), estado: activo
    },
    fisioterapeuta: {
        tarjeta_profesional: texto(30), nombres: texto(80), apellidos: texto(80), especialidad: texto(100),
        telefono: texto(20), email, anios_experiencia: entero(0, 80), estado: activo
    },
    servicio: {
        codigo_servicio: texto(20), nombre_servicio: texto(100), descripcion: largo, duracion_minutos: entero(1, 600),
        costo: decimal, modalidad: unoDe('Presencial', 'Domiciliaria', 'Gimnasio Terapéutico'), estado: activo
    },
    sede: {
        codigo_sede: texto(20), nombre_sede: texto(100), ciudad: texto(60), direccion: texto(150), telefono: texto(20),
        capacidad_boxes: entero(0, 500), estado: unoDe('Operativa', 'En Mantenimiento', 'Cerrada')
    },
    historia: {
        numero_expediente: texto(30), id_paciente: id, fecha_apertura: fecha, diagnostico_cie: texto(80),
        motivo_consulta: largo, antecedentes_medicos: largo, total_sesiones_prescritas: entero(0, 500),
        estado: unoDe('En Tratamiento', 'De Alta', 'Suspendido')
    },
    sesion: {
        codigo_sesion: texto(30), id_paciente: id, id_fisioterapeuta: id, id_servicio: id, id_sede: id, id_historia: id,
        fecha_sesion: fecha, hora_inicio: hora, hora_fin: hora, numero_sesion: entero(1, 500),
        escala_dolor_eva: entero(0, 10), observaciones_evolucion: opcional,
        estado_sesion: unoDe('Programada', 'Realizada', 'Cancelada', 'Reprogramada')
    }
};

module.exports = (entidad) => (req, res, next) => {
    const body = req.body || {};
    const invalidos = Object.entries(ESQUEMAS[entidad])
        .filter(([campo, esValido]) => body[campo] !== undefined && !esValido(body[campo]))
        .map(([campo]) => campo);

    const { hora_inicio: inicio, hora_fin: fin } = body;
    if (hora(inicio) && hora(fin) && fin.padEnd(8, ':00') <= inicio.padEnd(8, ':00')) invalidos.push('hora_fin');

    if (invalidos.length) {
        return res.status(400).json({ success: false, message: `Campos no válidos: ${invalidos.join(', ')}.`, campos: invalidos });
    }
    next();
};
