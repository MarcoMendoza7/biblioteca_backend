const express = require("express");
const router = express.Router();
const { listarAdeudos, generarSancion, liquidarAdeudo } = require("../../controllers/adeudos.controller");
const { verificarToken } = require("../../middlewares/autenticacion.middleware");

router.get("/", verificarToken, listarAdeudos);
router.post("/", verificarToken, generarSancion);
router.put("/liquidar", verificarToken, liquidarAdeudo);

module.exports = router;