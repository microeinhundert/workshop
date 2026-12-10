/**
 * The modules `vp pack` puts into the `shell-syntax` chunk (`vite.config.ts`): the shell parser and the kit's modules
 * that only read a command with it, matched by their paths. The chunk and the chunk of the kit's modules that use it
 * import each other, so a module on either side must not use what it imports from the other while it loads
 * (`chunk-boundary.ts`). The parser's option grammar (`argument-reading.ts`) is the exception: it imports nothing of
 * the parser, and the kit's modules on the hook path read their programs' options with it, so it stays out of the
 * chunk, which a hook call that reads no command must not load, in a chunk of its own ({@link OPTION_GRAMMAR_CHUNK}).
 */
export const SHELL_SYNTAX_CHUNK =
  /packages[\\/]shell-syntax[\\/](?!src[\\/]features[\\/]invocation[\\/]model[\\/]argument-reading\.ts)|[\\/]src[\\/]shared[\\/]model[\\/](?:command-words|git-invocation|package-launchers|redirection-writes)\.ts$|[\\/](?:argv-writes|copy-targets|evaluated-text|expanded-text|hidden-code|input-files|line-variables|operand-words|piped-input|shell-writes)\.ts$/u;

/**
 * The module `vp pack` puts into the `option-grammar` chunk: the parser's option grammar, which the chunk of the parser
 * and the kit's other chunks import and which imports neither.
 */
export const OPTION_GRAMMAR_CHUNK = /packages[\\/]shell-syntax[\\/]src[\\/]features[\\/]invocation[\\/]model[\\/]argument-reading\.ts$/u;

/**
 * The exports of the parser's entry whose module lies outside the chunk (the option grammar): importing them crosses no
 * chunk boundary, so a module may call them while it loads.
 */
export const OFF_CHUNK_EXPORTS: readonly string[] = ['argumentGrammar', 'optionsNamed', 'readArguments'];

/**
 * What to do about a use across the chunk boundary, for the messages of the checks that find one (`chunk-boundary.ts`,
 * the import-graph test): a module the hook path imports from the shell parser must not pull the parser's chunk onto
 * it, so a leaf it needs while it loads goes into a chunk of its own, as the option grammar does.
 */
export const BOUNDARY_ADVICE =
  "move the use inside a function that runs later, or, where it must run while the module loads, put what it comes from in a chunk of its own (a regex like `OPTION_GRAMMAR_CHUNK` in tooling/pack/shell-syntax-chunk.ts and a group for it in vite.config.ts, with its path left out of `SHELL_SYNTAX_CHUNK`), list its exports in `OFF_CHUNK_EXPORTS` there, and keep `sideEffects: false` in the shell parser package's manifest so that the bundler may place the module apart.";
