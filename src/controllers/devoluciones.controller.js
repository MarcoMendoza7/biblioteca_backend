const db = require('../config/bd');

const CONDICIONES = {
  Bueno: 'BUENO',
  Regular: 'CON_DETALLES',
  'Dañado': 'DANADO',
  BUENO: 'BUENO',
  EXCELENTE: 'EXCELENTE',
  CON_DETALLES: 'CON_DETALLES',
  DANADO: 'DANADO'
};

const CONDICIONES_FRONT = {
  EXCELENTE: 'Bueno',
  BUENO: 'Bueno',
  CON_DETALLES: 'Regular',
  DANADO: 'Dañado'
};

function fechaTexto(fecha) {
  if (!fecha) return undefined;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(fecha));
}

function hoyTexto() {
  const hoy = new Date();
  return hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');
}

function fechaEntrada(valor) {
  if (!valor) return null;
  const texto = String(valor).trim();
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(texto)
    ? new Date(texto + 'T12:00:00')
    : new Date(texto);
  return isNaN(fecha.getTime()) ? null : fecha;
}

function nombreCompleto(usuario) {
  return [usuario.nombre, usuario.apellido1, usuario.apellido2].filter(Boolean).join(' ');
}

function formatearDevolucion(devolucion) {
  const prestamo = devolucion.prestamo || {};
  const usuario = prestamo.usuario || {};
  return {
    id: devolucion.id,
    idPrestamo: devolucion.prestamoId,
    nombreUsuario: nombreCompleto(usuario),
    matricula: usuario.codigoUsuario || devolucion.codigoUsuario,
    carreraArea: usuario.carreraArea || '',
    tituloMaterial: prestamo.material ? prestamo.material.titulo : '',
    responsable: devolucion.nombreResponsable || prestamo.personalBiblioteca || '',
    fechaDevolucion: fechaTexto(devolucion.fechaDevolucion),
    estadoFisicoDevolucion: CONDICIONES_FRONT[devolucion.condicionesFin] || 'Bueno',
    renovacionesRealizadas: prestamo.renovacion || 0,
    observaciones: devolucion.danio || ''
  };
}

function formatearRenovacion(renovacion) {
  const prestamo = renovacion.prestamo || {};
  const usuario = prestamo.usuario || {};
  return {
    id: renovacion.id,
    idPrestamo: renovacion.prestamoId,
    nombreUsuario: nombreCompleto(usuario),
    matricula: usuario.codigoUsuario || renovacion.codigoUsuario,
    tituloMaterial: prestamo.material ? prestamo.material.titulo : '',
    responsable: renovacion.nombreResponsable || prestamo.personalBiblioteca || '',
    fechaRenovacion: fechaTexto(renovacion.fechaRenovacion),
    fechaAnteriorDevolucion: fechaTexto(renovacion.fechaAnterior),
    nuevaFechaDevolucion: fechaTexto(renovacion.nuevaFecha),
    numeroRenovacion: renovacion.numeroRenovacion,
    observaciones: renovacion.observaciones || ''
  };
}

const INCLUDE_PRESTAMO = { prestamo: { include: { usuario: true, material: true } } };

async function buscarPrestamo(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return null;
  const numero = Number(valor);
  if (!isNaN(numero) && String(numero) === String(valor).trim()) {
    return db.prestamo.findUnique({ where: { id: numero }, include: { usuario: true, material: true } });
  }
  return db.prestamo.findUnique({ where: { idPrestamo: String(valor).trim() }, include: { usuario: true, material: true } });
}

const consultarDevoluciones = async (req, res) => {
  try {
    const devoluciones = await db.devolucion.findMany({ include: INCLUDE_PRESTAMO, orderBy: { fechaDevolucion: 'desc' } });
    const renovaciones = await db.renovacion.findMany({ include: INCLUDE_PRESTAMO, orderBy: { fechaRenovacion: 'desc' } });
    return res.status(200).send({
      ok: true,
      totalDevoluciones: devoluciones.length,
      totalRenovaciones: renovaciones.length,
      devoluciones: devoluciones.map(formatearDevolucion),
      renovaciones: renovaciones.map(formatearRenovacion)
    });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

const crearDevolucion = async (req, res) => {
  try {
    const datos = req.body || {};
    const prestamo = await buscarPrestamo(datos.prestamoId || datos.idPrestamo);
    if (!prestamo) return res.status(404).send({ ok: false, error: 'Prestamo no encontrado' });
    if (prestamo.estadoPrestamo === 'DEVUELTO') return res.status(409).send({ ok: false, error: 'Este prestamo ya fue devuelto' });
    if (prestamo.estadoPrestamo === 'CANCELADO') return res.status(409).send({ ok: false, error: 'Este prestamo esta cancelado' });

    const diasRetraso = Math.max(Math.floor((Date.parse(hoyTexto()) - Date.parse(fechaTexto(prestamo.fechaLimite))) / 86400000), 0);
    const ultima = await db.devolucion.findFirst({ orderBy: { id: 'desc' } });
    const idDevolucion = 'D' + String((ultima ? ultima.id : 0) + 1).padStart(3, '0');

    const devolucion = await db.$transaction(async (tx) => {
      const creada = await tx.devolucion.create({
        data: {
          idDevolucion,
          prestamoId: prestamo.id,
          codigoUsuario: prestamo.codigoUsuario,
          fechaDevolucion: new Date(),
          condicionesFin: CONDICIONES[datos.estadoFisicoDevolucion || datos.condicionesFin] || prestamo.condicionesInicio,
          danio: String(datos.observaciones || datos.danio || '').trim() || null,
          diasRetraso,
          nombreResponsable: String(datos.responsable || prestamo.personalBiblioteca).trim()
        },
        include: INCLUDE_PRESTAMO
      });
      if (prestamo.ejemplarId) {
        await tx.ejemplarMaterial.update({ where: { id: prestamo.ejemplarId }, data: { estado: 'DISPONIBLE' } });
      }
      const material = await tx.materialBibliografico.findUnique({ where: { id: prestamo.materialId } });
      await tx.materialBibliografico.update({
        where: { id: prestamo.materialId },
        data: { cantidadDisponible: Math.min(material.cantidadDisponible + 1, material.total) }
      });
      await tx.prestamo.update({ where: { id: prestamo.id }, data: { estadoPrestamo: 'DEVUELTO' } });
      return creada;
    });

    return res.status(201).send({ ok: true, mensaje: 'Devolucion registrada correctamente', devolucion: formatearDevolucion(devolucion) });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

const renovarPrestamo = async (req, res) => {
  try {
    const datos = req.body || {};
    const prestamo = await buscarPrestamo(datos.prestamoId || datos.idPrestamo);
    if (!prestamo) return res.status(404).send({ ok: false, error: 'Prestamo no encontrado' });
    if (prestamo.estadoPrestamo === 'DEVUELTO' || prestamo.estadoPrestamo === 'CANCELADO') {
      return res.status(409).send({ ok: false, error: 'Este prestamo ya esta cerrado' });
    }
    if (prestamo.usuario.tipoUsuario === 'VISITANTE') {
      return res.status(403).send({ ok: false, error: 'Los visitantes no pueden renovar prestamos' });
    }
    const nuevaFecha = fechaEntrada(datos.nuevaFechaDevolucion);
    if (!nuevaFecha) return res.status(400).send({ ok: false, error: 'La nueva fecha de devolucion es obligatoria' });
    if (fechaTexto(nuevaFecha) <= hoyTexto()) {
      return res.status(400).send({ ok: false, error: 'La nueva fecha de devolucion debe ser posterior al dia de hoy' });
    }
    if (fechaTexto(prestamo.fechaLimite) >= hoyTexto() && fechaTexto(nuevaFecha) <= fechaTexto(prestamo.fechaLimite)) {
      return res.status(400).send({ ok: false, error: 'La nueva fecha debe ser posterior a la fecha de devolucion que tenia el prestamo' });
    }

    const numeroRenovacion = prestamo.renovacion + 1;
    const ultima = await db.renovacion.findFirst({ orderBy: { id: 'desc' } });
    const idRenovacion = 'R' + String((ultima ? ultima.id : 0) + 1).padStart(3, '0');

    const renovacion = await db.$transaction(async (tx) => {
      await tx.prestamo.update({
        where: { id: prestamo.id },
        data: { fechaLimite: nuevaFecha, renovacion: numeroRenovacion, estadoPrestamo: 'ACTIVO' }
      });
      return tx.renovacion.create({
        data: {
          idRenovacion,
          prestamoId: prestamo.id,
          codigoUsuario: prestamo.codigoUsuario,
          fechaRenovacion: new Date(),
          fechaAnterior: prestamo.fechaLimite,
          nuevaFecha,
          numeroRenovacion,
          nombreResponsable: String(datos.responsable || prestamo.personalBiblioteca).trim(),
          observaciones: String(datos.observaciones || '').trim() || null
        },
        include: INCLUDE_PRESTAMO
      });
    });

    return res.status(200).send({ ok: true, mensaje: 'Renovacion registrada correctamente', renovacion: formatearRenovacion(renovacion) });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

module.exports = { consultarDevoluciones, crearDevolucion, renovarPrestamo };