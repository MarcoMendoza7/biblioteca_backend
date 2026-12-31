const prisma = require('../config/bd');

function nombreUsuario(usuario) {
  if (!usuario) return 'Sin usuario';
  return [usuario.nombre, usuario.apellido1, usuario.apellido2]
    .filter(Boolean)
    .join(' ');
}

async function obtenerResumen(req, res) {
  try {
    const ahora = new Date();
    const inicioHoy = new Date(
      ahora.toLocaleString('en-US', { timeZone: 'America/Mexico_City' }),
    );
    inicioHoy.setHours(0, 0, 0, 0);
    const finHoy = new Date(inicioHoy);
    finHoy.setDate(finHoy.getDate() + 1);

    const [
      titulos,
      ejemplaresDisponibles,
      prestamosActivos,
      prestamosVencidos,
      usuarios,
      accesosHoy,
      prestamosRecientes,
      actividadesRecientes,
    ] = await Promise.all([
      prisma.materialBibliografico.count({
        where: { estadoMaterial: 'ACTIVO' },
      }),
      prisma.ejemplarMaterial.count({
        where: { estado: 'DISPONIBLE' },
      }),
      prisma.prestamo.count({
        where: { estadoPrestamo: { in: ['ACTIVO', 'VENCIDO'] } },
      }),
      prisma.prestamo.count({
        where: {
          estadoPrestamo: { in: ['ACTIVO', 'VENCIDO'] },
          fechaLimite: { lt: inicioHoy },
        },
      }),
      prisma.usuario.count(),
      prisma.bitacoraAcceso.count({
        where: { fechaEntrada: { gte: inicioHoy, lt: finHoy } },
      }),
      prisma.prestamo.findMany({
        orderBy: { fechaPrestamo: 'desc' },
        take: 5,
        include: { usuario: true, material: true, devolucion: true },
      }),
      prisma.actividadRealizada.findMany({
        orderBy: { fechaHora: 'desc' },
        take: 5,
      }),
    ]);

    const actividadPrestamos = prestamosRecientes.map((prestamo) => {
      let status = 'Pendiente';
      if (prestamo.estadoPrestamo === 'DEVUELTO') status = 'Devuelto';
      else if (prestamo.fechaLimite < inicioHoy) status = 'Vencido';

      return {
        id: 'prestamo-' + prestamo.id,
        user: nombreUsuario(prestamo.usuario),
        action:
          status === 'Devuelto'
            ? 'Devolución registrada'
            : 'Préstamo registrado',
        material: prestamo.material ? prestamo.material.titulo : '',
        date:
          status === 'Devuelto' && prestamo.devolucion
            ? prestamo.devolucion.fechaDevolucion
            : prestamo.fechaPrestamo,
        status,
      };
    });

    const actividadActividades = actividadesRecientes.map((actividad) => ({
      id: 'actividad-' + actividad.id,
      user: actividad.nombreCompleto,
      action: actividad.tipoActividad,
      material: actividad.material || actividad.descripcion,
      date: actividad.fechaHora,
      status: 'Registrado',
    }));

    const actividadReciente = [...actividadPrestamos, ...actividadActividades]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 5)
      .map((item) => ({
        ...item,
        date: new Date(item.date).toLocaleDateString('es-MX', {
          timeZone: 'America/Mexico_City',
        }),
      }));

    return res.status(200).json({
      ok: true,
      resumen: {
        books: titulos,
        copies: ejemplaresDisponibles,
        loans: prestamosActivos,
        overdue: prestamosVencidos,
        users: usuarios,
        access: accesosHoy,
      },
      actividadReciente,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      ok: false,
      error: 'Error al consultar el resumen del panel',
    });
  }
}

module.exports = { obtenerResumen };

