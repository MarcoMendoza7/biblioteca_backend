const express = require('express');
const router = express.Router();
const { login, perfil } = require('../../controllers/autenticacion.controller');
const { verificarToken, limitarIntentosLogin } = require('../../middlewares/autenticacion.middleware');

router.post('/login', limitarIntentosLogin, login);
router.get('/perfil', verificarToken, perfil);

module.exports = router;