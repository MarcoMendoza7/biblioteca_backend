const db = require('../config/bd');

const TIPOS_USUARIO = {
  ALUMNO: 'Alumno',
  DOCENTE: 'Docente',
  PERSONAL: 'Personal',
  ADMINISTRATIVO: 'Administrativo',
  VISITANTE: 'Visitante'
};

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
  return new Date(fecha).toISOString().slice(0, 10);
}

function fechaEntrada(valor) {
  if (!valor) return null;
  const texto = String(valor).trim();
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(texto)
    ? new Date(texto + 'T12:00:00')
    : new Date(texto);
  return isNaN(fecha.getTime()) ? null : fecha;
}

function tipoPrestamoDb(valor) {
  const texto = String(valor || '').trim().toUpperCase();
  if (texto === 'SALA' || texto.includes('SALA')) return 'SALA';
  return 'DOMICILIO';
}

function estadoFront(prestamo) {
  if (prestamo.estadoPrestamo === 'DEVUELTO') return 'Devuelto';
  if (prestamo.estadoPrestamo === 'CANCELADO') return 'Cancelado';
  const hoy = new Date();
  const hoyTexto = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');
  if (prestamo.estadoPrestamo === 'VENCIDO' || fechaTexto(prestamo.fechaLimite) < hoyTexto) return 'Vencido';
  return 'Prestado';
}

function formatearPrestamo(prestamo) {
  const usuario = prestamo.usuario || {};
  const nombreCompleto = [usuario.nombre, usuario.apellido1, usuario.apellido2].filter(Boolean).join(' ');
  return {
    id: prestamo.id,
    idPrestamo: prestamo.idPrestamo,
    usuario: {
      id: usuario.id,
      matricula: usuario.codigoUsuario || prestamo.codigoUsuario,
      nombreCompleto,
      genero: usuario.genero || '',
      tipoUsuario: TIPOS_USUARIO[usuario.tipoUsuario] || usuario.tipoUsuario || '',
      carreraArea: usuario.carreraArea || ''
    },
    responsable: {
      id: 1,
      nombreCompleto: prestamo.personalBiblioteca
    },
    idMaterial: prestamo.materialId,
    idEjemplar: prestamo.ejemplarId || undefined,
    codigoEjemplar: prestamo.codigoEjemplar || undefined,
    tituloMaterial: prestamo.material ? prestamo.material.titulo : '',
    fechaPrestamo: fechaTexto(prestamo.fechaPrestamo),
    fechaDevolucionEsperada: fechaTexto(prestamo.fechaLimite),
    fechaDevolucionReal: prestamo.devolucion ? fechaTexto(prestamo.devolucion.fechaDevolucion) : undefined,
    tipoPrestamo: prestamo.tipoPrestamo === 'SALA' ? 'Préstamo en sala' : 'Préstamo externo',
    estadoFisicoMaterial: CONDICIONES_FRONT[prestamo.condicionesInicio] || 'Bueno',
    estadoFisicoDevolucion: prestamo.devolucion ? CONDICIONES_FRONT[prestamo.devolucion.condicionesFin] : undefined,
    contadorRenovaciones: prestamo.renovacion,
    salidaVisitanteAutorizada: prestamo.salidaVisitanteAutorizada,
    responsableAutorizacionSalida: prestamo.responsableAutorizacionSalida || undefined,
    estado: estadoFront(prestamo),
    observaciones: prestamo.observaciones || ''
  };
}

const INCLUDE = { usuario: true, material: true, devolucion: true };

async function validarDatos(datos, prestamoActual) {
  const usuarioId = Number(datos.usuarioId || (datos.usuario && datos.usuario.id));
  const materialId = Number(datos.materialId || datos.idMaterial);
  const ejemplarId = datos.ejemplarId || datos.idEjemplar ? Number(datos.ejemplarId || datos.idEjemplar) : null;
  const fechaPrestamo = fechaEntrada(datos.fechaPrestamo) || new Date();
  const fechaLimite = fechaEntrada(datos.fechaLimite || datos.fechaDevolucionEsperada);
  const tipoPrestamo = tipoPrestamoDb(datos.tipoPrestamo);
  const responsable = String(datos.responsable && datos.responsable.nombreCompleto || datos.personalBiblioteca || datos.responsable || '').trim();
  const salidaVisitanteAutorizada = Boolean(datos.salidaVisitanteAutorizada);
  const responsableAutorizacionSalida = String(datos.responsableAutorizacionSalida || '').trim();

  if (!usuarioId || !materialId) return { error: [400, 'Los campos usuarioId y materialId son obligatorios'] };
  if (!fechaLimite) return { error: [400, 'La fecha esperada de devolucion es obligatoria'] };
  if (!responsable) return { error: [400, 'El responsable que registra es obligatorio'] };
  if (fechaTexto(fechaLimite) < fechaTexto(fechaPrestamo)) return { error: [400, 'La fecha de devolucion no puede ser anterior a la fecha del prestamo'] };
  if (tipoPrestamo === 'SALA' && fechaTexto(fechaLimite) !== fechaTexto(fechaPrestamo)) return { error: [400, 'Los prestamos en sala deben devolverse el mismo dia'] };

  const usuario = await db.usuario.findUnique({ where: { id: usuarioId } });
  if (!usuario) return { error: [404, 'Usuario no encontrado'] };
  if (usuario.estadoUsuario !== 'ACTIVO' && (!prestamoActual || prestamoActual.usuarioId !== usuarioId)) return { error: [403, 'Usuario no esta ACTIVO'] };

  const material = await db.materialBibliografico.findUnique({ where: { id: materialId }, include: { ejemplares: true } });
  if (!material) return { error: [404, 'Material no encontrado'] };
  const esMismoMaterial = prestamoActual && prestamoActual.materialId === materialId;
  if (material.estadoMaterial !== 'ACTIVO' && !esMismoMaterial) return { error: [403, 'No se pueden prestar materiales inactivos'] };
  if (material.tipoMaterial === 'Informe de residencias' && !esMismoMaterial) return { error: [403, 'Los informes de residencias solamente se pueden consultar dentro de la biblioteca'] };

  if (usuario.tipoUsuario === 'VISITANTE' && salidaVisitanteAutorizada && !responsableAutorizacionSalida) {
    return { error: [400, 'Debes indicar quien autoriza la salida del visitante'] };
  }
  if (usuario.tipoUsuario === 'VISITANTE' && !salidaVisitanteAutorizada && tipoPrestamo !== 'SALA') {
    return { error: [400, 'El prestamo de un visitante sin autorizacion debe ser en sala'] };
  }

  let ejemplar = null;
  if (material.ejemplares.length > 0) {
    if (!ejemplarId) return { error: [400, 'Selecciona un ejemplar disponible'] };
    ejemplar = material.ejemplares.find((item) => item.id === ejemplarId);
    if (!ejemplar) return { error: [404, 'Ejemplar no encontrado en este material'] };
    const esMismoEjemplar = prestamoActual && prestamoActual.ejemplarId === ejemplarId;
    if (ejemplar.estado !== 'DISPONIBLE' && !esMismoEjemplar) return { error: [409, 'El ejemplar seleccionado ya no esta disponible'] };
  } else if (!esMismoMaterial && material.cantidadDisponible <= 0) {
    return { error: [409, 'Material sin ejemplares disponibles'] };
  }

  return { usuario, material, ejemplar, usuarioId, materialId, ejemplarId: ejemplar ? ejemplar.id : null, fechaPrestamo, fechaLimite, tipoPrestamo, responsable, salidaVisitanteAutorizada, responsableAutorizacionSalida };
}

const consultarPrestamos = async (req, res) => {
  try {
    const prestamos = await db.prestamo.findMany({ include: INCLUDE, orderBy: { fechaPrestamo: 'desc' } });
    return res.status(200).send({ ok: true, total: prestamos.length, prestamos: prestamos.map(formatearPrestamo) });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

const crearPrestamo = async (req, res) => {
  try {
    const validado = await validarDatos(req.body || {}, null);
    if (validado.error) return res.status(validado.error[0]).send({ ok: false, error: validado.error[1] });
    const { usuario, material, ejemplar } = validado;

    const hoy = new Date();
    const hoyTexto = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');
    const activosUsuario = await db.prestamo.findMany({
      where: { usuarioId: usuario.id, estadoPrestamo: { in: ['ACTIVO', 'VENCIDO'] } },
      include: { material: true }
    });
    const vencido = activosUsuario.find((item) => item.estadoPrestamo === 'VENCIDO' || fechaTexto(item.fechaLimite) < hoyTexto);
    if (vencido) {
      return res.status(409).send({ ok: false, error: 'No se puede registrar otro prestamo. Tiene vencido "' + vencido.material.titulo + '" con fecha limite ' + fechaTexto(vencido.fechaLimite) });
    }

    const activos = await db.prestamo.count({ where: { usuarioId: usuario.id, estadoPrestamo: { in: ['ACTIVO', 'VENCIDO'] } } });
    if (activos >= 4) return res.status(409).send({ ok: false, error: 'Usuario ya tiene 4 prestamos activos' });

    const ultimo = await db.prestamo.findFirst({ orderBy: { id: 'desc' } });
    const idPrestamo = 'P' + String((ultimo ? ultimo.id : 0) + 1).padStart(3, '0');

    const prestamo = await db.$transaction(async (tx) => {
      const creado = await tx.prestamo.create({
        data: {
          idPrestamo,
          usuarioId: usuario.id,
          codigoUsuario: usuario.codigoUsuario,
          materialId: material.id,
          ejemplarId: ejemplar ? ejemplar.id : null,
          codigoEjemplar: ejemplar ? ejemplar.codigo : null,
          rfidTagLibro: material.rfidTagLibro,
          personalBiblioteca: validado.responsable,
          fechaPrestamo: validado.fechaPrestamo,
          fechaLimite: validado.fechaLimite,
          tipoPrestamo: validado.tipoPrestamo,
          condicionesInicio: CONDICIONES[req.body.estadoFisicoMaterial] || 'BUENO',
          estadoPrestamo: 'ACTIVO',
          renovacion: 0,
          observaciones: String(req.body.observaciones || '').trim() || null,
          salidaVisitanteAutorizada: validado.salidaVisitanteAutorizada,
          responsableAutorizacionSalida: validado.responsableAutorizacionSalida || null
        },
        include: INCLUDE
      });
      if (ejemplar) {
        await tx.ejemplarMaterial.update({ where: { id: ejemplar.id }, data: { estado: 'PRESTADO' } });
      }
      await tx.materialBibliografico.update({
        where: { id: material.id },
        data: { cantidadDisponible: Math.max(material.cantidadDisponible - 1, 0) }
      });
      return creado;
    });

    return res.status(201).send({ ok: true, mensaje: 'Prestamo creado exitosamente', prestamo: formatearPrestamo(prestamo) });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

const actualizarPrestamo = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const actual = await db.prestamo.findUnique({ where: { id } });
    if (!actual) return res.status(404).send({ ok: false, error: 'Prestamo no encontrado' });

    const validado = await validarDatos(req.body || {}, actual);
    if (validado.error) return res.status(validado.error[0]).send({ ok: false, error: validado.error[1] });
    const { usuario, material, ejemplar } = validado;
    const activo = actual.estadoPrestamo === 'ACTIVO' || actual.estadoPrestamo === 'VENCIDO';
    const cambioEjemplar = actual.materialId !== material.id || actual.ejemplarId !== validado.ejemplarId;

    const prestamo = await db.$transaction(async (tx) => {
      if (activo && cambioEjemplar) {
        if (actual.ejemplarId) {
          await tx.ejemplarMaterial.update({ where: { id: actual.ejemplarId }, data: { estado: 'DISPONIBLE' } });
        }
        const materialAnterior = await tx.materialBibliografico.findUnique({ where: { id: actual.materialId } });
        await tx.materialBibliografico.update({
          where: { id: actual.materialId },
          data: { cantidadDisponible: materialAnterior.cantidadDisponible + 1 }
        });
        if (ejemplar) {
          await tx.ejemplarMaterial.update({ where: { id: ejemplar.id }, data: { estado: 'PRESTADO' } });
        }
        const materialNuevo = await tx.materialBibliografico.findUnique({ where: { id: material.id } });
        await tx.materialBibliografico.update({
          where: { id: material.id },
          data: { cantidadDisponible: Math.max(materialNuevo.cantidadDisponible - 1, 0) }
        });
      }
      return tx.prestamo.update({
        where: { id },
        data: {
          usuarioId: usuario.id,
          codigoUsuario: usuario.codigoUsuario,
          materialId: material.id,
          ejemplarId: ejemplar ? ejemplar.id : null,
          codigoEjemplar: ejemplar ? ejemplar.codigo : null,
          personalBiblioteca: validado.responsable,
          fechaPrestamo: validado.fechaPrestamo,
          fechaLimite: validado.fechaLimite,
          tipoPrestamo: validado.tipoPrestamo,
          condicionesInicio: CONDICIONES[req.body.estadoFisicoMaterial] || actual.condicionesInicio,
          observaciones: String(req.body.observaciones || '').trim() || null,
          salidaVisitanteAutorizada: validado.salidaVisitanteAutorizada,
          responsableAutorizacionSalida: validado.responsableAutorizacionSalida || null
        },
        include: INCLUDE
      });
    });

    return res.status(200).send({ ok: true, mensaje: 'Prestamo actualizado correctamente', prestamo: formatearPrestamo(prestamo) });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

const devolverPrestamo = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const actual = await db.prestamo.findUnique({ where: { id }, include: { devolucion: true } });
    if (!actual) return res.status(404).send({ ok: false, error: 'Prestamo no encontrado' });
    if (actual.estadoPrestamo === 'DEVUELTO') return res.status(409).send({ ok: false, error: 'Este prestamo ya fue devuelto' });
    if (actual.estadoPrestamo === 'CANCELADO') return res.status(409).send({ ok: false, error: 'Este prestamo esta cancelado' });

    const fechaDevolucion = new Date();
    const diasRetraso = Math.max(Math.floor((fechaDevolucion - new Date(actual.fechaLimite)) / 86400000), 0);
    const ultima = await db.devolucion.findFirst({ orderBy: { id: 'desc' } });
    const idDevolucion = 'D' + String((ultima ? ultima.id : 0) + 1).padStart(3, '0');

    const prestamo = await db.$transaction(async (tx) => {
      await tx.devolucion.create({
        data: {
          idDevolucion,
          prestamoId: actual.id,
          codigoUsuario: actual.codigoUsuario,
          fechaDevolucion,
          condicionesFin: CONDICIONES[(req.body || {}).estadoFisicoDevolucion] || actual.condicionesInicio,
          diasRetraso,
          nombreResponsable: String((req.body || {}).responsable || actual.personalBiblioteca).trim()
        }
      });
      if (actual.ejemplarId) {
        await tx.ejemplarMaterial.update({ where: { id: actual.ejemplarId }, data: { estado: 'DISPONIBLE' } });
      }
      const material = await tx.materialBibliografico.findUnique({ where: { id: actual.materialId } });
      await tx.materialBibliografico.update({
        where: { id: actual.materialId },
        data: { cantidadDisponible: Math.min(material.cantidadDisponible + 1, material.total) }
      });
      return tx.prestamo.update({
        where: { id },
        data: { estadoPrestamo: 'DEVUELTO' },
        include: INCLUDE
      });
    });

    return res.status(200).send({ ok: true, mensaje: 'Devolucion registrada correctamente', prestamo: formatearPrestamo(prestamo) });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

const cancelarPrestamo = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const actual = await db.prestamo.findUnique({ where: { id } });
    if (!actual) return res.status(404).send({ ok: false, error: 'Prestamo no encontrado' });
    if (actual.estadoPrestamo === 'DEVUELTO' || actual.estadoPrestamo === 'CANCELADO') {
      return res.status(409).send({ ok: false, error: 'Este prestamo ya esta cerrado' });
    }
    const prestamo = await db.$transaction(async (tx) => {
      if (actual.ejemplarId) {
        await tx.ejemplarMaterial.update({ where: { id: actual.ejemplarId }, data: { estado: 'DISPONIBLE' } });
      }
      const material = await tx.materialBibliografico.findUnique({ where: { id: actual.materialId } });
      await tx.materialBibliografico.update({
        where: { id: actual.materialId },
        data: { cantidadDisponible: Math.min(material.cantidadDisponible + 1, material.total) }
      });
      return tx.prestamo.update({ where: { id }, data: { estadoPrestamo: 'CANCELADO' }, include: INCLUDE });
    });
    return res.status(200).send({ ok: true, mensaje: 'Prestamo cancelado correctamente', prestamo: formatearPrestamo(prestamo) });
  } catch (error) {
    console.log(error);
    return res.status(500).send({ ok: false, error: 'Error interno del servidor' });
  }
};

module.exports = { crearPrestamo, consultarPrestamos, actualizarPrestamo, devolverPrestamo, cancelarPrestamo };