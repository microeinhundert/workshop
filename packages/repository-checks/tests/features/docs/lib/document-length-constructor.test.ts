import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect, String } from 'effect';

import { DOCUMENT_LENGTH_CONSTRUCTOR } from '#src/features/docs/lib/document-length-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * A text of exactly 2500 words, the longest the Check allows.
 */
const LIMIT = String.repeat('word\n', 2500);

/**
 * A text one word over the limit.
 */
const OVER = String.repeat('word\n', 2501);

layer(NodeServices.layer)('Document length', (it) => {
  it.effect('reports a document over 2500 words by its path, and passes one at the limit', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/long.md': OVER,
        'docs/short.md': LIMIT,
        'package.json': {
          name: 'root',
        },
      });

      const check = yield* builtCheck(DOCUMENT_LENGTH_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('document-length'),
          fix: 'Delete what the code or another document already says, and move a reason to a comment at the code it explains (docs/conventions/documentation.md#keeping-it-small); split the document only where its parts serve different tasks.',
          message: 'docs/long.md holds 2501 words, over the 2500 a document may hold.',
          subject: 'docs/long.md',
        },
      ]);
    });
  });

  it.effect('counts no Markdown sign as a word', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/table.md': `${LIMIT}\n| --- | --- |\n- * > ##\n`,
        'package.json': {
          name: 'root',
        },
      });

      const check = yield* builtCheck(DOCUMENT_LENGTH_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, []);
    });
  });

  it.effect('passes a changelog, a glossary, a page of a docs site and a vendored skill of any length', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/skills/vendored/SKILL.md': OVER,
        'package.json': {
          name: 'root',
        },
        'packages/kit/CHANGELOG.md': OVER,
        'projects/kit/apps/docs/content/docs/page.mdx': OVER,
        'projects/kit/GLOSSARY.md': OVER,
        'skills-lock.json': {
          skills: {
            vendored: {
              source: 'someone/skills',
            },
          },
          version: 2,
        },
      });

      const check = yield* builtCheck(DOCUMENT_LENGTH_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, []);
    });
  });
});
