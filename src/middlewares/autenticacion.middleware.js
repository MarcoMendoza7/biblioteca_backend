const jwt = require('jsonwebtoken');

const intentos = new Map();

const limitarIntentosLogin = (req, res, next) => {
  const ip = req.ip;
  const ahora = Date.now();
  const registro = intentos.get(ip) || { count: 0, primerIntento: ahora, bloqueadoHasta: 0 };

  if (registro.bloqueadoHasta > ahora) {
    return res.status(429).json({ ok: false, error: 'Demasiados intentos. Intenta en 15 minutos' });
  }

  if (ahora - registro.primerIntento > 15 * 60 * 1000) {
    registro.count = 0;
    registro.primerIntento = ahora;
    registro.bloqueadoHasta = 0;
  }

  registro.count = registro.count + 1;

  if (registro.count > 5) {
    registro.bloqueadoHasta = ahora + 15 * 60 * 1000;
    intentos.set(ip, registro);
    return res.status(429).json({ ok: false, error: 'Demasiados intentos. Intenta en 15 minutos' });
  }

  intentos.set(ip, registro);
  req._intentoLogin = registro;
  req._ipLogin = ip;
  next();
};

const verificarToken = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ ok: false, error: 'Token no proporcionado' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.usuario = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ ok: false, error: 'Token invalido o expirado' });
  }
};

const verificarRol = (...rolesPermitidos) => {
  return (req, res, next) => {
    if (!req.usuario || !rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({ ok: false, error: 'No tienes permiso para esta accion' });
    }
    next();
  };
};

module.exports = { verificarToken, verificarRol, limitarIntentosLogin, intentos };