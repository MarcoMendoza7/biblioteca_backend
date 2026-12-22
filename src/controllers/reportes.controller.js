const db = require("../config/bd");

const obtenerReportes = async (req, res) => {
  try {
    const tipo = String(req.query.tipo || "general").trim().toLowerCase().replace(/\s+/g, "");
    const fechaInicio = String(req.query.fechaInicio || "").trim();
    const fechaFin = String(req.query.fechaFin || "").trim();
    const codigoUsuario = String(req.query.codigoUsuario || "").trim().replace(/\s+/g, "");
    const whereFecha = {};
    if (fechaInicio) {
      whereFecha.gte = new Date(fechaInicio);
    }
    if (fechaFin) {
      whereFecha.lte = new Date(fechaFin);
    }
    const tieneFecha = fechaInicio || fechaFin;
    if (tipo === "prestamos") {
      const where = {};
      if (codigoUsuario) {
        where.codigoUsuario = codigoUsuario;
      }
      if (tieneFecha) {
        where.fechaPrestamo = whereFecha;
      }
      const prestamos = await db.prestamo.findMany({ where, orderBy: { fechaPrestamo: "desc" } });
      const activos = prestamos.filter((p) => p.estadoPrestamo === "ACTIVO").length;
      const devueltos = prestamos.filter((p) => p.estadoPrestamo === "DEVUELTO").length;
      const vencidos = prestamos.filter((p) => p.estadoPrestamo === "VENCIDO").length;
      return res.status(200).json({ ok: true, tipo: "prestamos", total: prestamos.length, resumen: { activos, devueltos, vencidos }, prestamos });
    }
    if (tipo === "adeudos") {
      const where = {};
      if (codigoUsuario) {
        where.codigoUsuario = codigoUsuario;
      }
      if (tieneFecha) {
        where.fechaSancion = whereFecha;
      }
      const adeudos = await db.adeudoSancion.findMany({ where, orderBy: { fechaSancion: "desc" } });
      const activos = adeudos.filter((a) => a.estadoAdeudo === "ACTIVO").length;
      const liquidados = adeudos.filter((a) => a.estadoAdeudo === "LIQUIDADO").length;
      const verde = adeudos.filter((a) => a.semaforoAlerta === "VERDE").length;
      const amarillo = adeudos.filter((a) => a.semaforoAlerta === "AMARILLO").length;
      const rojo = adeudos.filter((a) => a.semaforoAlerta === "ROJO").length;
      return res.status(200).json({ ok: true, tipo: "adeudos", total: adeudos.length, resumen: { activos, liquidados, verde, amarillo, rojo }, adeudos });
    }
    if (tipo === "accesos") {
      const where = {};
      if (codigoUsuario) {
        where.codigoUsuario = codigoUsuario;
      }
      if (tieneFecha) {
        where.fechaEntrada = whereFecha;
      }
      const accesos = await db.bitacoraAcceso.findMany({ where, orderBy: { fechaEntrada: "desc" } });
      const alumnos = accesos.filter((a) => a.tipoUsuario === "ALUMNO").length;
      const docentes = accesos.filter((a) => a.tipoUsuario === "DOCENTE").length;
      const personal = accesos.filter((a) => a.tipoUsuario === "PERSONAL").length;
      const visitantes = accesos.filter((a) => a.tipoUsuario === "VISITANTE").length;
      return res.status(200).json({ ok: true, tipo: "accesos", total: accesos.length, resumen: { alumnos, docentes, personal, visitantes }, accesos });
    }
    if (tipo === "devoluciones") {
      const where = {};
      if (codigoUsuario) {
        where.codigoUsuario = codigoUsuario;
      }
      if (tieneFecha) {
        where.fechaDevolucion = whereFecha;
      }
      const devoluciones = await db.devolucion.findMany({ where, orderBy: { fechaDevolucion: "desc" } });
      const conRetraso = devoluciones.filter((d) => d.diasRetraso > 0).length;
      const sinRetraso = devoluciones.filter((d) => d.diasRetraso === 0).length;
      return res.status(200).json({ ok: true, tipo: "devoluciones", total: devoluciones.length, resumen: { conRetraso, sinRetraso }, devoluciones });
    }
    const [prestamos, adeudos, accesos, devoluciones] = await Promise.all([
      db.prestamo.findMany(),
      db.adeudoSancion.findMany(),
      db.bitacoraAcceso.findMany(),
      db.devolucion.findMany()
    ]);
    return res.status(200).json({
      ok: true,
      tipo: "general",
      resumen: {
        totalPrestamos: prestamos.length,
        prestamosActivos: prestamos.filter((p) => p.estadoPrestamo === "ACTIVO").length,
        prestamosDevueltos: prestamos.filter((p) => p.estadoPrestamo === "DEVUELTO").length,
        prestamosVencidos: prestamos.filter((p) => p.estadoPrestamo === "VENCIDO").length,
        totalAdeudos: adeudos.length,
        adeudosActivos: adeudos.filter((a) => a.estadoAdeudo === "ACTIVO").length,
        adeudosLiquidados: adeudos.filter((a) => a.estadoAdeudo === "LIQUIDADO").length,
        semaforoVerde: adeudos.filter((a) => a.semaforoAlerta === "VERDE").length,
        semaforoAmarillo: adeudos.filter((a) => a.semaforoAlerta === "AMARILLO").length,
        semaforoRojo: adeudos.filter((a) => a.semaforoAlerta === "ROJO").length,
        totalAccesos: accesos.length,
        totalDevoluciones: devoluciones.length,
        devolucionesConRetraso: devoluciones.filter((d) => d.diasRetraso > 0).length
      }
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: "Error interno del servidor" });
  }
};

module.exports = { obtenerReportes };