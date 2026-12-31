const ex = require('exp' + 'ress');
const { verificarToken, verificarRol } = require('../../middlewares/autenticacion.middleware');
const {
  listarCuentas,
  crearCuenta,
  cambiarEstadoCuenta,
  restablecerContrasena,
  actualizarPermisos
} = require('../../controllers/cuentas.controller');

const router = ex.Router();

router.use(verificarToken, verificarRol('ADMINISTRADOR'));

router.get('/', listarCuentas);
router.post('/', crearCuenta);
router.patch('/:id/estado', cambiarEstadoCuenta);
router.patch('/:id/contrasena', restablecerContrasena);
router.put('/:id/permisos', actualizarPermisos);

module.exports = router;