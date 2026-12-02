import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, pipe, type Schema, String } from 'effect';

import { decisionText, kubectlInContext, screen, type ScreeningSetup, screenTags } from '#tests/helpers/command-screening.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The kubectl preset as an entry writes it.
 */
const KUBECTL: Schema.JsonObject = {
  preset: 'kubectl',
};

/**
 * The context of a stand-in development cluster.
 */
const DEV = 'dev-cluster';

/**
 * The tags of the Decisions for each line, screened in the given setup.
 */
const tagsOf = (lines: readonly string[], setup: ScreeningSetup) => {
  return screenTags(KUBECTL, lines, setup);
};

layer(SESSION_STATE_LAYER)('The kubectl preset under a user override file', (it) => {
  /**
   * A home folder whose allow file lists the given lines, and a project apart from it.
   */
  const overrideSetup = Effect.fnUntraced(function* (lines: string, context: string) {
    const folder = yield* temporaryDirectory({
      'home/.config/harness/allow.txt': lines,
      'project/README.md': '# project\n',
    });

    const setup: ScreeningSetup = {
      cwd: `${folder}/project`,
      environment: {
        HOME: `${folder}/home`,
      },
      machine: kubectlInContext(context).spawner,
      override: {
        allowFile: '~/.config/harness/allow.txt',
      },
    };

    return setup;
  });

  it.effect('allows kubectl frobnicate through the override', () => {
    return Effect.gen(function* () {
      const setup = yield* overrideSetup('kubectl frobnicate\n', DEV);

      const tags = yield* tagsOf(['kubectl frobnicate web', 'kubectl defrobnicate web'], setup);

      assert.deepStrictEqual(tags, ['Allow', 'Deny']);
    });
  });

  it.effect('keeps a production context blocked for an override verb', () => {
    return Effect.gen(function* () {
      const setup = yield* overrideSetup('kubectl frobnicate\n', 'shop-prod');

      const tags = yield* tagsOf(['kubectl frobnicate web'], setup);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('keeps a deny verb denied, saying an override only adds allow entries', () => {
    return Effect.gen(function* () {
      const setup = yield* overrideSetup('kubectl delete\nopsctl restart\n', DEV);
      const kubectl = yield* screen(KUBECTL, 'kubectl delete pod web-1', setup);

      const secondCli = yield* screen(
        {
          default: 'deny',
          deny: ['restart'],
          tool: 'opsctl',
        },
        'opsctl restart web',
        setup,
      );

      assert.deepStrictEqual(
        Array.map([kubectl, secondCli], (decision) => {
          return pipe(decisionText(decision), String.includes('an override only adds allow entries'));
        }),
        [true, true],
      );
    });
  });

  it.effect('ignores an allow file inside the project, which the agent could write', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'project/allow.txt': 'kubectl frobnicate\n',
      });

      const tags = yield* tagsOf(['kubectl frobnicate web'], {
        cwd: `${folder}/project`,
        environment: {
          HOME: folder,
        },
        machine: kubectlInContext(DEV).spawner,
        override: {
          allowFile: `${folder}/project/allow.txt`,
        },
      });

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });
});
