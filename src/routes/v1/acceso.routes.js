const express = require('express');
const router = express.Router();
const { registrarAcceso, consultarBitacora } = require('../../controllers/acceso.controller');
const { verificarToken, verificarRol } = require('../../middlewares/autenticacion.middleware');

router.post('/', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), registrarAcceso);
router.get('/', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), consultarBitacora);

module.exports = router;