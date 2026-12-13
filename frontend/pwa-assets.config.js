import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Genera los íconos de la PWA a partir de public/logo.svg:
//   npm run iconos
// El ícono "maskable" (Android recorta en círculo/gota) lleva el fondo rojo
// de la marca para que nunca quede un borde blanco.
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: { background: '#dc2626' },
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: { background: '#dc2626' },
    },
  },
  images: ['public/logo.svg'],
});
