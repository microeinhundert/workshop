import type { ResolveHookSync } from 'node:module';

/**
 * The ending of the bundle's chunks, which Node loads as ES modules.
 */
const CHUNK_ENDING = '.mjs';

/**
 * Node's own resolution, which the hook passes every specifier it does not resolve itself to.
 */
export type NodeResolution = Parameters<ResolveHookSync>[2];

/**
 * Whether the specifier is relative, as the bundle's chunks import one another (`./Latch-….mjs`, `../Schema-….mjs`).
 */
const isRelative = (specifier: string) => {
  return specifier.startsWith('./') || specifier.startsWith('../');
};

/**
 * Node's resolution hook (`module.registerHooks`) for the bundle in the given folder, the `file:` URL of its real path
 * ending in a slash: a chunk's relative import of another chunk resolves to that chunk's URL in the same folder, as an
 * ES module, without Node's own resolution, which looks up the real path and the module format of every one of the
 * hundred-odd imports the chunks of a hook call make, a large share of a warm hook's CPU time (docs/bin.md, "A warm
 * hook answers within 200 ms of CPU time"). Every other specifier goes to Node: a builtin, a package, a configuration's
 * own modules, and a chunk imported by a module that is not in the folder by its real path, whose chunks Node resolves
 * to their real path (a module loaded under two URLs would load twice, with a second copy of Effect).
 *
 * The bin registers it before it loads anything else, on whatever Node starts it, so this module imports nothing at run
 * time, as `supported-environment.ts`.
 */
export const bundleResolution = (bundle: string): ResolveHookSync => {
  return (specifier, context, nextResolve) => {
    const parent = context.parentURL;

    if (parent !== undefined && parent.startsWith(bundle) && isRelative(specifier)) {
      const url = new URL(specifier, parent).href;

      if (url.startsWith(bundle) && url.endsWith(CHUNK_ENDING)) {
        return {
          format: 'module',
          shortCircuit: true,
          url,
        };
      }
    }

    return nextResolve(specifier, context);
  };
};
