const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../config/bd');
const { intentos } = require('../middlewares/autenticacion.middleware');

const login = async (req, res, next) => {
  try {
    const { login, contrasena } = req.body;

    if (login === undefined || contrasena === undefined) {
      return res.status(400).json({ ok: false, error: 'Los campos login y contrasena son obligatorios' });
    }

    const loginLimpio = String(login).trim();
    const contrasenaLimpia = String(contrasena).trim();

    if (loginLimpio === '' || contrasenaLimpia === '') {
      return res.status(400).json({ ok: false, error: 'El login y la contrasena no pueden estar vacios' });
    }

    const usuario = await prisma.cuentaAdmin.findUnique({
      where: { login: loginLimpio }
    });

    if (!usuario) {
      return res.status(404).json({ ok: false, error: 'Cuenta no encontrada' });
    }

    if (usuario.estadoUsuario !== 'ACTIVO') {
      return res.status(403).json({ ok: false, error: 'Cuenta inactiva, suspendida o dada de baja' });
    }

    const contrasenaValida = await bcrypt.compare(contrasenaLimpia, usuario.contrasena);

    if (!contrasenaValida) {
      return res.status(401).json({ ok: false, error: 'Contrasena incorrecta' });
    }

    intentos.delete(req._ipLogin);

    const token = jwt.sign(
      {
        id: usuario.id,
        login: usuario.login,
        rol: usuario.rol
      },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    return res.status(200).json({
      ok: true,
      mensaje: 'Inicio de sesion exitoso',
      token,
      usuario: {
        id: usuario.id,
        login: usuario.login,
        nombre: usuario.nombre,
        rol: usuario.rol,
        permisos: usuario.permisos
      }
    });
  } catch (error) {
    next(error);
  }
};

const perfil = async (req, res, next) => {
  try {
    const usuario = await prisma.cuentaAdmin.findUnique({
      where: { id: req.usuario.id },
      select: {
        id: true,
        login: true,
        nombre: true,
        rol: true,
        estadoUsuario: true,
        permisos: true
      }
    });

    if (!usuario) {
      return res.status(404).json({ ok: false, error: 'Cuenta no encontrada' });
    }

    return res.status(200).json({
      ok: true,
      usuario
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { login, perfil };