import { packageConfig, HOUSE_COVERAGE } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';
export default defineConfig(packageConfig({ test: { include: ['tests/**/*.test.mjs'], coverage: { ...HOUSE_COVERAGE, include: ['src/**/*.{ts,mjs}'] } } }));
