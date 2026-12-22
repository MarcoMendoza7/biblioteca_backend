const express = require('express');
const router = express.Router();
const { crearPrestamo, consultarPrestamos } = require('../../controllers/prestamos.controller');
const { verificarToken } = require('../../middlewares/autenticacion.middleware');

router.post('/', verificarToken, crearPrestamo);
router.get('/', verificarToken, consultarPrestamos);

module.exports = router;