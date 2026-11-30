import { assert, layer } from '@effect/vitest';
import { Context, Duration, Effect, FileSystem, Function, Layer, Option, PlatformError } from 'effect';

import { adapterLayer } from '#src/features/config/lib/adapter-layers.ts';
import type { ConstructorServices } from '#src/features/config/model/policy-constructor.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { PolicyIdSchema, providePolicy } from '#src/features/hook/model/policy.ts';
import { projectResolverFor } from '#src/features/project/lib/configured-resolver.ts';
import { placePolicy } from '#src/features/project/lib/placed-policy.ts';
import { DEFAULT_PROJECT_SETTINGS } from '#src/features/project/model/project-settings.ts';
import { HOOK_BYPASS } from '#src/features/protection/lib/hook-bypass-policy.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A file system that cannot tell whether a file exists.
 */
const BLIND_FILE_SYSTEM = FileSystem.makeNoop({
  exists: (path) => {
    return Effect.fail(
      PlatformError.badArgument({
        description: `cannot look at ${path}`,
        method: 'exists',
        module: 'FileSystem',
      }),
    );
  },
});

// No adapters are configured: the rule reads neither the forge nor the tracker.
layer(adapterLayer([]).pipe(Layer.provideMerge(SESSION_STATE_LAYER)))('hook-bypass on a file system it cannot read', (it) => {
  it.effect('fails closed when it cannot tell whether a hook-disable marker exists, instead of dropping the rule', () => {
    return Effect.gen(function* () {
      const rule = yield* Effect.fromResult(HOOK_BYPASS.requireRule({}));

      const services = yield* Effect.context<ConstructorServices>();
      const resolver = yield* projectResolverFor(DEFAULT_PROJECT_SETTINGS);

      const placed = placePolicy(resolver)({
        ...rule,
        failMode: HOOK_BYPASS.failMode,
        id: PolicyIdSchema.make('hook-bypass'),
        scope: Option.none(),
        timeout: Duration.seconds(2),
      });

      const policy = providePolicy(placed, Context.add(services, FileSystem.FileSystem, BLIND_FILE_SYSTEM));

      const verdict = yield* dispatchHook([policy], bashIn('/work/repository', "git commit -m 'wip'"));

      assert.include(Option.getOrElse(verdict.denial, Function.constant('allowed')), 'Policy hook-bypass could not decide');
    });
  });
});
