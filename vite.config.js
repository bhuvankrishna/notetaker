import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import wasm from 'vite-plugin-wasm';
import { wasmContentTypePlugin } from './vite-wasm-plugin.js';

export default defineConfig({
  plugins: [
    react(),
    wasm(),
    wasmContentTypePlugin(),
    viteStaticCopy({
      targets: [
        {
          src: 'public/models/*',
          dest: 'models'
        },
        {
          src: 'public/wasm/*',
          dest: '.'
        },
        {
          src: 'public/wasm/*',
          dest: 'wasm'
        }
      ]
    })
  ],
  
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  
  // WASM and SharedArrayBuffer configuration
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    },
    fs: {
      allow: ['..']
    }
  },
  
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    }
  },
  
  optimizeDeps: {
    exclude: ['@tensorflow/tfjs', '@tensorflow/tfjs-backend-webgl']
  },
  
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'audio-processing': ['@tensorflow/tfjs', '@tensorflow/tfjs-backend-webgl', 'onnxruntime-web'],
          'state-management': ['zustand', '@tanstack/react-query', 'idb']
        }
      }
    },
    // Ensure WASM files are properly handled
    assetsInclude: ['**/*.wasm']
  },
  
  worker: {
    format: 'es'
  }
});