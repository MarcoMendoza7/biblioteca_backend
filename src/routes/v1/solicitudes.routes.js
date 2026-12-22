const express = require("express");
const router = express.Router();
const auth = require("../../middlewares/autenticacion.middleware");
const verificarToken = auth.verificarToken || auth;
const { crearSolicitud, listarSolicitudes, actualizarEstadoSolicitud } = require("../../controllers/solicitudes.controller");

router.post("/", verificarToken, crearSolicitud);
router.get("/", verificarToken, listarSolicitudes);
router.patch("/:idSolicitud/estado", verificarToken, actualizarEstadoSolicitud);

module.exports = router;