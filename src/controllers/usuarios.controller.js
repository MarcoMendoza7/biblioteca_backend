const prisma = require('../config/bd');

const consultarUsuarios = async (req, res, next) => {
  try {
    const { codigoUsuario, tipoUsuario, estadoUsuario, carreraArea } = req.query;

    const where = {};

    if (codigoUsuario) {
      where.codigoUsuario = String(codigoUsuario).trim();
    }

    if (tipoUsuario) {
      where.tipoUsuario = String(tipoUsuario).trim();
    }

    if (estadoUsuario) {
      where.estadoUsuario = String(estadoUsuario).trim();
    }

    if (carreraArea) {
      where.carreraArea = String(carreraArea).trim();
    }

    const usuarios = await prisma.usuario.findMany({
      where,
      orderBy: { nombre: 'asc' }
    });

    return res.status(200).json({
      ok: true,
      total: usuarios.length,
      usuarios
    });
  } catch (error) {
    next(error);
  }
};

const actualizarUsuario = async (req, res, next) => {
  try {
    const codigo = String(req.params.codigoUsuario).trim();
    const { rfidTag, nombre, tipoUsuario, carreraArea, estadoUsuario } = req.body;

    const existente = await prisma.usuario.findUnique({
      where: { codigoUsuario: codigo }
    });

    if (!existente) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado' });
    }

    if (nombre !== undefined && String(nombre).trim() === '') {
      return res.status(400).json({ ok: false, error: 'El nombre no puede estar vacio' });
    }

    const datos = {};

    if (rfidTag !== undefined) {
      datos.rfidTag = rfidTag === null || String(rfidTag).trim() === '' ? null : String(rfidTag).trim();
    }

    if (nombre !== undefined) {
      datos.nombre = String(nombre).trim();
    }

    if (tipoUsuario !== undefined) {
      datos.tipoUsuario = tipoUsuario;
    }

    if (carreraArea !== undefined) {
      datos.carreraArea = carreraArea === null ? null : String(carreraArea).trim();
    }

    if (estadoUsuario !== undefined) {
      datos.estadoUsuario = estadoUsuario;
    }

    const actualizado = await prisma.usuario.update({
      where: { codigoUsuario: codigo },
      data: datos
    });

    return res.status(200).json({
      ok: true,
      mensaje: 'Usuario actualizado exitosamente',
      usuario: actualizado
    });
  } catch (error) {
    next(error);
  }
};

const cambiarEstadoUsuario = async (req, res, next) => {
  try {
    const codigo = String(req.params.codigoUsuario).trim();
    const { estadoUsuario } = req.body;

    if (estadoUsuario === undefined || String(estadoUsuario).trim() === '') {
      return res.status(400).json({ ok: false, error: 'El campo estadoUsuario es obligatorio' });
    }

    const existente = await prisma.usuario.findUnique({
      where: { codigoUsuario: codigo }
    });

    if (!existente) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado' });
    }

    const actualizado = await prisma.usuario.update({
      where: { codigoUsuario: codigo },
      data: { estadoUsuario: String(estadoUsuario).trim() }
    });

    return res.status(200).json({
      ok: true,
      mensaje: 'Estado del usuario actualizado exitosamente',
      usuario: actualizado
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { consultarUsuarios, actualizarUsuario, cambiarEstadoUsuario };