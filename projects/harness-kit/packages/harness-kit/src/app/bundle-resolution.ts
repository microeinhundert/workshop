import type { LoadHookSync, ResolveHookSync } from 'node:module';

/**
 * The ending of the bundle's chunks, which Node loads as ES modules.
 */
const CHUNK_ENDING = '.mjs';

/**
 * The suffix of the folder beside the bundle (`dist.retired/`) that holds the chunks of the builds it replaced, for a
 * while after each replaced them (`tooling/pack/staged-build.ts`), so that a bin still running on one of those builds
 * finds the chunks it has yet to load
 * (projects/harness-kit/packages/harness-kit/docs/bin.md#a-rebuild-leaves-a-running-hook-its-chunks).
 */
export const RETIRED_CHUNKS_SUFFIX = '.retired';

/**
 * Node's own resolution, which the hook passes every specifier it does not resolve itself to.
 */
export type NodeResolution = Parameters<ResolveHookSync>[2];

/**
 * Node's own loading, which the load hook passes every module to.
 */
export type NodeLoading = Parameters<LoadHookSync>[2];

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
 * hundred-odd imports the chunks of a hook call make, a large share of a warm hook's CPU time
 * (projects/harness-kit/packages/harness-kit/docs/bin.md#a-warm-hook-answers-within-200-ms-of-cpu-time). Every other
 * specifier goes to Node: a builtin, a package, a configuration's own modules, and a chunk imported by a module that is
 * not in the folder by its real path, whose chunks Node resolves to their real path (a module loaded under two URLs
 * would load twice, with a second copy of Effect).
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

/**
 * Node's load hook (`module.registerHooks`) for the bundle in the given folder, the `file:` URL of its real path ending
 * in a slash: every module loads as Node loads it, and a chunk of the bundle that Node cannot load loads from the
 * folder of retired chunks beside it ({@link RETIRED_CHUNKS_SUFFIX}), still under its own URL, so that its imports
 * resolve as before and a chunk the bin has loaded already is not loaded a second time.
 *
 * A chunk is missing where a rebuild replaced the bundle while the bin ran on it (#1357): the bin loads most of its
 * chunks on demand
 * (projects/harness-kit/packages/harness-kit/docs/bin.md#a-hook-call-loads-only-what-answering-it-needs), and the new
 * build names each chunk whose code changed by another hash. Loading only reads the file, so its only failures are the
 * file's; a retired chunk of the same name holds the same code, so trying it whatever the failure changes nothing. A
 * chunk neither folder can give fails with Node's error for the bundle's file, as without the hook. The hook costs
 * nothing measurable on a call that finds its chunks: it only wraps Node's loading.
 */
export const retiredChunkLoading = (bundle: string): LoadHookSync => {
  const retired = `${bundle.slice(0, -1)}${RETIRED_CHUNKS_SUFFIX}/`;

  return (url, context, nextLoad) => {
    try {
      return nextLoad(url, context);
    } catch (error) {
      if (!url.startsWith(bundle) || !url.endsWith(CHUNK_ENDING)) {
        throw error;
      }

      try {
        return nextLoad(`${retired}${url.slice(bundle.length)}`, context);
      } catch {
        throw error;
      }
    }
  };
};
