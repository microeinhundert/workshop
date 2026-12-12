import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { SPACED_YIELDS_CONSTRUCTOR } from '#src/features/docs/lib/spaced-yields-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * An example whose top-level `yield*` the formatter spaced into a multiplication.
 */
const SPACED = unindent`
  # Polling

  ~~~ts
  const fiber = yield * Effect.forkChild(poll);
  ~~~
`;

/**
 * The same example inside a generator, which the formatter leaves as written.
 */
const WRAPPED = unindent`
  # Polling

  ~~~ts
  Effect.gen(function* () {
    const fiber = yield* Effect.forkChild(poll);
  });
  ~~~
`;

layer(NodeServices.layer)('Spaced yields', (it) => {
  it.effect('reports a spaced `yield*` in a Markdown or MDX document, and passes a wrapped one, a vendored skill and other files', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/skills/effect/SKILL.md': SPACED,
        '.agents/skills/vendored/SKILL.md': SPACED,
        'package.json': {
          name: 'root',
        },
        'packages/kit/notes.txt': SPACED,
        'packages/kit/README.md': WRAPPED,
        'projects/kit/apps/docs/content/docs/page.mdx': SPACED,
        'skills-lock.json': {
          skills: {
            vendored: {
              source: 'someone/skills',
            },
          },
          version: 2,
        },
      });

      const check = yield* builtCheck(SPACED_YIELDS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('spaced-yields'),
          fix: 'Wrap the example in `Effect.gen(function* () { … })`, so `vp fmt` reads its `yield*` inside a generator and leaves it as written.',
          message: 'Line 4 of .agents/skills/effect/SKILL.md holds `yield * `: `vp fmt` spaced a `yield*` written outside a generator into a multiplication.',
          subject: '.agents/skills/effect/SKILL.md:4',
        },
        {
          entry: CheckIdSchema.make('spaced-yields'),
          fix: 'Wrap the example in `Effect.gen(function* () { … })`, so `vp fmt` reads its `yield*` inside a generator and leaves it as written.',
          message: 'Line 4 of projects/kit/apps/docs/content/docs/page.mdx holds `yield * `: `vp fmt` spaced a `yield*` written outside a generator into a multiplication.',
          subject: 'projects/kit/apps/docs/content/docs/page.mdx:4',
        },
      ]);
    });
  });
});
