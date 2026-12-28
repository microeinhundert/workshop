import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { SECTION_CITATIONS_CONSTRUCTOR } from '#src/features/docs/lib/section-citations-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * How to repair a citation whose section is gone.
 */
const FIX = 'Cite a section by its anchor, the GitHub slug of its heading (lower case, punctuation removed, spaces as hyphens): `<path from the repository root>#<anchor>` in code, a Markdown link in a document. After renaming a heading, update what cites it.';

layer(NodeServices.layer)('Section citations', (it) => {
  it.effect('reports a citation or a link naming no section of its document, and passes the ones that resolve', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/skills/vendored/SKILL.md': '[Gone](#gone)\n',
        'handbook/conventions.md': unindent`
          # Conventions

          ## Tests

          See [the start](#conventions), [the kit](../kit/README.md#usage) and [the gone part](#gone).
        `,
        'kit/README.md': unindent`
          # Kit

          ## Use

          Follow [the tests](../handbook/conventions.md#tests) and [a missing file](../handbook/missing.md#x).
        `,
        'kit/src/kit.ts': unindent`
          // As handbook/conventions.md#tests asks, and handbook/conventions.md#writing.
          // A folder the root lacks: references/work.md#saved-work. A document it lacks: handbook/missing.md#x.
        `,
        'package.json': {
          name: 'root',
        },
        'skills-lock.json': {
          skills: {
            vendored: {
              source: 'someone/skills',
            },
          },
          version: 2,
        },
      });

      const check = yield* builtCheck(SECTION_CITATIONS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('section-citations'),
          fix: FIX,
          message: 'Line 5 of handbook/conventions.md links to `kit/README.md#usage`, a section that document does not have.',
          subject: 'handbook/conventions.md:5',
        },
        {
          entry: CheckIdSchema.make('section-citations'),
          fix: FIX,
          message: 'Line 5 of handbook/conventions.md links to `handbook/conventions.md#gone`, a section that document does not have.',
          subject: 'handbook/conventions.md:5',
        },
        {
          entry: CheckIdSchema.make('section-citations'),
          fix: FIX,
          message: 'Line 1 of kit/src/kit.ts cites `handbook/conventions.md#writing`, a section that document does not have.',
          subject: 'kit/src/kit.ts:1',
        },
        {
          entry: CheckIdSchema.make('section-citations'),
          fix: FIX,
          message: 'Line 2 of kit/src/kit.ts cites `handbook/missing.md#x`, which is no document of the repository.',
          subject: 'kit/src/kit.ts:2',
        },
      ]);
    });
  });

  it.effect("reports a section cited by its heading's text in quotes, and passes a quotation that is no heading and a document of another repository", () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'handbook/conventions.md': unindent`
          # Conventions

          ## Writing tests

          Follow [the kit](../kit/README.md), "Use it", as above ("Writing tests").

          Not [the kit](../kit/README.md), "use it well", \`other/README.md\`, "Use it", ("writing tests") or \`("Writing tests")\`.
        `,
        'kit/docs/start.md': 'Read `handbook/conventions.md` ("Writing tests") and (README.md, "Use it").\n',
        'kit/README.md': '# Kit\n\n## Use it\n',
        'package.json': {
          name: 'root',
        },
      });

      const check = yield* builtCheck(SECTION_CITATIONS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('section-citations'),
          fix: FIX,
          message: 'Line 5 of handbook/conventions.md cites the section "Use it" of `kit/README.md` by its heading\'s text.',
          subject: 'handbook/conventions.md:5',
        },
        {
          entry: CheckIdSchema.make('section-citations'),
          fix: FIX,
          message: 'Line 5 of handbook/conventions.md cites the section "Writing tests" of `handbook/conventions.md` by its heading\'s text.',
          subject: 'handbook/conventions.md:5',
        },
        {
          entry: CheckIdSchema.make('section-citations'),
          fix: FIX,
          message: 'Line 1 of kit/docs/start.md cites the section "Writing tests" of `handbook/conventions.md` by its heading\'s text.',
          subject: 'kit/docs/start.md:1',
        },
        {
          entry: CheckIdSchema.make('section-citations'),
          fix: FIX,
          message: 'Line 1 of kit/docs/start.md cites the section "Use it" of `kit/README.md` by its heading\'s text.',
          subject: 'kit/docs/start.md:1',
        },
      ]);
    });
  });
});
