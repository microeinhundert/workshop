import { builtinModules } from 'node:module';

import { Array, Option, pipe, String } from 'effect';

/**
 * The package a module specifier starts with: a scoped name
 * (`@microeinhundert/atlas-ui`) or the first segment (`effect`).
 */
const PACKAGE_NAME = /^(?:@[^/]+\/[^/]+|[^./#@][^/]*)/u;

/**
 * The package a module specifier names: `effect` for `effect/Effect`, `@microeinhundert/atlas-ui` for
 * `@microeinhundert/atlas-ui/shared/ui/modal.ts`. None for what is no package: a relative path, a `#` subpath
 * import of the package itself, a Node.js builtin and a virtual module with a scheme (`node:fs`, `virtual:assets`).
 */
export const packageOf = (specifier: string): Option.Option<string> => {
  return pipe(
    specifier,
    String.match(PACKAGE_NAME),
    Option.flatMap(Array.head),
    Option.filter((name) => {
      return !pipe(name, String.includes(':')) && !Array.contains(builtinModules, name);
    }),
  );
};
