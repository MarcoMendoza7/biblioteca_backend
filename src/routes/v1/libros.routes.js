const express = require('express');
const router = express.Router();
const { crearLibro, obtenerLibros, actualizarLibro, eliminarLibro } = require('../../controllers/libros.controller');
const { verificarToken } = require('../../middlewares/autenticacion.middleware');

router.post('/', verificarToken, crearLibro);
router.get('/', verificarToken, obtenerLibros);
router.put('/:id', verificarToken, actualizarLibro);
router.delete('/:id', verificarToken, eliminarLibro);

module.exports = router;