import { Array, Effect, Option } from 'effect';

import { PLATFORMS } from '#src/app/platforms.ts';
import type { Target } from '#src/features/plugin/model/check-options.ts';
import type { ComponentGroup, ComponentKind } from '#src/features/plugin/model/platform.ts';
import { checkPlugin } from '#src/features/plugin/model/plugin-check.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';

/**
 * Checks a snapshot that an effect builds, for a target and with no catalog.
 */
export const checkSnapshot = <Failure, Requirements>(snapshot: Effect.Effect<PluginSnapshot, Failure, Requirements>, target: Target = 'package') => {
  return Effect.map(snapshot, (built) => {
    return checkPlugin(built, PLATFORMS, {
      catalog: Option.none(),
      platform: Option.none(),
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

/**
 * The names of one kind of component a report lists, none when the report lists no group of the kind.
 */
export const namesOf = (report: { readonly components: readonly ComponentGroup[] }, kind: ComponentKind) => {
  return Array.flatMap(report.components, (group) => {
    if (group.kind !== kind) {
      return [];
    }

    return group.names;
  });
};
