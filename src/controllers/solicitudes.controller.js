const db = require("../config/bd");

const limpiar = (valor) => {
  if (typeof valor !== "string") return valor;
  return valor.trim().replace(/\s+/g, " ");
};

const ESTADOS = {
  PENDIENTE: "PENDIENTE",
  EN_TRAMITE: "EN_TRAMITE",
  EN_REVISION: "EN_TRAMITE",
  APROBADA: "APROBADA",
  RECHAZADA: "RECHAZADA",
  ATENDIDA: "ATENDIDA"
};

const crearSolicitud = async (req, res) => {
  try {
    const usuarioId = Number(req.body.usuarioId) || null;
    const codigoUsuario = limpiar(req.body.matriculaSolicitante || req.body.codigoUsuario);
    const nombreSolicitante = limpiar(req.body.nombreSolicitante);
    const personalBiblioteca = limpiar(req.body.personalBiblioteca);
    const titulo = limpiar(req.body.tituloSolicitado || req.body.titulo);
    const autor = limpiar(req.body.autor);
    const carreraArea = limpiar(req.body.carreraAreaSolicitante || req.body.carreraArea);
    const motivo = limpiar(req.body.motivo);
    const observacion = limpiar(req.body.observaciones || req.body.observacion);
    if (!titulo) {
      return res.status(400).json({ ok: false, error: "El campo titulo es obligatorio" });
    }
    if (!autor) {
      return res.status(400).json({ ok: false, error: "El campo autor es obligatorio" });
    }
    if (!motivo) {
      return res.status(400).json({ ok: false, error: "El campo motivo es obligatorio" });
    }
    let usuario = null;
    if (usuarioId) {
      usuario = await db.usuario.findUnique({ where: { id: usuarioId } });
    } else if (codigoUsuario) {
      usuario = await db.usuario.findUnique({ where: { codigoUsuario } });
    }
    if ((usuarioId || codigoUsuario) && !usuario) {
      return res.status(404).json({ ok: false, error: "Usuario solicitante no encontrado" });
    }
    const nombreCompleto = usuario
      ? [usuario.nombre, usuario.apellido1, usuario.apellido2].filter(Boolean).join(" ")
      : nombreSolicitante;
    const idSolicitud = "SOL-" + Date.now();
    const solicitud = await db.solicitudMaterial.create({
      data: {
        idSolicitud,
        usuarioId: usuario ? usuario.id : null,
        codigoUsuario: usuario ? usuario.codigoUsuario : codigoUsuario || null,
        nombreSolicitante: nombreCompleto || null,
        personalBiblioteca: personalBiblioteca || null,
        titulo,
        autor,
        carreraArea: carreraArea || (usuario ? usuario.carreraArea : null),
        motivo,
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
    if (req.query.estadoSolicitud) where.estadoSolicitud = ESTADOS[limpiar(req.query.estadoSolicitud)] || limpiar(req.query.estadoSolicitud);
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
    const estadoRecibido = limpiar(req.body.estadoSolicitud || req.body.estado);
    const observacion = limpiar(req.body.observaciones || req.body.observacion);
    if (!estadoRecibido) {
      return res.status(400).json({ ok: false, error: "El campo estadoSolicitud es obligatorio" });
    }
    const estadoSolicitud = ESTADOS[estadoRecibido];
    if (!estadoSolicitud) {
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