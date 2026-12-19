import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect, String } from 'effect';

import { LONG_LINES_CONSTRUCTOR } from '#src/features/docs/lib/long-lines-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * A paragraph line of exactly 1000 characters, the longest the Check allows.
 */
const LIMIT = String.repeat('a', 1000);

/**
 * A paragraph line one character over the limit.
 */
const OVER = String.repeat('a', 1001);

layer(NodeServices.layer)('Long lines', (it) => {
  it.effect('reports a line over 1000 characters of a Markdown or MDX document, and passes the limit, a changelog, a vendored skill and other files', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/skills/effect/SKILL.md': `# Effect\n\n${OVER}\n`,
        '.agents/skills/vendored/SKILL.md': `# Vendored\n\n${OVER}\n`,
        'package.json': {
          name: 'root',
        },
        'packages/kit/CHANGELOG.md': `# Changelog\n\n${OVER}\n`,
        'packages/kit/notes.txt': OVER,
        'packages/kit/README.md': `# Kit\n\n${LIMIT}\n`,
        'projects/kit/apps/docs/content/docs/page.mdx': `# Page\n\nShort.\n\n${OVER}\n`,
        'skills-lock.json': {
          skills: {
            vendored: {
              source: 'someone/skills',
            },
          },
          version: 2,
        },
      });

      const check = yield* builtCheck(LONG_LINES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('long-lines'),
          fix: 'Split the line into nested sub-items or shorter paragraphs of one idea each, keeping every rule as written.',
          message: 'Line 3 of .agents/skills/effect/SKILL.md is 1001 characters long, over the 1000 a document line may hold.',
          subject: '.agents/skills/effect/SKILL.md:3',
        },
        {
          entry: CheckIdSchema.make('long-lines'),
          fix: 'Split the line into nested sub-items or shorter paragraphs of one idea each, keeping every rule as written.',
          message: 'Line 5 of projects/kit/apps/docs/content/docs/page.mdx is 1001 characters long, over the 1000 a document line may hold.',
          subject: 'projects/kit/apps/docs/content/docs/page.mdx:5',
        },
      ]);
    });
  });
});
