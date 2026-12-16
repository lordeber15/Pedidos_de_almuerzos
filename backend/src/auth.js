import jwt from 'jsonwebtoken';

const SECRET = () => process.env.JWT_SECRET || 'dev-secret';

export function firmarToken(payload) {
  return jwt.sign(payload, SECRET(), { expiresIn: '12h' });
}

// Token del comensal, emitido al verificar su PIN: mantiene su sesion en la
// app por 8 h y liga su dispositivo a los avisos personales. Nunca da acceso
// de administrador.
export function firmarTokenComensal(comensalId) {
  return jwt.sign({ rol: 'comensal', id: Number(comensalId) }, SECRET(), { expiresIn: '8h' });
}

// Id del comensal del token, o null si no es valido.
export function comensalDelToken(token) {
  try {
    const datos = jwt.verify(String(token || ''), SECRET());
    return datos.rol === 'comensal' && Number.isInteger(datos.id) ? datos.id : null;
  } catch {
    return null;
  }
}

// Protege las rutas de administracion: exige un JWT valido.
export function requiereAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Se requiere autenticacion de administrador.' });
  }
  try {
    const datos = jwt.verify(token, SECRET());
    // Cualquier otro token firmado (p. ej. el de un comensal) no es admin.
    if (datos.rol !== 'admin') {
      return res.status(401).json({ error: 'Se requiere autenticacion de administrador.' });
    }
    req.admin = datos;
    return next();
  } catch {
    return res.status(401).json({ error: 'Sesion invalida o expirada.' });
  }
}
