import { Array, Schema } from 'effect';

import type { CompiledFrontend } from './compile-frontend.ts';

/**
 * Virtual module id through which the Worker imports its compiled browser assets.
 * Both the production build and the Vite test server resolve it to {@link renderStudioAssetsModule}.
 */
export const STUDIO_ASSETS_MODULE = 'studio:assets';

/**
 * Encodes one asset string as a JSON string literal, which is also valid JavaScript source.
 */
const encodeText = Schema.encodeSync(Schema.fromJsonString(Schema.String));

/**
 * Encodes a set of named assets as a JSON object literal, preserving their order.
 */
const encodeFiles = Schema.encodeSync(Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)));

/**
 * Renders the compiled frontend as the JavaScript source of the `studio:assets` module.
 * Every asset becomes a JSON-encoded string export, so no file system access is needed at runtime.
 */
export const renderStudioAssetsModule = (frontend: CompiledFrontend): string => {
  return Array.join(
    [
      `export const assetVersion = ${encodeText(frontend.version)};`,
      `export const browserBoot = ${encodeText(frontend.boot)};`,
      `export const browserChunks = ${encodeFiles(frontend.chunks)};`,
      `export const browserScript = ${encodeText(frontend.script)};`,
      `export const styles = ${encodeFiles(frontend.styles)};`,
    ],
    '\n',
  );
};
