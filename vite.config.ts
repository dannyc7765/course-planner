import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Relative base: the same build works at a domain root and under /repo-name/ on GitHub Pages.
export default defineConfig({ base: './', plugins: [react()], build: { target: 'es2022' } });
