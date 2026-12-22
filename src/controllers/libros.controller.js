const db = require('../config/bd');

const crearLibro = async (req, res) => {
  try {
    let { materialId, rfidTagLibro, titulo, autor, editorial, tipoMaterial, clasificacion, total } = req.body || {};

    materialId = materialId?.toString().trim().replace(/\s+/g, ' ');
    rfidTagLibro = rfidTagLibro?.toString().trim().replace(/\s+/g, ' ');
    titulo = titulo?.toString().trim().replace(/\s+/g, ' ');
    autor = autor?.toString().trim().replace(/\s+/g, ' ');
    editorial = editorial?.toString().trim().replace(/\s+/g, ' ');
    tipoMaterial = tipoMaterial?.toString().trim().replace(/\s+/g, ' ');
    clasificacion = clasificacion?.toString().trim().replace(/\s+/g, ' ');

    if (!materialId || !titulo || !autor) {
      return res.status(400).json({ ok: false, error: 'Los campos materialId, titulo y autor son obligatorios' });
    }
    if (materialId === '' || titulo === '' || autor === '') {
      return res.status(400).json({ ok: false, error: 'Los campos materialId, titulo y autor no pueden estar vacios' });
    }

    if (total !== undefined && isNaN(Number(total))) {
      return res.status(400).json({ ok: false, error: 'total debe ser numero' });
    }
    const totalFinal = total ? Number(total) : 1;

    const materialExiste = await db.materialBibliografico.findFirst({ where: { materialId } });
    if (materialExiste) {
      return res.status(409).json({ ok: false, error: 'Ya existe un libro con ese materialId' });
    }

    if (rfidTagLibro) {
      const rfidExiste = await db.materialBibliografico.findFirst({ where: { rfidTagLibro } });
      if (rfidExiste) {
        return res.status(409).json({ ok: false, error: 'Ya existe un libro con ese rfidTagLibro' });
      }
    }

    const libroExiste = await db.materialBibliografico.findFirst({ where: { titulo, autor } });
    if (libroExiste) {
      return res.status(409).json({ ok: false, error: 'El libro ya existe en la base de datos' });
    }

    const nuevoLibro = await db.materialBibliografico.create({
      data: {
        materialId,
        rfidTagLibro: rfidTagLibro || null,
        titulo,
        autor,
        editorial: editorial || null,
        tipoMaterial: tipoMaterial || null,
        clasificacion: clasificacion || null,
        total: totalFinal,
        cantidadDisponible: totalFinal,
        estadoMaterial: 'ACTIVO'
      }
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
    if (tipoMaterial) where.tipoMaterial = tipoMaterial.trim();
    if (estadoMaterial) where.estadoMaterial = estadoMaterial.trim();

    const libros = await db.materialBibliografico.findMany({ where });
    return res.status(200).json({ ok: true, total: libros.length, libros });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, error: 'Error interno del servidor' });
  }
};

const actualizarLibro = async (req, res) => {
  try {
    const id = Number(req.params.id);
    let { rfidTagLibro, titulo, autor, editorial, tipoMaterial, clasificacion } = req.body || {};

    if (titulo !== undefined) titulo = titulo.toString().trim().replace(/\s+/g, ' ');
    if (autor !== undefined) autor = autor.toString().trim().replace(/\s+/g, ' ');
    if (rfidTagLibro !== undefined) rfidTagLibro = rfidTagLibro.toString().trim();

    const libro = await db.materialBibliografico.findUnique({ where: { id } });
    if (!libro) return res.status(404).json({ ok: false, error: 'Libro no encontrado' });

    if (titulo !== undefined && titulo === '') {
      return res.status(400).json({ ok: false, error: 'El titulo no puede estar vacio' });
    }

    if (rfidTagLibro && rfidTagLibro !== libro.rfidTagLibro && libro.estadoMaterial !== 'ACTIVO') {
      return res.status(400).json({ ok: false, error: 'No se puede modificar el rfidTagLibro de un libro en prestamo' });
    }

    if (rfidTagLibro && rfidTagLibro !== libro.rfidTagLibro) {
      const otro = await db.materialBibliografico.findFirst({ where: { rfidTagLibro } });
      if (otro) return res.status(409).json({ ok: false, error: 'Ya existe otro libro con ese rfidTagLibro' });
    }

    const actualizado = await db.materialBibliografico.update({
      where: { id },
      data: {
        ...(rfidTagLibro && { rfidTagLibro }),
        ...(titulo && { titulo }),
        ...(autor && { autor }),
        ...(editorial !== undefined && { editorial }),
        ...(tipoMaterial !== undefined && { tipoMaterial }),
        ...(clasificacion !== undefined && { clasificacion })
      }
    });

    return res.status(200).json({ ok: true, mensaje: 'Libro actualizado exitosamente', libro: actualizado });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, error: 'Error interno del servidor' });
  }
};

const eliminarLibro = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const libro = await db.materialBibliografico.findUnique({ where: { id } });
    if (!libro) return res.status(404).json({ ok: false, error: 'Libro no encontrado' });

    if (libro.cantidadDisponible < libro.total) {
      return res.status(400).json({ ok: false, error: 'No se puede dar de baja un libro que esta en prestamo' });
    }

    const baja = await db.materialBibliografico.update({
      where: { id },
      data: { estadoMaterial: 'INACTIVO' }
    });

    return res.status(200).json({ ok: true, mensaje: 'Libro dado de baja exitosamente', libro: baja });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ ok: false, error: 'Error interno del servidor' });
  }
};

module.exports = { crearLibro, obtenerLibros, actualizarLibro, eliminarLibro };