require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 80;
const host = PORT == 80 ? 'http://localhost' : `http://localhost:${PORT}`;

app.listen(PORT, () => {
  console.log(`Servidor BIBLIOTECA escuchando en el puerto ${PORT}`);
  console.log(`Swagger disponible en: ${host}/api-docs`);
});