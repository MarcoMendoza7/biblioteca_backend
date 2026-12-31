const express = require('express');
const router = express.Router();
const { obtenerInventario, guardarConfiguracion, registrarMovimiento, actualizarEjemplares } = require('../../controllers/inventario.controller');
const { verificarToken } = require('../../middlewares/autenticacion.middleware');

router.get('/', verificarToken, obtenerInventario);
router.put('/configuracion/:idMaterial', verificarToken, guardarConfiguracion);
router.post('/movimientos', verificarToken, registrarMovimiento);
router.put('/ejemplares/:idMaterial', verificarToken, actualizarEjemplares);

module.exports = router;

