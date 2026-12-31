const prisma = require('../config/bd');

const TIPOS_ACTIVIDAD = [
  'Consulta de material',
  'Uso de computadora',
  'Estudio en sala',
  'Investigación',
  'Otra',
];

function formatearActividad(actividad) {
  const fechaHora = new Date(actividad.fechaHora);

  return {
    id: String(actividad.id),
    usuarioId: actividad.usuarioId,
    matricula: actividad.matricula,
    nombreCompleto: actividad.nombreCompleto,
    tipoActividad: actividad.tipoActividad,
    descripcion: actividad.descripcion,
    material: actividad.material || undefined,
    fecha: fechaHora.toLocaleDateString('es-MX', {
      timeZone: 'America/Mexico_City',
    }),
    hora: fechaHora.toLocaleTimeString('es-MX', {
      timeZone: 'America/Mexico_City',
    }),
    fechaHora: actividad.fechaHora,
  };
}

async function consultarActividades(req, res) {
  try {
    const busqueda = String(req.query.busqueda || '').trim();
    const fechaInicio = String(req.query.fechaInicio || '').trim();
    const fechaFin = String(req.query.fechaFin || '').trim();
    const where = {};

    if (fechaInicio || fechaFin) {
      where.fechaHora = {};

      if (fechaInicio) {
        where.fechaHora.gte = new Date(fechaInicio + 'T00:00:00-06:00');
      }

      if (fechaFin) {
        where.fechaHora.lte = new Date(fechaFin + 'T23:59:59.999-06:00');
      }
    }

    if (busqueda) {
      where.OR = [
        { nombreCompleto: { contains: busqueda, mode: 'insensitive' } },
        { matricula: { contains: busqueda, mode: 'insensitive' } },
        { tipoActividad: { contains: busqueda, mode: 'insensitive' } },
        { descripcion: { contains: busqueda, mode: 'insensitive' } },
        { material: { contains: busqueda, mode: 'insensitive' } },
      ];
    }

    const actividades = await prisma.actividadRealizada.findMany({
      where,
      orderBy: { fechaHora: 'desc' },
    });

    return res.status(200).json({
      ok: true,
      actividades: actividades.map(formatearActividad),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      ok: false,
      error: 'Error al consultar las actividades',
    });
  }
}

async function registrarActividad(req, res) {
  try {
    const usuarioId = Number(req.body.usuarioId);
    const matricula = String(req.body.matricula || '').trim();
    const nombreCompleto = String(req.body.nombreCompleto || '').trim();
    const tipoActividad = String(req.body.tipoActividad || '').trim();
    const descripcion = String(req.body.descripcion || '').trim();
    const material = String(req.body.material || '').trim();

    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      return res.status(400).json({
        ok: false,
        error: 'Se requiere un usuario válido',
      });
    }

    if (!matricula || !nombreCompleto) {
      return res.status(400).json({
        ok: false,
        error: 'Se requiere la matrícula y el nombre del usuario',
      });
    }

    if (!TIPOS_ACTIVIDAD.includes(tipoActividad)) {
      return res.status(400).json({
        ok: false,
        error: 'Tipo de actividad no válido',
      });
    }

    if (!descripcion) {
      return res.status(400).json({
        ok: false,
        error: 'La descripción es obligatoria',
      });
    }

    const usuario = await prisma.usuario.findUnique({
      where: { id: usuarioId },
    });

    if (!usuario) {
      return res.status(404).json({
        ok: false,
        error: 'Usuario no encontrado',
      });
    }

    if (
      usuario.estadoUsuario === 'SUSPENDIDO' ||
      usuario.estadoUsuario === 'INACTIVO'
    ) {
      return res.status(400).json({
        ok: false,
        error: 'No puedes registrar actividades de un usuario inactivo',
      });
    }

    const actividad = await prisma.actividadRealizada.create({
      data: {
        usuarioId,
        matricula,
        nombreCompleto,
        tipoActividad,
        descripcion,
        material: material || null,
      },
    });

    return res.status(201).json({
      ok: true,
      mensaje: 'Actividad registrada correctamente',
      actividad: formatearActividad(actividad),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      ok: false,
      error: 'Error al registrar la actividad',
    });
  }
}

module.exports = {
  consultarActividades,
  registrarActividad,
};