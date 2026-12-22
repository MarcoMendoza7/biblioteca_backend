const path = require('path');
const swaggerUi = require('swagger-ui-express');
const swaggerDocument = require(path.resolve(__dirname, '../../swagger.json'));

module.exports = {
  swaggerUi,
  swaggerDocument
};