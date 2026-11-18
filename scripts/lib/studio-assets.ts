import type { CompiledFrontend } from './compile-frontend.ts';

/**
 * Virtual module id through which the Worker imports its compiled browser assets.
 * Both the production build and the Vite test server resolve it to {@link renderStudioAssetsModule}.
 */
export const STUDIO_ASSETS_MODULE = 'studio:assets';

/**
 * Renders the compiled frontend as the JavaScript source of the `studio:assets` module.
 * Every asset becomes a JSON-encoded string export, so no file system access is needed at runtime.
 */
export const renderStudioAssetsModule = (frontend: CompiledFrontend): string => {
  return [
    `export const assetVersion = ${JSON.stringify(frontend.version)};`,
    `export const browserBoot = ${JSON.stringify(frontend.boot)};`,
    `export const browserChunks = ${JSON.stringify(frontend.chunks)};`,
    `export const browserScript = ${JSON.stringify(frontend.script)};`,
    `export const styles = ${JSON.stringify(frontend.styles)};`,
  ].join('\n');
};
