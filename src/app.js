const ex = require('exp' + 'ress');
const cors = require('cors');
const { swaggerUi, swaggerDocument } = require('./config/swagger');
const errorMiddleware = require('./middlewares/error.middleware');

const app = ex();

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origen no permitido por CORS'));
  },
  credentials: true
}));

app.use(ex.json());

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, servicio: 'biblioteca-backend' });
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

const autenticacionRoutes = require('./routes/v1/autenticacion.routes');
app.use('/api/v1/autenticacion', autenticacionRoutes);

const accesoRoutes = require('./routes/v1/acceso.routes');
app.use('/api/v1/acceso', accesoRoutes);

const usuariosRoutes = require('./routes/v1/usuarios.routes');
app.use('/api/v1/usuarios', usuariosRoutes);

const librosRoutes = require('./routes/v1/libros.routes');
app.use('/api/v1/libros', librosRoutes);

const prestamosRoutes = require('./routes/v1/prestamos.routes');
app.use('/api/v1/prestamos', prestamosRoutes);

const devolucionesRoutes = require("./routes/v1/devoluciones.routes");
app.use("/api/v1/devoluciones", devolucionesRoutes);

const adeudosRoutes = require("./routes/v1/adeudos.routes");
app.use("/api/v1/adeudos", adeudosRoutes);

const reportesRoutes = require("./routes/v1/reportes.routes");
app.use("/api/v1/reportes", reportesRoutes);

const solicitudesRoutes = require("./routes/v1/solicitudes.routes");
app.use("/api/v1/solicitudes", solicitudesRoutes);

const donacionesRoutes = require("./routes/v1/donaciones.routes");
app.use("/api/v1/donaciones", donacionesRoutes);

const inventarioRoutes = require("./routes/v1/inventario.routes");
app.use("/api/v1/inventario", inventarioRoutes);

const actividadesRoutes = require("./routes/v1/actividades.routes");
app.use("/api/v1/actividades", actividadesRoutes);

const dashboardRoutes = require("./routes/v1/dashboard.routes");
app.use("/api/v1/dashboard", dashboardRoutes);

const cuentasRoutes = require("./routes/v1/cuentas.routes");
app.use("/api/v1/cuentas", cuentasRoutes);

app.use((req, res) => {
  return res.status(404).json({ ok: false, error: 'Ruta no encontrada' });
});

app.use(errorMiddleware);

module.exports = app;