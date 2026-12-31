const db = require('../config/bd');

const estadosEjemplar = {
  Disponible: 'DISPONIBLE',
  Prestado: 'PRESTADO',
  'En reparación': 'EN_REPARACION',
  Extraviado: 'EXTRAVIADO',
  'Dado de baja': 'DADO_DE_BAJA',
  DISPONIBLE: 'DISPONIBLE',
  PRESTADO: 'PRESTADO',
  EN_REPARACION: 'EN_REPARACION',
  EXTRAVIADO: 'EXTRAVIADO',
  DADO_DE_BAJA: 'DADO_DE_BAJA'
};

const tiposMaterial = {
  LIBRO: 'Libro',
  REVISTA: 'Revista',
  TESIS: 'Tesis',
  MANUAL: 'Manual',
  PERIODICO: 'Periódico',
  'PERIÓDICO': 'Periódico',
  AUDIOVISUAL: 'Audiovisual',
  DIGITAL: 'Digital',
  OTRO: 'Otro'
};

function limpiar(valor) {
  if (valor === undefined || valor === null) return '';
  return valor.toString().trim().replace(/\s+/g, ' ');
}

function normalizarTipo(valor) {
  const tipo = limpiar(valor);
  if (!tipo) return 'Libro';
  return tiposMaterial[tipo.toUpperCase()] || tipo.toLowerCase().replace(/(^|\s)\S/g, (letra) => letra.toUpperCase());
}

function prepararDatos(body) {
  const autores = Array.isArray(body.autores)
    ? body.autores.map(limpiar).filter(Boolean)
    : limpiar(body.autor)
      ? [limpiar(body.autor)]
      : [];
  const ubicacion = body.ubicacion || {};
  const ejemplares = Array.isArray(body.ejemplares)
    ? body.ejemplares.map((ejemplar) => ({
        codigo: limpiar(ejemplar.codigo),
        estado: estadosEjemplar[limpiar(ejemplar.estado)] || 'DISPONIBLE',
        pasillo: limpiar(ejemplar.ubicacion?.pasillo ?? ejemplar.pasillo) || null,
        estante: limpiar(ejemplar.ubicacion?.estante ?? ejemplar.estante) || null,
        nivel: limpiar(ejemplar.ubicacion?.nivel ?? ejemplar.nivel) || null
      }))
    : null;
  return {
    materialId: limpiar(body.claveInterna || body.materialId),
    rfidTagLibro: limpiar(body.rfidTagLibro) || null,
    titulo: limpiar(body.titulo),
    autor: autores.join(' | '),
    autores,
    tipoMaterial: normalizarTipo(body.tipoMaterial),
    clasificacion: limpiar(body.clasificacion) || null,
    editorial: limpiar(body.editorial) || null,
    fechaPublicacion: body.anioPublicacion ?? body.fechaPublicacion ? Number(body.anioPublicacion ?? body.fechaPublicacion) : null,
    isbn: limpiar(body.isbn) || null,
    descripcion: limpiar(body.descripcion) || null,
    claveGenerada: limpiar(body.claveInterna || body.materialId) || null,
    areaAsignada: limpiar(body.areaConocimiento || body.areaAsignada) || null,
    pasillo: limpiar(ubicacion.pasillo ?? body.pasillo) || null,
    estante: limpiar(ubicacion.estante ?? body.estante) || null,
    nivel: limpiar(ubicacion.nivel ?? body.nivel) || null,
    ejemplares
  };
}

function validarDatos(datos) {
  if (!datos.materialId || !datos.titulo || datos.autores.length === 0) {
    return 'Los campos claveInterna, titulo y autores son obligatorios';
  }
  if (datos.fechaPublicacion !== null && (!Number.isInteger(datos.fechaPublicacion) || datos.fechaPublicacion < 1)) {
    return 'anioPublicacion debe ser un numero entero valido';
  }
  if (datos.ejemplares !== null) {
    const codigos = datos.ejemplares.map((ejemplar) => ejemplar.codigo.toLowerCase());
    if (codigos.some((codigo) => !codigo)) {
      return 'Todos los ejemplares deben tener codigo';
    }
    if (new Set(codigos).size !== codigos.length) {
      return 'No se puede repetir el codigo de un ejemplar';
    }
  }
  return null;
}

async function validarDuplicados(datos, idExcluir) {
  const clave = await db.materialBibliografico.findFirst({
    where: { materialId: datos.materialId, ...(idExcluir && { NOT: { id: idExcluir } }) }
  });
  if (clave) return 'La clave interna ya esta asignada a otro material';
  if (datos.isbn) {
    const isbn = await db.materialBibliografico.findFirst({
      where: { isbn: datos.isbn, ...(idExcluir && { NOT: { id: idExcluir } }) }
    });
    if (isbn) return 'Este ISBN ya esta registrado en otro material';
  }
  if (datos.rfidTagLibro) {
    const rfid = await db.materialBibliografico.findFirst({
      where: { rfidTagLibro: datos.rfidTagLibro, ...(idExcluir && { NOT: { id: idExcluir } }) }
    });
    if (rfid) return 'Ya existe un libro con ese rfidTagLibro';
  }
  if (datos.ejemplares !== null) {
    for (const ejemplar of datos.ejemplares) {
      const existe = await db.ejemplarMaterial.findFirst({
        where: {
          codigo: { equals: ejemplar.codigo, mode: 'insensitive' },
          ...(idExcluir && { NOT: { materialId: idExcluir } })
        }
      });
      if (existe) return 'Ya existe un ejemplar con el codigo ' + ejemplar.codigo;
    }
  }
  return null;
}

function datosMaterial(datos, ejemplaresFinales) {
  const { autores, ejemplares, ...resto } = datos;
  return {
    ...resto,
    ubicacion: [datos.pasillo, datos.estante, datos.nivel].filter(Boolean).join(' / ') || null,
    total: ejemplaresFinales.length,
    cantidadDisponible: ejemplaresFinales.filter((ejemplar) => ejemplar.estado === 'DISPONIBLE').length
  };
}

const crearLibro = async (req, res) => {
  try {
    const datos = prepararDatos(req.body || {});
    const ejemplares = datos.ejemplares || [];
    const errorValidacion = validarDatos(datos);
    if (errorValidacion) return res.status(400).json({ ok: false, error: errorValidacion });
    const errorDuplicado = await validarDuplicados(datos, null);
    if (errorDuplicado) return res.status(409).json({ ok: false, error: errorDuplicado });
    const nuevoLibro = await db.$transaction(async (tx) => {
      const libro = await tx.materialBibliografico.create({
        data: { ...datosMaterial(datos, ejemplares), estadoMaterial: 'ACTIVO' }
      });
      if (ejemplares.length > 0) {
        await tx.ejemplarMaterial.createMany({
          data: ejemplares.map((ejemplar) => ({ ...ejemplar, materialId: libro.id }))
        });
      }
      await tx.historialCatalogo.create({
        data: {
          materialId: libro.id,
          tituloMaterial: libro.titulo,
          claveInterna: libro.materialId,
          tipoMovimiento: 'REGISTRO',
          descripcion: 'Se registro el material ' + libro.titulo + ' con ' + ejemplares.length + ' ejemplar(es)'
        }
      });
      return tx.materialBibliografico.findUnique({
        where: { id: libro.id },
        include: { ejemplares: { orderBy: { id: 'asc' } }, configuracionInventario: true }
      });
    });
    return res.status(201).json({ ok: true, mensaje: 'Libro creado exitosamente', libro: nuevoLibro });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, error: 'Error interno del servidor' });
  }
};

const obtenerLibros = async (req, res) => {
  try {
    const { titulo, autor, editorial, tipoMaterial, estadoMaterial } = req.query;
    const where = {};
    if (titulo) where.titulo = { contains: titulo.trim(), mode: 'insensitive' };
    if (autor) where.autor = { contains: autor.trim(), mode: 'insensitive' };
    if (editorial) where.editorial = { contains: editorial.trim(), mode: 'insensitive' };
    if (tipoMaterial) where.tipoMaterial = normalizarTipo(tipoMaterial);
    if (estadoMaterial) where.estadoMaterial = estadoMaterial.trim();
    const libros = await db.materialBibliografico.findMany({
      where,
      include: { ejemplares: { orderBy: { id: 'asc' } }, configuracionInventario: true },
      orderBy: { id: 'asc' }
    });
    return res.status(200).json({ ok: true, total: libros.length, libros });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, error: 'Error interno del servidor' });
  }
};

const obtenerHistorialCatalogo = async (req, res) => {
  try {
    const historial = await db.historialCatalogo.findMany({ orderBy: { fecha: 'desc' } });
    return res.status(200).json({ ok: true, total: historial.length, historial });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, error: 'Error interno del servidor' });
  }
};

const actualizarLibro = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const libro = await db.materialBibliografico.findUnique({
      where: { id },
      include: { ejemplares: { orderBy: { id: 'asc' } }, configuracionInventario: true }
    });
    if (!libro) return res.status(404).json({ ok: false, error: 'Libro no encontrado' });
    const datos = prepararDatos(req.body || {});
    const errorValidacion = validarDatos(datos);
    if (errorValidacion) return res.status(400).json({ ok: false, error: errorValidacion });
    const errorDuplicado = await validarDuplicados(datos, id);
    if (errorDuplicado) return res.status(409).json({ ok: false, error: errorDuplicado });
    const ejemplaresFinales = datos.ejemplares !== null ? datos.ejemplares : libro.ejemplares;
    const actualizado = await db.$transaction(async (tx) => {
      await tx.materialBibliografico.update({
        where: { id },
        data: datosMaterial(datos, ejemplaresFinales)
      });
      if (datos.ejemplares !== null) {
        await tx.ejemplarMaterial.deleteMany({ where: { materialId: id } });
        if (datos.ejemplares.length > 0) {
          await tx.ejemplarMaterial.createMany({
            data: datos.ejemplares.map((ejemplar) => ({ ...ejemplar, materialId: id }))
          });
        }
      }
      await tx.historialCatalogo.create({
        data: {
          materialId: id,
          tituloMaterial: datos.titulo,
          claveInterna: datos.materialId,
          tipoMovimiento: 'EDICION',
          descripcion: 'Se actualizo el material ' + datos.titulo
        }
      });
      return tx.materialBibliografico.findUnique({
        where: { id },
        include: { ejemplares: { orderBy: { id: 'asc' } }, configuracionInventario: true }
      });
    });
    return res.status(200).json({ ok: true, mensaje: 'Libro actualizado exitosamente', libro: actualizado });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, error: 'Error interno del servidor' });
  }
};

const cambiarEstadoLibro = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const estadoPedido = limpiar(req.body?.estadoMaterial || req.body?.estado);
    const nuevoEstado = estadoPedido === 'ACTIVO' || estadoPedido === 'Activo' ? 'ACTIVO' : estadoPedido === 'INACTIVO' || estadoPedido === 'Inactivo' ? 'INACTIVO' : null;
    if (!nuevoEstado) return res.status(400).json({ ok: false, error: 'estadoMaterial debe ser ACTIVO o INACTIVO' });
    const libro = await db.materialBibliografico.findUnique({ where: { id } });
    if (!libro) return res.status(404).json({ ok: false, error: 'Libro no encontrado' });
    const actualizado = await db.$transaction(async (tx) => {
      const resultado = await tx.materialBibliografico.update({
        where: { id },
        data: { estadoMaterial: nuevoEstado },
        include: { ejemplares: { orderBy: { id: 'asc' } }, configuracionInventario: true }
      });
      await tx.historialCatalogo.create({
        data: {
          materialId: id,
          tituloMaterial: libro.titulo,
          claveInterna: libro.materialId,
          tipoMovimiento: nuevoEstado === 'ACTIVO' ? 'REACTIVACION' : 'DESACTIVACION',
          descripcion: nuevoEstado === 'ACTIVO' ? 'Se reactivo el material ' + libro.titulo : 'Se desactivo el material ' + libro.titulo
        }
      });
      return resultado;
    });
    return res.status(200).json({
      ok: true,
      mensaje: nuevoEstado === 'ACTIVO' ? 'Libro reactivado exitosamente' : 'Libro dado de baja exitosamente',
      libro: actualizado
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, error: 'Error interno del servidor' });
  }
};

const eliminarLibro = async (req, res) => {
  req.body = { estadoMaterial: 'INACTIVO' };
  return cambiarEstadoLibro(req, res);
};

module.exports = { crearLibro, obtenerLibros, obtenerHistorialCatalogo, actualizarLibro, cambiarEstadoLibro, eliminarLibro };