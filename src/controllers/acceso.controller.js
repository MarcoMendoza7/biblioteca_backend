const prisma = require('../config/bd');

const registrarAcceso = async (req, res, next) => {
  try {
    const { rfidTag, codigoUsuario, idTemporal, nombre, tipoUsuario, carreraArea, motivo } = req.body;

    const rfidLimpio = rfidTag ? String(rfidTag).trim() : '';
    const codigoLimpio = codigoUsuario ? String(codigoUsuario).trim() : '';
    const temporalLimpio = idTemporal ? String(idTemporal).trim() : '';
    const nombreLimpio = nombre ? String(nombre).trim() : '';
    const motivoLimpio = motivo ? String(motivo).trim() : '';

    if (rfidLimpio === '' && codigoLimpio === '' && temporalLimpio === '') {
      return res.status(400).json({ ok: false, error: 'Se requiere rfidTag, codigoUsuario o idTemporal' });
    }

    let usuario = null;

    if (rfidLimpio !== '') {
      usuario = await prisma.usuario.findFirst({ where: { rfidTag: rfidLimpio } });
    }

    if (!usuario && codigoLimpio !== '') {
      usuario = await prisma.usuario.findUnique({ where: { codigoUsuario: codigoLimpio } });
    }

    if (!usuario && temporalLimpio === '') {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado con el rfidTag o codigoUsuario proporcionado' });
    }

    if (usuario && (usuario.estadoUsuario === 'SUSPENDIDO' || usuario.estadoUsuario === 'BAJA')) {
      return res.status(403).json({ ok: false, error: 'Usuario suspendido o dado de baja' });
    }

    const identificador = usuario ? usuario.codigoUsuario : temporalLimpio;

    const accesoAbierto = await prisma.bitacoraAcceso.findFirst({
      where: {
        OR: [
          { codigoUsuario: identificador },
          { rfidTag: rfidLimpio !== '' ? rfidLimpio : undefined },
          { idTemporal: temporalLimpio !== '' ? temporalLimpio : undefined }
        ],
        fechaSalida: null
      },
      orderBy: { fechaEntrada: 'desc' }
    });

    if (accesoAbierto) {
      const fechaSalida = new Date();
      const tiempoEstancia = Math.floor((fechaSalida - accesoAbierto.fechaEntrada) / 60000);

      const salida = await prisma.bitacoraAcceso.update({
        where: { id: accesoAbierto.id },
        data: { fechaSalida, tiempoEstancia }
      });

      return res.status(200).json({
        ok: true,
        mensaje: 'Salida registrada exitosamente',
        tipo: 'SALIDA',
        acceso: salida
      });
    }

    const entrada = await prisma.bitacoraAcceso.create({
      data: {
        rfidTag: rfidLimpio !== '' ? rfidLimpio : null,
        codigoUsuario: usuario ? usuario.codigoUsuario : (codigoLimpio !== '' ? codigoLimpio : null),
        idTemporal: usuario ? null : (temporalLimpio !== '' ? temporalLimpio : null),
        nombre: usuario ? usuario.nombre : (nombreLimpio !== '' ? nombreLimpio : null),
        tipoUsuario: usuario ? usuario.tipoUsuario : (tipoUsuario || null),
        carreraArea: usuario ? usuario.carreraArea : (carreraArea ? String(carreraArea).trim() : null),
        motivo: motivoLimpio !== '' ? motivoLimpio : null,
        fechaEntrada: new Date()
      }
    });

    return res.status(201).json({
      ok: true,
      mensaje: 'Entrada registrada exitosamente',
      tipo: 'ENTRADA',
      acceso: entrada
    });
  } catch (error) {
    next(error);
  }
};

const consultarBitacora = async (req, res, next) => {
  try {
    const { codigoUsuario, rfidTag, tipoUsuario, fechaInicio, fechaFin } = req.query;

    const where = {};

    if (codigoUsuario) {
      where.codigoUsuario = String(codigoUsuario).trim();
    }

    if (rfidTag) {
      where.rfidTag = String(rfidTag).trim();
    }

    if (tipoUsuario) {
      where.tipoUsuario = String(tipoUsuario).trim();
    }

    if (fechaInicio || fechaFin) {
      where.fechaEntrada = {};
      if (fechaInicio) {
        where.fechaEntrada.gte = new Date(fechaInicio);
      }
      if (fechaFin) {
        where.fechaEntrada.lte = new Date(fechaFin + 'T23:59:59.999Z');
      }
    }

    const bitacora = await prisma.bitacoraAcceso.findMany({
      where,
      orderBy: { fechaEntrada: 'desc' }
    });

    return res.status(200).json({
      ok: true,
      total: bitacora.length,
      bitacora
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { registrarAcceso, consultarBitacora };