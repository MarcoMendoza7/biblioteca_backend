const prisma = require('../config/bd');

const camposTexto = [
  'estado', 'numero', 'nombreLibro', 'editorial', 'editorial2',
  'anio', 'edicion', 'reimpresion', 'anioReimpresion', 'paginas',
  'numeroEjemplar', 'isbn', 'clave', 'asignacionArea', 'subarea',
  'carreraDonante', 'donacionAdquisicion', 'numeroCuenta1',
  'alumnoPersona1', 'numeroCuenta2', 'alumnoPersona2',
  'fechaFormato', 'fechaIngreso', 'periodo', 'folioComprobacion1',
  'folioComprobacion2', 'idioma', 'descripcion', 'letraPasillo',
  'anaquel', 'bandeja', 'rightLeft', 'tipoMaterial'
];

function limpiarDatos(body) {
  const datos = {};
  for (const campo of camposTexto) {
    datos[campo] = body[campo] ? String(body[campo]).trim() : '';
  }
  if (!datos.estado) datos.estado = 'Único';
  if (!datos.donacionAdquisicion) datos.donacionAdquisicion = 'Donación';
  if (!datos.tipoMaterial) datos.tipoMaterial = 'Libro';
  datos.cantidadRecibida = Number(body.cantidadRecibida);
  datos.autores = Array.isArray(body.autores)
    ? body.autores
        .map((autor) => ({
          nombre: autor && autor.nombre ? String(autor.nombre).trim() : '',
          vc: autor && autor.vc ? String(autor.vc).trim() : ''
        }))
        .filter((autor) => autor.nombre !== '')
    : [];
  return datos;
}

function validarDatos(datos) {
  if (!datos.nombreLibro) return 'El nombre del material es obligatorio.';
  if (!Number.isInteger(datos.cantidadRecibida) || datos.cantidadRecibida < 1) {
    return 'La cantidad recibida debe ser al menos 1.';
  }
  if (!datos.clave && !datos.isbn) {
    return 'Debes proporcionar el ISBN o la clave del material.';
  }
  return null;
}

function nombresAutores(datos) {
  return datos.autores.map((autor) => autor.nombre);
}

function combinarAutores(existentes, nuevos) {
  const resultado = existentes ? existentes.split(',').map((a) => a.trim()).filter(Boolean) : [];
  const registrados = new Set(resultado.map((a) => a.toLowerCase()));
  for (const autor of nuevos) {
    if (!registrados.has(autor.toLowerCase())) {
      resultado.push(autor);
      registrados.add(autor.toLowerCase());
    }
  }
  return resultado.join(', ');
}

const consultarDonaciones = async (req, res, next) => {
  try {
    const donaciones = await prisma.donacion.findMany({
      orderBy: { fechaRegistro: 'desc' }
    });
    return res.status(200).json({ ok: true, total: donaciones.length, donaciones });
  } catch (error) {
    next(error);
  }
};

const registrarDonacion = async (req, res, next) => {
  try {
    const datos = limpiarDatos(req.body);
    const errorValidacion = validarDatos(datos);
    if (errorValidacion) {
      return res.status(400).json({ ok: false, error: errorValidacion });
    }

    const donacion = await prisma.$transaction(async (tx) => {
      let material = null;
      if (datos.isbn) {
        material = await tx.materialBibliografico.findUnique({ where: { isbn: datos.isbn } });
      }
      if (!material && datos.clave) {
        material = await tx.materialBibliografico.findFirst({ where: { claveGenerada: datos.clave } });
      }

      if (material) {
        material = await tx.materialBibliografico.update({
          where: { id: material.id },
          data: {
            autor: combinarAutores(material.autor, nombresAutores(datos)),
            total: material.total + datos.cantidadRecibida,
            cantidadDisponible: material.cantidadDisponible + datos.cantidadRecibida
          }
        });
      } else {
        material = await tx.materialBibliografico.create({
          data: {
            materialId: datos.clave || `DON-${Date.now()}`,
            titulo: datos.nombreLibro,
            autor: nombresAutores(datos).join(', '),
            tipoMaterial: datos.tipoMaterial.toUpperCase().replace(/ /g, '_'),
            clasificacion: datos.asignacionArea || null,
            editorial: datos.editorial || datos.editorial2 || null,
            fechaPublicacion: Number(datos.anio) || new Date().getFullYear(),
            isbn: datos.isbn || null,
            descripcion: datos.descripcion || null,
            claveGenerada: datos.clave || null,
            areaAsignada: datos.subarea || datos.asignacionArea || null,
            pasillo: datos.letraPasillo || null,
            estante: datos.anaquel || null,
            nivel: datos.bandeja || null,
            total: datos.cantidadRecibida,
            cantidadDisponible: datos.cantidadRecibida
          }
        });
      }

      const totalDonados = await tx.ejemplarMaterial.count({
        where: { codigo: { startsWith: 'DON-' } }
      });
      const codigosEjemplares = [];
      for (let i = 0; i < datos.cantidadRecibida; i += 1) {
        const codigo = `DON-${String(totalDonados + i + 1).padStart(6, '0')}`;
        codigosEjemplares.push(codigo);
        await tx.ejemplarMaterial.create({
          data: {
            materialId: material.id,
            codigo,
            pasillo: datos.letraPasillo || null,
            estante: datos.anaquel || null,
            nivel: datos.bandeja || null
          }
        });
      }

      return tx.donacion.create({
        data: { ...datos, idMaterial: material.id, codigosEjemplares }
      });
    });

    return res.status(201).json({ ok: true, mensaje: 'Donación registrada exitosamente', donacion });
  } catch (error) {
    next(error);
  }
};

const actualizarDonacion = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.donacion.findUnique({ where: { id } });
    if (!existente) {
      return res.status(404).json({ ok: false, error: 'No se encontró la donación que deseas actualizar.' });
    }
    const datos = limpiarDatos(req.body);
    const errorValidacion = validarDatos(datos);
    if (errorValidacion) {
      return res.status(400).json({ ok: false, error: errorValidacion });
    }
    datos.cantidadRecibida = existente.cantidadRecibida;

    const donacion = await prisma.$transaction(async (tx) => {
      await tx.materialBibliografico.update({
        where: { id: existente.idMaterial },
        data: {
          titulo: datos.nombreLibro,
          autor: nombresAutores(datos).join(', '),
          tipoMaterial: datos.tipoMaterial.toUpperCase().replace(/ /g, '_'),
          clasificacion: datos.asignacionArea || null,
          editorial: datos.editorial || datos.editorial2 || null,
          fechaPublicacion: Number(datos.anio) || undefined,
          descripcion: datos.descripcion || null,
          claveGenerada: datos.clave || null,
          areaAsignada: datos.subarea || datos.asignacionArea || null,
          pasillo: datos.letraPasillo || null,
          estante: datos.anaquel || null,
          nivel: datos.bandeja || null
        }
      });
      return tx.donacion.update({ where: { id }, data: datos });
    });

    return res.status(200).json({ ok: true, mensaje: 'Donación actualizada exitosamente', donacion });
  } catch (error) {
    next(error);
  }
};

module.exports = { consultarDonaciones, registrarDonacion, actualizarDonacion };

