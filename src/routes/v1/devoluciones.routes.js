const express = require("express");
const router = express.Router();
const { crearDevolucion, renovarPrestamo } = require("../../controllers/devoluciones.controller");
const { verificarToken } = require("../../middlewares/autenticacion.middleware");

router.post("/", verificarToken, crearDevolucion);
router.put("/renovacion", verificarToken, renovarPrestamo);

module.exports = router;