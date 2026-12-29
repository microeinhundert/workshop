import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect, String } from 'effect';

import { LONG_LINES_CONSTRUCTOR } from '#src/features/docs/lib/long-lines-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * A paragraph line of exactly 700 characters, the longest the Check allows.
 */
const LIMIT = String.repeat('a', 700);

/**
 * A line one character over what a table row or a line of a code block may hold.
 */
const OVER = String.repeat('a', 1001);

/**
 * A paragraph line one character over what prose may hold, which a line of a code block may hold.
 */
const OVER_PROSE = String.repeat('a', 701);

/**
 * A short cell padded as the formatter pads it to the width of a column whose widest cell is `OVER`, which puts its
 * row over the limit.
 */
const PADDED_SHORT = String.padEnd('short', 1001, ' ');

/**
 * A header cell padded to the same column width.
 */
const PADDED_NAME = String.padEnd('Name', 1001, ' ');

/**
 * The separator cell of that column, as many dashes as the column is wide.
 */
const SEPARATOR = String.repeat('-', 1001);

layer(NodeServices.layer)('Long lines', (it) => {
  it.effect('reports a line of prose over 700 characters and one of a code block over 1000, and passes the limits, a changelog, a vendored skill and other files', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/skills/effect/SKILL.md': `# Effect\n\n${OVER_PROSE}\n`,
        '.agents/skills/vendored/SKILL.md': `# Vendored\n\n${OVER}\n`,
        'package.json': {
          name: 'root',
        },
        'packages/kit/CHANGELOG.md': `# Changelog\n\n${OVER}\n`,
        'packages/kit/notes.txt': OVER,
        'packages/kit/README.md': `# Kit\n\n${LIMIT}\n`,
        'projects/kit/apps/docs/content/docs/page.mdx': `# Page\n\n\`\`\`text\n${OVER_PROSE}\n${OVER}\n\`\`\`\n`,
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
          message: 'Line 3 of .agents/skills/effect/SKILL.md is 701 characters long, over the 700 it may hold.',
          subject: '.agents/skills/effect/SKILL.md:3',
        },
        {
          entry: CheckIdSchema.make('long-lines'),
          fix: 'Split the line into nested sub-items or shorter paragraphs of one idea each, keeping every rule as written.',
          message: 'Line 5 of projects/kit/apps/docs/content/docs/page.mdx is 1001 characters long, over the 1000 it may hold.',
          subject: 'projects/kit/apps/docs/content/docs/page.mdx:5',
        },
      ]);
    });
  });

  it.effect('measures a table row by its cells without the padding the formatter adds, and says to move a long cell below the table', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
        },
        'packages/kit/README.md': `# Kit\n\n| ${PADDED_NAME} |\n| ${SEPARATOR} |\n| ${PADDED_SHORT} |\n  | ${OVER} |\n`,
      });

      const check = yield* builtCheck(LONG_LINES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('long-lines'),
          fix: 'Keep the cell to a short summary and move its detail below the table, in a paragraph or list after it: the formatter pads every row of a table to its widest cell, so one long cell makes every row long.',
          message: 'Line 6 of packages/kit/README.md is a table row whose cells hold 1005 characters, over the 1000 it may hold.',
          subject: 'packages/kit/README.md:6',
        },
      ]);
    });
  });
});
