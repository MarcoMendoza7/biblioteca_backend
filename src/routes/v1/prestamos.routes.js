const express = require('express');
const router = express.Router();
const { crearPrestamo, consultarPrestamos, actualizarPrestamo, devolverPrestamo, cancelarPrestamo } = require('../../controllers/prestamos.controller');
const { verificarToken } = require('../../middlewares/autenticacion.middleware');

router.post('/', verificarToken, crearPrestamo);
router.get('/', verificarToken, consultarPrestamos);
router.put('/:id', verificarToken, actualizarPrestamo);
router.patch('/:id/devolver', verificarToken, devolverPrestamo);
router.patch('/:id/cancelar', verificarToken, cancelarPrestamo);

module.exports = router;