const express = require('express');
const router = express.Router();
const { consultarDonaciones, registrarDonacion, actualizarDonacion } = require('../../controllers/donaciones.controller');
const { verificarToken, verificarRol } = require('../../middlewares/autenticacion.middleware');

router.get('/', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), consultarDonaciones);
router.post('/', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), registrarDonacion);
router.put('/:id', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), actualizarDonacion);

module.exports = router;
