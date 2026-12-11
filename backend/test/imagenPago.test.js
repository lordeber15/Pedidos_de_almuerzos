import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodificarImagen, MAX_BYTES_IMAGEN } from '../src/logic/imagenPago.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const dataUrl = (tipo, buf) => `data:${tipo};base64,${buf.toString('base64')}`;

test('acepta un PNG valido', () => {
  const r = decodificarImagen(dataUrl('image/png', PNG));
  assert.equal(r.tipo, 'image/png');
  assert.equal(r.datos.length, PNG.length);
});

test('rechaza tipos no permitidos (SVG puede llevar scripts)', () => {
  assert.throws(() => decodificarImagen(dataUrl('image/svg+xml', PNG)), /PNG, JPG o WEBP/);
  assert.throws(() => decodificarImagen('hola'), /PNG, JPG o WEBP/);
});

test('rechaza contenido que no coincide con el tipo declarado', () => {
  assert.throws(
    () => decodificarImagen(dataUrl('image/jpeg', PNG)),
    /no es una imagen válida/
  );
});

test('rechaza imagenes muy pesadas', () => {
  const grande = Buffer.concat([PNG, Buffer.alloc(MAX_BYTES_IMAGEN)]);
  assert.throws(() => decodificarImagen(dataUrl('image/png', grande)), /muy pesada/);
});
