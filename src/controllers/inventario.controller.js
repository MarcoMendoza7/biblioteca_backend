const prisma = require('../config/bd');

const ESTADOS = ['Disponible', 'Prestado', 'En reparación', 'Extraviado', 'Dado de baja'];
const estadoBackend = {
  Disponible: 'DISPONIBLE',
  Prestado: 'PRESTADO',
  'En reparación': 'EN_REPARACION',
  Extraviado: 'EXTRAVIADO',
  'Dado de baja': 'DADO_DE_BAJA',
};

function existenciasVacias() {
  return { Disponible: 0, Prestado: 0, 'En reparación': 0, Extraviado: 0, 'Dado de baja': 0 };
}

function convertirConfiguracion(configuracion) {
  return {
    idMaterial: configuracion.materialId,
    modalidad: configuracion.modalidad,
    existencias: { ...existenciasVacias(), ...configuracion.existencias },
    fechaActualizacion: configuracion.fechaActualizacion,
  };
}

function convertirMovimiento(movimiento) {
  return {
    id: movimiento.id,
    idMaterial: movimiento.materialId,
    tituloMaterial: movimiento.tituloMaterial,
    tipo: movimiento.tipo,
    cantidad: movimiento.cantidad,
    estado: movimiento.estado,
    estadoAnterior: movimiento.estadoAnterior || undefined,
    estadoNuevo: movimiento.estadoNuevo || undefined,
    motivo: movimiento.motivo,
    responsable: movimiento.responsable,
    fecha: movimiento.fecha,
  };
}

const obtenerInventario = async (req, res) => {
  try {
    const configuraciones = await prisma.configuracionInventario.findMany();
    const movimientos = await prisma.movimientoInventario.findMany({ orderBy: { fecha: 'desc' } });
    return res.status(200).json({
      ok: true,
      configuraciones: configuraciones.map(convertirConfiguracion),
      movimientos: movimientos.map(convertirMovimiento),
    });
  } catch (error) {
    return res.status(500).json({ ok: false, mensaje: 'Error al obtener el inventario', error: error.message });
  }
};

const guardarConfiguracion = async (req, res) => {
  try {
    const materialId = Number(req.params.idMaterial);
    const { modalidad, existencias } = req.body;
    const material = await prisma.materialBibliografico.findUnique({ where: { id: materialId } });
    if (!material) return res.status(404).json({ ok: false, mensaje: 'Material no encontrado' });
    if (!['Individual', 'Cantidad', 'Mixto'].includes(modalidad)) {
      return res.status(400).json({ ok: false, mensaje: 'Modalidad no válida' });
    }
    const limpias = existenciasVacias();
    for (const estado of ESTADOS) {
      const cantidad = Number(existencias?.[estado] ?? 0);
      if (!Number.isInteger(cantidad) || cantidad < 0) {
        return res.status(400).json({ ok: false, mensaje: `La cantidad de "${estado}" debe ser un entero mayor o igual a cero` });
      }
      limpias[estado] = cantidad;
    }
    const configuracion = await prisma.configuracionInventario.upsert({
      where: { materialId },
      update: { modalidad, existencias: limpias },
      create: { materialId, modalidad, existencias: limpias },
    });
    return res.status(200).json({ ok: true, configuracion: convertirConfiguracion(configuracion) });
  } catch (error) {
    return res.status(500).json({ ok: false, mensaje: 'Error al guardar la configuración', error: error.message });
  }
};

const registrarMovimiento = async (req, res) => {
  try {
    const { idMaterial, tipo, cantidad, estado, estadoAnterior, estadoNuevo, motivo, responsable, modalidad } = req.body;
    const materialId = Number(idMaterial);
    const cantidadNumero = Number(cantidad);
    const material = await prisma.materialBibliografico.findUnique({
      where: { id: materialId },
      include: { ejemplares: true },
    });
    if (!material) return res.status(404).json({ ok: false, mensaje: 'No se encontró el material seleccionado.' });
    if (!Number.isInteger(cantidadNumero) || cantidadNumero <= 0) {
      return res.status(400).json({ ok: false, mensaje: 'La cantidad debe ser un número entero mayor a cero.' });
    }
    if (!motivo || !String(motivo).trim()) return res.status(400).json({ ok: false, mensaje: 'Debes indicar el motivo del movimiento.' });
    if (!ESTADOS.includes(estado)) return res.status(400).json({ ok: false, mensaje: 'Selecciona un estado válido.' });

    const existente = await prisma.configuracionInventario.findUnique({ where: { materialId } });
    const modalidadFinal = modalidad || existente?.modalidad || (material.ejemplares.length > 0 ? 'Individual' : 'Cantidad');
    if (modalidadFinal === 'Individual') {
      return res.status(400).json({ ok: false, mensaje: 'Este material utiliza ejemplares individuales. Cambia su modalidad a Mixto para manejar unidades agrupadas.' });
    }
    if (modalidadFinal === 'Cantidad' && material.ejemplares.length > 0) {
      return res.status(400).json({ ok: false, mensaje: 'Este material tiene ejemplares individuales. Utiliza la modalidad Mixto.' });
    }

    const existencias = { ...existenciasVacias(), ...(existente?.existencias || {}) };
    if (tipo === 'Alta' || tipo === 'Ajuste') existencias[estado] += cantidadNumero;
    if (tipo === 'Baja') {
      if (estado === 'Dado de baja') return res.status(400).json({ ok: false, mensaje: 'No puedes dar de baja unidades que ya están dadas de baja.' });
      if (estado === 'Prestado') return res.status(400).json({ ok: false, mensaje: 'No puedes dar de baja unidades que están prestadas.' });
      if (existencias[estado] < cantidadNumero) return res.status(400).json({ ok: false, mensaje: 'No hay suficientes existencias en ese estado para registrar la baja.' });
      existencias[estado] -= cantidadNumero;
      existencias['Dado de baja'] += cantidadNumero;
    }
    if (tipo === 'Cambio de estado') {
      if (!ESTADOS.includes(estadoAnterior) || !ESTADOS.includes(estadoNuevo)) {
        return res.status(400).json({ ok: false, mensaje: 'Selecciona estados válidos.' });
      }
      if (estadoAnterior === estadoNuevo) return res.status(400).json({ ok: false, mensaje: 'Los estados seleccionados son iguales.' });
      if (existencias[estadoAnterior] < cantidadNumero) {
        return res.status(400).json({ ok: false, mensaje: 'No hay suficientes unidades en el estado de origen.' });
      }
      existencias[estadoAnterior] -= cantidadNumero;
      existencias[estadoNuevo] += cantidadNumero;
    }
    if (!['Alta', 'Baja', 'Ajuste', 'Cambio de estado'].includes(tipo)) {
      return res.status(400).json({ ok: false, mensaje: 'Tipo de movimiento no válido.' });
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const configuracion = await tx.configuracionInventario.upsert({
        where: { materialId },
        update: { modalidad: modalidadFinal, existencias },
        create: { materialId, modalidad: modalidadFinal, existencias },
      });
      const movimiento = await tx.movimientoInventario.create({
        data: {
          materialId,
          tituloMaterial: material.titulo,
          tipo,
          cantidad: cantidadNumero,
          estado,
          estadoAnterior: tipo === 'Cambio de estado' ? estadoAnterior : null,
          estadoNuevo: tipo === 'Cambio de estado' ? estadoNuevo : null,
          motivo: String(motivo).trim(),
          responsable: String(responsable || '').trim() || 'Administrador',
        },
      });
      return { configuracion, movimiento };
    });

    return res.status(201).json({
      ok: true,
      configuracion: convertirConfiguracion(resultado.configuracion),
      movimiento: convertirMovimiento(resultado.movimiento),
    });
  } catch (error) {
    return res.status(500).json({ ok: false, mensaje: 'Error al registrar el movimiento', error: error.message });
  }
};

const actualizarEjemplares = async (req, res) => {
  try {
    const materialId = Number(req.params.idMaterial);
    const ejemplares = req.body.ejemplares || [];
    for (const ejemplar of ejemplares) {
      if (!ejemplar.codigo || !String(ejemplar.codigo).trim()) {
        return res.status(400).json({ ok: false, mensaje: 'Todos los ejemplares deben tener un código.' });
      }
      if (!estadoBackend[ejemplar.estado]) {
        return res.status(400).json({ ok: false, mensaje: 'Estado de ejemplar no válido.' });
      }
    }
    await prisma.$transaction(
      ejemplares.map((ejemplar) =>
        prisma.ejemplarMaterial.update({
          where: { id: Number(ejemplar.id) },
          data: {
            codigo: String(ejemplar.codigo).trim(),
            estado: estadoBackend[ejemplar.estado],
            pasillo: ejemplar.ubicacion?.pasillo || null,
            estante: ejemplar.ubicacion?.estante || null,
            nivel: ejemplar.ubicacion?.nivel || null,
          },
        })
      )
    );
    return res.status(200).json({ ok: true, mensaje: 'Ejemplares actualizados', idMaterial: materialId });
  } catch (error) {
    return res.status(500).json({ ok: false, mensaje: 'Error al actualizar los ejemplares', error: error.message });
  }
};

module.exports = { obtenerInventario, guardarConfiguracion, registrarMovimiento, actualizarEjemplares };

