import { pipe, String } from 'effect';

/**
 * The prefix of a kit's re-export of Effect (`@microeinhundert/kit/effect`, `…/effect/cli`): a package of
 * the workspace's scope followed by an `effect` subpath, which a configuration or a Check imports so that it runs on
 * the copy of Effect the kit's bundle has already loaded.
 */
const KIT_EFFECT_PREFIX = /^@microeinhundert\/[^/]+\/(?=effect(?:\/|$))/u;

/**
 * The module a kit's subpath that re-exports Effect's own `@effect/platform-node` stands for, which no `effect/…` is.
 */
const KIT_PLATFORM_NODE = /^effect\/platform-node$/u;

/**
 * The module of Effect an import specifier stands for, so that the rules read a kit's re-export of Effect as Effect
 * itself: `@microeinhundert/<kit>/effect` is `effect`, `@microeinhundert/<kit>/effect/<sub>` is `effect/<sub>` (and
 * `…/effect/platform-node` is `@effect/platform-node`, which the kits re-export there). Any other specifier stays as it
 * is written.
 */
export const effectSpecifier = (source: string): string => {
  if (!KIT_EFFECT_PREFIX.test(source)) {
    return source;
  }

  return pipe(source, String.replace(KIT_EFFECT_PREFIX, ''), String.replace(KIT_PLATFORM_NODE, '@effect/platform-node'));
};
