import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { speechAssetsPlugin } from 'speech-to-speech/vite';

export default defineConfig({
  plugins: [react(), speechAssetsPlugin({ copyForProduction: true })],
  server: {
    port: 5173,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
    },
    fs: {
      allow: ['..'],
    },
  },
  optimizeDeps: {
    include: ['onnxruntime-web', '@realtimex/piper-tts-web'],
    esbuildOptions: {
      target: 'esnext',
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'esnext',
  },
  assetsInclude: ['**/*.wasm', '**/*.onnx'],
});
