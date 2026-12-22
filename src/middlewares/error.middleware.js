const errorMiddleware = (err, req, res, next) => {
  console.error('Error:', err);

  if (err.message === 'Origen no permitido por CORS') {
    return res.status(403).json({ ok: false, error: err.message });
  }

  return res.status(500).json({ ok: false, error: 'Error interno del servidor' });
};

module.exports = errorMiddleware;