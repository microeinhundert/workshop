import { cp, mkdir } from 'node:fs/promises';

import { build } from 'vite';
await build({ configFile: false, build: { target: 'es2022', outDir: 'dist/server', lib: { entry: 'src/site.mjs', formats: ['es'], fileName: () => 'index.js' } } });
await mkdir('dist/.openai', { recursive: true });
await cp('.openai/hosting.json', 'dist/.openai/hosting.json');
await cp('drizzle', 'dist/drizzle', { recursive: true });
