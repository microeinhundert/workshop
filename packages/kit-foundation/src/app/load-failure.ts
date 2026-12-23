/**
 * What the import of a tool's program rejected with, as its bin reports it: an error's name and message, a text as it
 * is, and any other value as Node shows it, on one line. A module may throw anything while it loads, a value without a
 * prototype too, for which the global `String` throws in its turn: the bin would then end with Node's 1 and a stack
 * trace in place of its own code and report, and a hook that blocks with 2 would let the call through. So a value that
 * throws for whoever looks at it, a revoked proxy for one, gives a fixed text.
 *
 * The bin's rejection handler calls this where Effect may be the very module that did not load, so, like the
 * supported-environment check, this module imports nothing and reaches `node:util` through `process.getBuiltinModule`.
 * The kit launcher tells its own failed loads by the same rule (`loadFailureText` in `src/app/kit-launcher.mjs`), since
 * a published kit holds no kit-foundation to import this from.
 */
export const loadFailureText = (cause: unknown): string => {
  try {
    if (typeof cause === 'string' || cause instanceof Error) {
      return String(cause);
    }

    return globalThis.process.getBuiltinModule('node:util').inspect(cause, {
      breakLength: Infinity,
      compact: true,
      customInspect: false,
    });
  } catch {
    return 'a value that cannot be shown';
  }
};
