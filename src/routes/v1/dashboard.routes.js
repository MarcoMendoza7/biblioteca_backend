const express = require('express');
const router = express.Router();
const { obtenerResumen } = require('../../controllers/dashboard.controller');
const { verificarToken } = require('../../middlewares/autenticacion.middleware');

router.get('/resumen', verificarToken, obtenerResumen);

module.exports = router;

