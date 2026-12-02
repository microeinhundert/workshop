/**
 * Ends the process with the given code once standard output has flushed, so a hook's answer is never cut off by the
 * exit, even where writes to a pipe are asynchronous (macOS). It reads Node's `process` global rather than importing
 * `node:process`, whose module facade reads every property of `process`, standard input included, when it loads.
 */
export const exitProcess = (code: number) => {
  globalThis.process.stdout.write('', () => {
    globalThis.process.exit(code);
  });
};
