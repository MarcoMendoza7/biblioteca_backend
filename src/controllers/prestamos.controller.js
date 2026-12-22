const db = require('../config/bd');

const crearPrestamo = async (req, res) => {
  try {
    let { codigoUsuario, materialId, rfidTagLibro, tipoPrestamo, personalBiblioteca, condicionesInicio } = req.body || {};
    if (!codigoUsuario || !materialId) {
      return res.status(400).send({ ok: false, error: 'Los campos codigoUsuario y materialId son obligatorios' });
    }
    codigoUsuario = String(codigoUsuario).trim();
    const codigoLibro = String(materialId).trim();
    if (rfidTagLibro) rfidTagLibro = String(rfidTagLibro).trim();
    if (tipoPrestamo) tipoPrestamo = String(tipoPrestamo).trim().toUpperCase();
    if (personalBiblioteca) personalBiblioteca = String(personalBiblioteca).trim();
    if (condicionesInicio) condicionesInicio = String(condicionesInicio).trim().toUpperCase();
    const usuario = await db.usuario.findUnique({ where: { codigoUsuario } });
    if (!usuario) {
      return res.status(404).send({ ok: false, error: 'Usuario no encontrado' });
    }
    if (usuario.estadoUsuario !== 'ACTIVO') {
      return res.status(403).send({ ok: false, error: 'Usuario no esta ACTIVO' });
    }
    const activos = await db.prestamo.count({ where: { codigoUsuario, estadoPrestamo: 'ACTIVO' } });
    if (activos >= 4) {
      return res.status(409).send({ ok: false, error: 'Usuario ya tiene 4 prestamos activos' });
    }
    const libro = await db.materialBibliografico.findUnique({ where: { materialId: codigoLibro } });
    if (!libro) {
      return res.status(404).send({ ok: false, error: 'Libro no encontrado' });
    }
    if (libro.estadoMaterial !== 'ACTIVO') {
      return res.status(403).send({ ok: false, error: 'Libro no esta ACTIVO' });
    }
    if (libro.cantidadDisponible <= 0) {
      return res.status(409).send({ ok: false, error: 'Libro sin ejemplares disponibles' });
    }
    let tipoFinal = 'DOMICILIO';
    if (tipoPrestamo === 'SALA' || tipoPrestamo === 'DOMICILIO') tipoFinal = tipoPrestamo;
    if (tipoPrestamo === 'INTERNO') tipoFinal = 'SALA';
    if (tipoPrestamo === 'EXTERNO') tipoFinal = 'DOMICILIO';
    let condicionesFinal = 'BUENO';
    if (condicionesInicio === 'EXCELENTE' || condicionesInicio === 'BUENO' || condicionesInicio === 'CON_DETALLES' || condicionesInicio === 'DANADO') condicionesFinal = condicionesInicio;
    const totalPrestamos = await db.prestamo.count();
    const idPrestamo = 'P' + String(totalPrestamos + 1).padStart(3, '0');
    const fechaPrestamo = new Date();
    const fechaLimite = new Date(fechaPrestamo);
    fechaLimite.setDate(fechaLimite.getDate() + 7);
    const prestamo = await db.prestamo.create({
      data: {
        idPrestamo,
        usuarioId: usuario.id,
        codigoUsuario,
        materialId: libro.id,
        rfidTagLibro: rfidTagLibro || libro.rfidTagLibro,
        personalBiblioteca: personalBiblioteca || (req.usuario && (req.usuario.nombre || req.usuario.login)) || 'ADMIN',
        fechaPrestamo,
        fechaLimite,
        tipoPrestamo: tipoFinal,
        condicionesInicio: condicionesFinal,
        estadoPrestamo: 'ACTIVO',
        renovacion: 0
      }
    });
    await db.materialBibliografico.update({
      where: { materialId: codigoLibro },
      data: { cantidadDisponible: libro.cantidadDisponible - 1 }
    });
    return res.status(201).send({ ok: true, mensaje: 'Prestamo creado exitosamente', prestamo });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

const consultarPrestamos = async (req, res) => {
  try {
    const { codigoUsuario, materialId, estadoPrestamo } = req.query;
    const where = {};
    if (codigoUsuario) where.codigoUsuario = String(codigoUsuario).trim();
    if (materialId) {
      const libro = await db.materialBibliografico.findUnique({ where: { materialId: String(materialId).trim() } });
      if (libro) where.materialId = libro.id;
      else where.materialId = -1;
    }
    if (estadoPrestamo) where.estadoPrestamo = String(estadoPrestamo).trim().toUpperCase();
    else where.estadoPrestamo = 'ACTIVO';
    const prestamos = await db.prestamo.findMany({ where, orderBy: { fechaPrestamo: 'desc' } });
    return res.status(200).send({ ok: true, total: prestamos.length, prestamos });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

module.exports = { crearPrestamo, consultarPrestamos };