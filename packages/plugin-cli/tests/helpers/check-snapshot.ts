import { Array, Effect, Option } from 'effect';

import type { Target } from '#src/features/plugin/model/check-options.ts';
import { checkPlugin } from '#src/features/plugin/model/plugin-check.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';

/**
 * Checks a snapshot that an effect builds, for a target and with no catalog.
 */
export const checkSnapshot = <Failure, Requirements>(snapshot: Effect.Effect<PluginSnapshot, Failure, Requirements>, target: Target = 'package') => {
  return Effect.map(snapshot, (built) => {
    return checkPlugin(built, {
      catalog: Option.none(),
      target,
    });
  });
};

/**
 * The codes of a list of diagnostics, in order.
 */
export const codesOf = (
  diagnostics: readonly {
    readonly code: string;
  }[],
) => {
  return Array.map(diagnostics, (diagnostic) => {
    return diagnostic.code;
  });
};

/**
 * The messages of a list of diagnostics, in order.
 */
export const messagesOf = (
  diagnostics: readonly {
    readonly message: string;
  }[],
) => {
  return Array.map(diagnostics, (diagnostic) => {
    return diagnostic.message;
  });
};
