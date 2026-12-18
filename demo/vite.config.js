import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Classic scripts let the committed preview work from file:// without a server.
export default defineConfig({
  plugins: [vue()],
  base: './',
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'preview',
    lib: {
      entry: 'src/main.js',
      name: 'Group12',
      formats: ['iife'],
      fileName: () => 'lab.js',
      cssFileName: 'lab',
    },
    cssCodeSplit: false,
  },
});
