const db = require("../config/bd");

async function listarAdeudos(req, res) {
  try {
    const { codigoUsuario, estadoAdeudo, semaforoAlerta } = req.query;
    const where = {};
    if (codigoUsuario) {
      where.codigoUsuario = String(codigoUsuario).trim();
    }
    if (estadoAdeudo) {
      where.estadoAdeudo = String(estadoAdeudo).trim().toUpperCase();
    }
    if (semaforoAlerta) {
      where.semaforoAlerta = String(semaforoAlerta).trim().toUpperCase();
    }
    const adeudos = await db.adeudoSancion.findMany({
      where: where,
      orderBy: { fechaVencimiento: "asc" }
    });
    return res.status(200).json({ ok: true, total: adeudos.length, adeudos });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

async function generarSancion(req, res) {
  try {
    const { idPrestamo, sanciones } = req.body || {};
    if (!idPrestamo || !String(idPrestamo).trim()) {
      return res.status(400).json({ ok: false, error: "El campo idPrestamo es obligatorio" });
    }
    const prestamo = await db.prestamo.findUnique({ where: { idPrestamo: String(idPrestamo).trim() } });
    if (!prestamo) {
      return res.status(404).json({ ok: false, error: "Prestamo no encontrado" });
    }
    if (prestamo.estadoPrestamo !== "ACTIVO") {
      return res.status(409).json({ ok: false, error: "El prestamo ya no esta activo" });
    }
    const hoy = new Date();
    let diasAtraso = 0;
    if (hoy > prestamo.fechaLimite) {
      diasAtraso = Math.ceil((hoy - prestamo.fechaLimite) / (1000 * 60 * 60 * 24));
    }
    if (diasAtraso <= 0) {
      return res.status(409).json({ ok: false, error: "El prestamo no tiene retraso" });
    }
    const existente = await db.adeudoSancion.findFirst({
      where: { prestamoId: prestamo.id, estadoAdeudo: "ACTIVO" }
    });
    if (existente) {
      return res.status(409).json({ ok: false, error: "Ya existe un adeudo pendiente para este prestamo" });
    }
    let semaforoAlerta = "AMARILLO";
    if (diasAtraso > 3) {
      semaforoAlerta = "ROJO";
    }
    const usuario = await db.usuario.findUnique({ where: { id: prestamo.usuarioId } });
    const adeudo = await db.adeudoSancion.create({
      data: {
        idAdeudo: "ADE" + Date.now(),
        prestamoId: prestamo.id,
        usuarioId: prestamo.usuarioId,
        codigoUsuario: prestamo.codigoUsuario,
        carreraArea: usuario ? usuario.carreraArea : null,
        diasAtraso: diasAtraso,
        sanciones: sanciones ? String(sanciones).trim() : "MULTA POR RETRASO",
        estadoAdeudo: "ACTIVO",
        semaforoAlerta: semaforoAlerta,
        fechaVencimiento: prestamo.fechaLimite,
        liquidado: false
      }
    });
    return res.status(201).json({ ok: true, mensaje: "Adeudo generado exitosamente", adeudo });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

async function liquidarAdeudo(req, res) {
  try {
    const { idAdeudo } = req.body || {};
    if (!idAdeudo || !String(idAdeudo).trim()) {
      return res.status(400).json({ ok: false, error: "El campo idAdeudo es obligatorio" });
    }
    const adeudo = await db.adeudoSancion.findUnique({ where: { idAdeudo: String(idAdeudo).trim() } });
    if (!adeudo) {
      return res.status(404).json({ ok: false, error: "Adeudo no encontrado" });
    }
    if (adeudo.estadoAdeudo === "LIQUIDADO") {
      return res.status(409).json({ ok: false, error: "El adeudo ya esta liquidado" });
    }
    const actualizado = await db.adeudoSancion.update({
      where: { idAdeudo: adeudo.idAdeudo },
      data: { estadoAdeudo: "LIQUIDADO", semaforoAlerta: "VERDE", liquidado: true, fechaLiquidacion: new Date() }
    });
    return res.status(200).json({ ok: true, mensaje: "Adeudo liquidado exitosamente", adeudo: actualizado });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

module.exports = { listarAdeudos, generarSancion, liquidarAdeudo };