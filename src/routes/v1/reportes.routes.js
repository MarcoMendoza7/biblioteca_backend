const express = require("express");
const router = express.Router();
const { obtenerReportes } = require("../../controllers/reportes.controller");
const { verificarToken, verificarRol } = require("../../middlewares/autenticacion.middleware");

router.get("/", verificarToken, verificarRol("ADMINISTRADOR", "TECNICO"), obtenerReportes);

module.exports = router;