const bcrypt = require('bcrypt');
const prisma = require('../config/bd');

const modulosSistema = [
  'dashboard',
  'usuarios',
  'accesos',
  'actividades',
  'libros',
  'inventario',
  'donaciones',
  'prestamos',
  'devoluciones',
  'adeudos',
  'reportes',
  'solicitudes',
  'configuracion'
];

const crearPermisosPersonal = () => {
  const permisos = {};
  modulosSistema.forEach((modulo) => {
    permisos[modulo] = {
      visualizar: modulo === 'dashboard',
      registrar: false,
      editar: false,
      eliminar: false
    };
  });
  return permisos;
};

const normalizarPermisos = (permisos) => {
  const resultado = {};
  modulosSistema.forEach((modulo) => {
    const acciones = permisos && typeof permisos === 'object' ? permisos[modulo] : null;
    const visualizar = Boolean(acciones && acciones.visualizar === true);
    resultado[modulo] = {
      visualizar,
      registrar: visualizar && acciones.registrar === true,
      editar: visualizar && acciones.editar === true,
      eliminar: visualizar && acciones.eliminar === true
    };
  });
  return resultado;
};

const formatearCuenta = (cuenta) => ({
  id: cuenta.id,
  nombre: cuenta.nombre,
  login: cuenta.login,
  rol: cuenta.rol,
  estadoUsuario: cuenta.estadoUsuario,
  permisos: cuenta.rol === 'ADMINISTRADOR'
    ? null
    : normalizarPermisos(cuenta.permisos || crearPermisosPersonal())
});

const listarCuentas = async (req, res, next) => {
  try {
    const cuentas = await prisma.cuentaAdmin.findMany({
      orderBy: { id: 'asc' }
    });
    return res.status(200).json({
      ok: true,
      cuentas: cuentas.map(formatearCuenta)
    });
  } catch (error) {
    next(error);
  }
};

const crearCuenta = async (req, res, next) => {
  try {
    const { nombre, login, contrasena, rol, permisos } = req.body;
    if (nombre === undefined || login === undefined || contrasena === undefined) {
      return res.status(400).json({ ok: false, error: 'Los campos nombre, login y contrasena son obligatorios' });
    }
    const nombreLimpio = String(nombre).trim();
    const loginLimpio = String(login).trim();
    const contrasenaLimpia = String(contrasena).trim();
    if (nombreLimpio === '' || loginLimpio === '' || contrasenaLimpia === '') {
      return res.status(400).json({ ok: false, error: 'El nombre, login y contrasena no pueden estar vacios' });
    }
    if (contrasenaLimpia.length < 6) {
      return res.status(400).json({ ok: false, error: 'La contrasena debe tener al menos 6 caracteres' });
    }
    const rolLimpio = String(rol || 'PERSONAL').trim().toUpperCase();
    const rolFinal = rolLimpio === 'ADMIN' || rolLimpio === 'ADMINISTRADOR' ? 'ADMINISTRADOR' : 'TECNICO';
    const existente = await prisma.cuentaAdmin.findUnique({
      where: { login: loginLimpio }
    });
    if (existente) {
      return res.status(409).json({ ok: false, error: 'Ya existe una cuenta con ese nombre de usuario' });
    }
    const contrasenaHash = await bcrypt.hash(contrasenaLimpia, 10);
    const cuenta = await prisma.cuentaAdmin.create({
      data: {
        nombre: nombreLimpio,
        login: loginLimpio,
        contrasena: contrasenaHash,
        rol: rolFinal,
        estadoUsuario: 'ACTIVO',
        permisos: rolFinal === 'ADMINISTRADOR'
          ? null
          : normalizarPermisos(permisos || crearPermisosPersonal())
      }
    });
    return res.status(201).json({
      ok: true,
      mensaje: 'La cuenta se creo correctamente. Ahora puedes asignarle sus permisos.',
      cuenta: formatearCuenta(cuenta)
    });
  } catch (error) {
    next(error);
  }
};

const cambiarEstadoCuenta = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ ok: false, error: 'El id de la cuenta no es valido' });
    }
    const cuenta = await prisma.cuentaAdmin.findUnique({
      where: { id }
    });
    if (!cuenta) {
      return res.status(404).json({ ok: false, error: 'No se encontro la cuenta' });
    }
    if (cuenta.id === req.usuario.id) {
      return res.status(400).json({ ok: false, error: 'No puedes desactivar tu propia cuenta' });
    }
    const activar = cuenta.estadoUsuario !== 'ACTIVO';
    if (!activar && cuenta.rol === 'ADMINISTRADOR') {
      const administradoresActivos = await prisma.cuentaAdmin.count({
        where: { rol: 'ADMINISTRADOR', estadoUsuario: 'ACTIVO' }
      });
      if (administradoresActivos <= 1) {
        return res.status(400).json({ ok: false, error: 'Debe existir al menos un administrador activo' });
      }
    }
    const actualizada = await prisma.cuentaAdmin.update({
      where: { id },
      data: { estadoUsuario: activar ? 'ACTIVO' : 'INACTIVO' }
    });
    return res.status(200).json({
      ok: true,
      mensaje: activar ? 'La cuenta se activo correctamente.' : 'La cuenta se desactivo correctamente.',
      cuenta: formatearCuenta(actualizada)
    });
  } catch (error) {
    next(error);
  }
};

const restablecerContrasena = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { contrasena } = req.body;
    if (!Number.isInteger(id)) {
      return res.status(400).json({ ok: false, error: 'El id de la cuenta no es valido' });
    }
    if (contrasena === undefined || String(contrasena).trim() === '') {
      return res.status(400).json({ ok: false, error: 'La contrasena es obligatoria' });
    }
    if (String(contrasena).trim().length < 6) {
      return res.status(400).json({ ok: false, error: 'La contrasena debe tener al menos 6 caracteres' });
    }
    const cuenta = await prisma.cuentaAdmin.findUnique({
      where: { id }
    });
    if (!cuenta) {
      return res.status(404).json({ ok: false, error: 'No se encontro la cuenta' });
    }
    const contrasenaHash = await bcrypt.hash(String(contrasena).trim(), 10);
    await prisma.cuentaAdmin.update({
      where: { id },
      data: { contrasena: contrasenaHash }
    });
    return res.status(200).json({
      ok: true,
      mensaje: 'La contrasena se restablecio correctamente.'
    });
  } catch (error) {
    next(error);
  }
};

const actualizarPermisos = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { permisos } = req.body;
    if (!Number.isInteger(id)) {
      return res.status(400).json({ ok: false, error: 'El id de la cuenta no es valido' });
    }
    if (!permisos || typeof permisos !== 'object' || Array.isArray(permisos)) {
      return res.status(400).json({ ok: false, error: 'Los permisos son obligatorios' });
    }
    const cuenta = await prisma.cuentaAdmin.findUnique({
      where: { id }
    });
    if (!cuenta) {
      return res.status(404).json({ ok: false, error: 'No se encontro la cuenta' });
    }
    if (cuenta.rol === 'ADMINISTRADOR') {
      return res.status(400).json({ ok: false, error: 'Los permisos solo se asignan a cuentas de personal' });
    }
    const actualizada = await prisma.cuentaAdmin.update({
      where: { id },
      data: { permisos: normalizarPermisos(permisos) }
    });
    return res.status(200).json({
      ok: true,
      mensaje: 'Los permisos se actualizaron correctamente.',
      cuenta: formatearCuenta(actualizada)
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listarCuentas,
  crearCuenta,
  cambiarEstadoCuenta,
  restablecerContrasena,
  actualizarPermisos
};