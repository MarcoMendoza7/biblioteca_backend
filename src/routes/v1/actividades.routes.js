const express = require('express');
const router = express.Router();
const {
  consultarActividades,
  registrarActividad,
} = require('../../controllers/actividades.controller');
const {
  verificarToken,
} = require('../../middlewares/autenticacion.middleware');

router.get('/', verificarToken, consultarActividades);
router.post('/', verificarToken, registrarActividad);

module.exports = router;