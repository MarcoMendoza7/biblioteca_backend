const express = require('express');
const router = express.Router();
const { crearLibro, obtenerLibros, obtenerHistorialCatalogo, actualizarLibro, cambiarEstadoLibro, eliminarLibro } = require('../../controllers/libros.controller');
const { verificarToken } = require('../../middlewares/autenticacion.middleware');

router.get('/historial', verificarToken, obtenerHistorialCatalogo);
router.post('/', verificarToken, crearLibro);
router.get('/', verificarToken, obtenerLibros);
router.put('/:id', verificarToken, actualizarLibro);
router.patch('/:id/estado', verificarToken, cambiarEstadoLibro);
router.patch('/:id/desactivar', verificarToken, (req, res, next) => {
    req.body = { ...req.body, activo: false, estado: 'INACTIVO' };
    return cambiarEstadoLibro(req, res, next);
});
router.patch('/:id/reactivar', verificarToken, (req, res, next) => {
    req.body = { ...req.body, activo: true, estado: 'ACTIVO' };
    return cambiarEstadoLibro(req, res, next);
});
router.delete('/:id', verificarToken, eliminarLibro);

module.exports = router;