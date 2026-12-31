const prisma = require('../config/bd');

const TIPOS_USUARIO = ['ALUMNO', 'DOCENTE', 'PERSONAL', 'ADMINISTRATIVO', 'VISITANTE'];
const ESTADOS_USUARIO = ['ACTIVO', 'INACTIVO', 'SUSPENDIDO', 'BAJA', 'INSCRITO'];
const GENEROS = ['Masculino', 'Femenino', 'Otro', 'No especificado'];

const nombreCompleto = (usuario) => {
  return [usuario.nombre, usuario.apellido1, usuario.apellido2]
    .filter((parte) => parte && String(parte).trim() !== '')
    .join(' ');
};

const textoONulo = (valor) => {
  if (valor === undefined || valor === null) {
    return null;
  }
  const texto = String(valor).trim();
  return texto === '' ? null : texto;
};

const buscarDuplicado = async (datos, codigoExcluir) => {
  const condiciones = [];

  if (datos.codigoUsuario) {
    condiciones.push({ codigoUsuario: datos.codigoUsuario });
  }
  if (datos.identificador) {
    condiciones.push({ identificador: datos.identificador });
  }
  if (datos.rfidTag) {
    condiciones.push({ rfidTag: datos.rfidTag });
  }

  if (condiciones.length === 0) {
    return null;
  }

  const duplicado = await prisma.usuario.findFirst({
    where: { OR: condiciones }
  });

  if (!duplicado || duplicado.codigoUsuario === codigoExcluir) {
    return null;
  }

  if (datos.codigoUsuario && duplicado.codigoUsuario === datos.codigoUsuario) {
    return `La matrícula "${datos.codigoUsuario}" ya está registrada. Pertenece a ${nombreCompleto(duplicado)}.`;
  }
  if (datos.identificador && duplicado.identificador === datos.identificador) {
    return `El identificador "${datos.identificador}" ya está registrado. Pertenece a ${nombreCompleto(duplicado)}.`;
  }
  return `El código RFID "${datos.rfidTag}" ya está asignado a ${nombreCompleto(duplicado)}.`;
};

const consultarUsuarios = async (req, res, next) => {
  try {
    const { codigoUsuario, tipoUsuario, estadoUsuario, carreraArea } = req.query;

    const where = {};

    if (codigoUsuario) {
      where.codigoUsuario = String(codigoUsuario).trim();
    }

    if (tipoUsuario) {
      where.tipoUsuario = String(tipoUsuario).trim();
    }

    if (estadoUsuario) {
      where.estadoUsuario = String(estadoUsuario).trim();
    }

    if (carreraArea) {
      where.carreraArea = String(carreraArea).trim();
    }

    const usuarios = await prisma.usuario.findMany({
      where,
      orderBy: { nombre: 'asc' }
    });

    return res.status(200).json({
      ok: true,
      total: usuarios.length,
      usuarios
    });
  } catch (error) {
    next(error);
  }
};

const consultarHistorialUsuarios = async (req, res, next) => {
  try {
    const historial = await prisma.historialUsuario.findMany({
      orderBy: { fecha: 'desc' }
    });

    return res.status(200).json({
      ok: true,
      total: historial.length,
      historial
    });
  } catch (error) {
    next(error);
  }
};

const crearUsuario = async (req, res, next) => {
  try {
    const {
      codigoUsuario,
      rfidTag,
      nombre,
      apellido1,
      apellido2,
      semestre,
      identificador,
      genero,
      tipoUsuario,
      carreraArea,
      estadoUsuario
    } = req.body;

    const obligatorios = { codigoUsuario, nombre, apellido1, apellido2, tipoUsuario, carreraArea, identificador, genero };

    for (const [campo, valor] of Object.entries(obligatorios)) {
      if (valor === undefined || String(valor).trim() === '') {
        return res.status(400).json({ ok: false, error: `El campo ${campo} es obligatorio` });
      }
    }

    if (!TIPOS_USUARIO.includes(String(tipoUsuario).trim())) {
      return res.status(400).json({ ok: false, error: 'El tipoUsuario no es valido' });
    }

    if (estadoUsuario !== undefined && !ESTADOS_USUARIO.includes(String(estadoUsuario).trim())) {
      return res.status(400).json({ ok: false, error: 'El estadoUsuario no es valido' });
    }

    if (!GENEROS.includes(String(genero).trim())) {
      return res.status(400).json({ ok: false, error: 'El genero no es valido' });
    }

    let semestreFinal = null;

    if (String(tipoUsuario).trim() === 'ALUMNO') {
      semestreFinal = Number(semestre);
      if (!Number.isInteger(semestreFinal) || semestreFinal < 1 || semestreFinal > 20) {
        return res.status(400).json({ ok: false, error: 'El semestre debe ser un numero entre 1 y 20' });
      }
    }

    const datos = {
      codigoUsuario: String(codigoUsuario).trim(),
      rfidTag: textoONulo(rfidTag),
      nombre: String(nombre).trim(),
      apellido1: String(apellido1).trim(),
      apellido2: String(apellido2).trim(),
      semestre: semestreFinal,
      identificador: String(identificador).trim(),
      genero: String(genero).trim(),
      tipoUsuario: String(tipoUsuario).trim(),
      carreraArea: normalizarCarrera(carreraArea),
      estadoUsuario: estadoUsuario === undefined ? 'ACTIVO' : String(estadoUsuario).trim()
    };

    const mensajeDuplicado = await buscarDuplicado(datos, null);

    if (mensajeDuplicado) {
      return res.status(409).json({ ok: false, error: mensajeDuplicado });
    }

    const creado = await prisma.usuario.create({ data: datos });

    await prisma.historialUsuario.create({
      data: {
        usuarioId: creado.id,
        nombreUsuario: nombreCompleto(creado),
        tipoMovimiento: 'REGISTRO',
        descripcion: 'Se registró un nuevo usuario en el sistema.'
      }
    });

    return res.status(201).json({
      ok: true,
      mensaje: 'Usuario registrado exitosamente',
      usuario: creado
    });
  } catch (error) {
    next(error);
  }
};

const actualizarUsuario = async (req, res, next) => {
  try {
    const codigo = String(req.params.codigoUsuario).trim();
    const {
      codigoUsuario,
      rfidTag,
      nombre,
      apellido1,
      apellido2,
      semestre,
      identificador,
      genero,
      tipoUsuario,
      carreraArea,
      estadoUsuario
    } = req.body;

    const existente = await prisma.usuario.findUnique({
      where: { codigoUsuario: codigo }
    });

    if (!existente) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado' });
    }

    if (nombre !== undefined && String(nombre).trim() === '') {
      return res.status(400).json({ ok: false, error: 'El nombre no puede estar vacio' });
    }

    if (tipoUsuario !== undefined && !TIPOS_USUARIO.includes(String(tipoUsuario).trim())) {
      return res.status(400).json({ ok: false, error: 'El tipoUsuario no es valido' });
    }

    if (estadoUsuario !== undefined && !ESTADOS_USUARIO.includes(String(estadoUsuario).trim())) {
      return res.status(400).json({ ok: false, error: 'El estadoUsuario no es valido' });
    }

    if (genero !== undefined && genero !== null && !GENEROS.includes(String(genero).trim())) {
      return res.status(400).json({ ok: false, error: 'El genero no es valido' });
    }

    const datos = {};

    if (codigoUsuario !== undefined) {
      datos.codigoUsuario = String(codigoUsuario).trim();
    }
    if (rfidTag !== undefined) {
      datos.rfidTag = textoONulo(rfidTag);
    }
    if (nombre !== undefined) {
      datos.nombre = String(nombre).trim();
    }
    if (apellido1 !== undefined) {
      datos.apellido1 = textoONulo(apellido1);
    }
    if (apellido2 !== undefined) {
      datos.apellido2 = textoONulo(apellido2);
    }
    if (identificador !== undefined) {
      datos.identificador = textoONulo(identificador);
    }
    if (genero !== undefined) {
      datos.genero = textoONulo(genero);
    }
    if (tipoUsuario !== undefined) {
      datos.tipoUsuario = String(tipoUsuario).trim();
    }
    if (carreraArea !== undefined) {
      datos.carreraArea = normalizarCarrera(carreraArea);
    }
    if (estadoUsuario !== undefined) {
      datos.estadoUsuario = String(estadoUsuario).trim();
    }

    const tipoFinal = datos.tipoUsuario || existente.tipoUsuario;

    if (tipoFinal === 'ALUMNO') {
      const semestreFinal = semestre === undefined ? existente.semestre : Number(semestre);
      if (!Number.isInteger(semestreFinal) || semestreFinal < 1 || semestreFinal > 20) {
        return res.status(400).json({ ok: false, error: 'El semestre debe ser un numero entre 1 y 20' });
      }
      datos.semestre = semestreFinal;
    } else {
      datos.semestre = null;
    }

    const mensajeDuplicado = await buscarDuplicado(datos, codigo);

    if (mensajeDuplicado) {
      return res.status(409).json({ ok: false, error: mensajeDuplicado });
    }

    const etiquetas = {
      nombre: 'nombre',
      apellido1: 'primer apellido',
      apellido2: 'segundo apellido',
      codigoUsuario: 'matrícula',
      semestre: 'semestre',
      tipoUsuario: 'tipo de usuario',
      carreraArea: 'carrera o área',
      identificador: 'identificador',
      genero: 'género',
      estadoUsuario: 'estado',
      rfidTag: 'código RFID'
    };

    const camposModificados = Object.keys(etiquetas).filter(
      (campo) => datos[campo] !== undefined && datos[campo] !== existente[campo]
    );

    const actualizado = await prisma.usuario.update({
      where: { codigoUsuario: codigo },
      data: datos
    });

    if (camposModificados.length > 0) {
      await prisma.historialUsuario.create({
        data: {
          usuarioId: actualizado.id,
          nombreUsuario: nombreCompleto(actualizado),
          tipoMovimiento: 'EDICION',
          descripcion: `Se modificaron los siguientes datos: ${camposModificados.map((campo) => etiquetas[campo]).join(', ')}.`
        }
      });
    }

    return res.status(200).json({
      ok: true,
      mensaje: 'Usuario actualizado exitosamente',
      usuario: actualizado
    });
  } catch (error) {
    next(error);
  }
};

const cambiarEstadoUsuario = async (req, res, next) => {
  try {
    const codigo = String(req.params.codigoUsuario).trim();
    const { estadoUsuario } = req.body;

    if (estadoUsuario === undefined || String(estadoUsuario).trim() === '') {
      return res.status(400).json({ ok: false, error: 'El campo estadoUsuario es obligatorio' });
    }

    if (!ESTADOS_USUARIO.includes(String(estadoUsuario).trim())) {
      return res.status(400).json({ ok: false, error: 'El estadoUsuario no es valido' });
    }

    const existente = await prisma.usuario.findUnique({
      where: { codigoUsuario: codigo }
    });

    if (!existente) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado' });
    }

    const actualizado = await prisma.usuario.update({
      where: { codigoUsuario: codigo },
      data: { estadoUsuario: String(estadoUsuario).trim() }
    });

    const etiqueta = (estado) => (estado === 'ACTIVO' ? 'Activo' : estado === 'INACTIVO' ? 'Inactivo' : estado);

    await prisma.historialUsuario.create({
      data: {
        usuarioId: actualizado.id,
        nombreUsuario: nombreCompleto(actualizado),
        tipoMovimiento: 'ESTADO',
        descripcion: `El usuario cambió de estado ${etiqueta(existente.estadoUsuario)} a ${etiqueta(actualizado.estadoUsuario)}.`
      }
    });

    return res.status(200).json({
      ok: true,
      mensaje: 'Estado del usuario actualizado exitosamente',
      usuario: actualizado
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  consultarUsuarios,
  consultarHistorialUsuarios,
  crearUsuario,
  actualizarUsuario,
  cambiarEstadoUsuario
};
function normalizarCarrera(valor) {
  const texto = String(valor || '').trim();
  const clave = texto.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (['ISIC', 'SISTEMAS', 'INGENIERIA EN SISTEMAS', 'INGENIERIA EN SISTEMAS COMPUTACIONALES'].includes(clave)) {
    return 'Ingeniería en Sistemas';
  }
  return texto;
}
