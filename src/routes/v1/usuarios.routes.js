const express = require('express');
const router = express.Router();
const {
  consultarUsuarios,
  consultarHistorialUsuarios,
  crearUsuario,
  actualizarUsuario,
  cambiarEstadoUsuario
} = require('../../controllers/usuarios.controller');
const { verificarToken, verificarRol } = require('../../middlewares/autenticacion.middleware');

router.get('/', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), consultarUsuarios);
router.get('/historial', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), consultarHistorialUsuarios);
router.post('/', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), crearUsuario);
router.put('/:codigoUsuario', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), actualizarUsuario);
router.patch('/:codigoUsuario/estado', verificarToken, verificarRol('ADMINISTRADOR', 'TECNICO'), cambiarEstadoUsuario);

module.exports = router;