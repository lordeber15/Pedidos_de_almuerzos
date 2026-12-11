// Validacion de la imagen del QR de pago que sube el administrador.
// Llega como data URL ("data:image/png;base64,...") dentro del JSON.

export const TIPOS_IMAGEN = ['image/png', 'image/jpeg', 'image/webp'];
export const MAX_BYTES_IMAGEN = 600 * 1024;

// Firmas (magic bytes) para no confiar solo en el tipo declarado.
const FIRMAS = {
  'image/png': (b) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47,
  'image/jpeg': (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) =>
    b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
};

// Nucleo puro: { tipo, datos: Buffer } o lanza con un mensaje para el admin.
export function decodificarImagen(dataUrl) {
  const coincide = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!coincide || !TIPOS_IMAGEN.includes(coincide[1])) {
    throw new Error('La imagen debe ser PNG, JPG o WEBP.');
  }
  const tipo = coincide[1];
  const datos = Buffer.from(coincide[2], 'base64');
  if (datos.length === 0 || !FIRMAS[tipo](datos)) {
    throw new Error('El archivo no es una imagen válida.');
  }
  if (datos.length > MAX_BYTES_IMAGEN) {
    throw new Error('La imagen es muy pesada (máximo 600 KB).');
  }
  return { tipo, datos };
}
