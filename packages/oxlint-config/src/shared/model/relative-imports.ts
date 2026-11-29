/**
 * The `no-restricted-imports` globs that match every relative specifier, at any depth: a lone `*` stops at a slash, so
 * `./*` and `../*` would let `./folder/module.ts` and `../../folder/module.ts` through.
 */
export const RELATIVE_IMPORT_GLOBS: readonly string[] = ['./**', '../**'];
