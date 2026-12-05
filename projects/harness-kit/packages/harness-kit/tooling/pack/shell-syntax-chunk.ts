/**
 * The modules `vp pack` puts into the `shell-syntax` chunk (`vite.config.ts`): the shell parser and the kit's modules
 * that only read a command with it, matched by their paths. The chunk and the chunk of the kit's modules that use it
 * import each other, so a module on either side must not use what it imports from the other while it loads
 * (`chunk-boundary.ts`).
 */
export const SHELL_SYNTAX_CHUNK =
  /packages[\\/]shell-syntax[\\/]|[\\/]src[\\/]shared[\\/]model[\\/](?:command-words|git-invocation|package-launchers|redirection-writes)\.ts$|[\\/](?:argv-writes|copy-targets|evaluated-text|expanded-text|hidden-code|input-files|line-variables|operand-words|piped-input|shell-writes)\.ts$/u;
