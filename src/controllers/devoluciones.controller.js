const db = require("../config/bd");

async function crearDevolucion(req, res) {
  try {
    const { idPrestamo, condicionesFin, estadoMaterial, danio, observaciones } = req.body;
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
    const condicionFinal = condicionesFin || estadoMaterial || "BUENO";
    const hoy = new Date();
    let diasRetraso = 0;
    if (hoy > prestamo.fechaLimite) {
      diasRetraso = Math.ceil((hoy - prestamo.fechaLimite) / (1000 * 60 * 60 * 24));
    }
    const devolucion = await db.devolucion.create({
      data: {
        idDevolucion: "DEV" + Date.now(),
        prestamoId: prestamo.id,
        codigoUsuario: prestamo.codigoUsuario,
        fechaDevolucion: hoy,
        condicionesFin: String(condicionFinal).trim().toUpperCase(),
        danio: danio ? String(danio).trim() : observaciones ? String(observaciones).trim() : null,
        diasRetraso: diasRetraso
      }
    });
    await db.prestamo.update({
      where: { idPrestamo: prestamo.idPrestamo },
      data: { estadoPrestamo: "DEVUELTO" }
    });
    await db.materialBibliografico.update({
      where: { id: prestamo.materialId },
      data: { cantidadDisponible: { increment: 1 } }
    });
    return res.status(201).json({ ok: true, mensaje: "Devolucion registrada exitosamente", devolucion });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

async function renovarPrestamo(req, res) {
  try {
    const { idPrestamo } = req.body;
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
    const nuevaFecha = new Date(prestamo.fechaLimite);
    nuevaFecha.setDate(nuevaFecha.getDate() + 7);
    const actualizado = await db.prestamo.update({
      where: { idPrestamo: prestamo.idPrestamo },
      data: { fechaLimite: nuevaFecha, renovacion: { increment: 1 } }
    });
    return res.status(200).json({ ok: true, mensaje: "Prestamo renovado exitosamente", prestamo: actualizado });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

module.exports = { crearDevolucion, renovarPrestamo };