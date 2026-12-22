const db = require("../config/bd");

const limpiar = (valor) => {
  if (typeof valor !== "string") return valor;
  return valor.trim().replace(/\s+/g, " ");
};

const crearSolicitud = async (req, res) => {
  try {
    const codigoUsuario = limpiar(req.body.codigoUsuario);
    const personalBiblioteca = limpiar(req.body.personalBiblioteca);
    const titulo = limpiar(req.body.titulo);
    const autor = limpiar(req.body.autor);
    const carreraArea = limpiar(req.body.carreraArea);
    const motivo = limpiar(req.body.motivo);
    const observacion = limpiar(req.body.observacion);
    if (!titulo) {
      return res.status(400).json({ ok: false, error: "El campo titulo es obligatorio" });
    }
    const idSolicitud = "SOL" + Date.now();
    const solicitud = await db.solicitudMaterial.create({
      data: {
        idSolicitud,
        codigoUsuario: codigoUsuario || null,
        personalBiblioteca: personalBiblioteca || null,
        titulo,
        autor: autor || null,
        carreraArea: carreraArea || null,
        motivo: motivo || null,
        estadoSolicitud: "PENDIENTE",
        observacion: observacion || null
      }
    });
    return res.status(201).json({ ok: true, mensaje: "Solicitud creada exitosamente", solicitud });
  } catch (error) {
    return res.status(500).json({ ok: false, error: "Error interno del servidor" });
  }
};

const listarSolicitudes = async (req, res) => {
  try {
    const where = {};
    if (req.query.codigoUsuario) where.codigoUsuario = limpiar(req.query.codigoUsuario);
    if (req.query.estadoSolicitud) where.estadoSolicitud = limpiar(req.query.estadoSolicitud);
    if (req.query.carreraArea) where.carreraArea = limpiar(req.query.carreraArea);
    if (req.query.titulo) where.titulo = { contains: limpiar(req.query.titulo), mode: "insensitive" };
    const solicitudes = await db.solicitudMaterial.findMany({
      where,
      orderBy: { id: "desc" }
    });
    return res.status(200).json({ ok: true, total: solicitudes.length, solicitudes });
  } catch (error) {
    return res.status(500).json({ ok: false, error: "Error interno del servidor" });
  }
};

const actualizarEstadoSolicitud = async (req, res) => {
  try {
    const idSolicitud = limpiar(req.params.idSolicitud);
    const estadoSolicitud = limpiar(req.body.estadoSolicitud);
    const observacion = limpiar(req.body.observacion);
    const estadosValidos = ["PENDIENTE", "EN_TRAMITE", "APROBADA", "RECHAZADA"];
    if (!estadoSolicitud) {
      return res.status(400).json({ ok: false, error: "El campo estadoSolicitud es obligatorio" });
    }
    if (!estadosValidos.includes(estadoSolicitud)) {
      return res.status(400).json({ ok: false, error: "Estado de solicitud no valido" });
    }
    const existente = await db.solicitudMaterial.findUnique({ where: { idSolicitud } });
    if (!existente) {
      return res.status(404).json({ ok: false, error: "Solicitud no encontrada" });
    }
    const solicitud = await db.solicitudMaterial.update({
      where: { idSolicitud },
      data: {
        estadoSolicitud,
        observacion: observacion !== undefined ? observacion : existente.observacion,
        fechaActualizacion: new Date()
      }
    });
    return res.status(200).json({ ok: true, mensaje: "Estado de solicitud actualizado exitosamente", solicitud });
  } catch (error) {
    return res.status(500).json({ ok: false, error: "Error interno del servidor" });
  }
};

module.exports = { crearSolicitud, listarSolicitudes, actualizarEstadoSolicitud };