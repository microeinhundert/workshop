import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect } from 'effect';

import { ADR_CITATIONS_CONSTRUCTOR } from '#src/features/docs/lib/adr-citations-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('ADR citations', (it) => {
  it.effect('reports a record cited by its number or its path that no folder holds, in a document, a comment or a configuration', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.changeset/gone.md': 'As ADR 0009 says.\n',
        '.github/workflows/ci.yml': '# Runs as ADR-0009 says.\n',
        'docs/notes.md': '# Notes\n\nSee ADR 0001, ADRs 0001 and 0002, and ADR 0001 or ADR 0007. Port 0008 is no record.\n',
        'package.json': {
          name: 'root',
        },
        'packages/kit/CHANGELOG.md': '# Changelog\n\nAs ADR 0009 says.\n',
        'packages/kit/src/kit.ts': '// projects/kit/docs/adr/0002-the-kit.md and projects/kit/docs/adr/0002-an-old-title.md\n',
        'packages/kit/tests/kit.test.ts': '// ADR 0009\n',
        'projects/kit/docs/adr/0001-one-kit.md': '# One kit\n',
        'projects/kit/docs/adr/0002-the-kit.md': '# The kit\n',
      });

      const check = yield* builtCheck(ADR_CITATIONS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(
        Array.map(run.newViolations, ({ message }) => {
          return message;
        }),
        [
          'Line 1 of .github/workflows/ci.yml cites ADR 0009, which no docs/adr/ folder holds.',
          'Line 3 of docs/notes.md cites ADR 0007, which no docs/adr/ folder holds.',
          'Line 1 of packages/kit/src/kit.ts cites ADR 0002-an-old-title.md, which no docs/adr/ folder holds.',
        ],
      );
    });
  });

  it.effect('reports any record a page of a docs site names, one that exists included', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
        },
        'projects/kit/apps/docs/content/docs/index.mdx': '# Kit\n\nIt holds (ADR 0001).\nThe ADRs say why.\nA quadrant is none.\n',
        'projects/kit/docs/adr/0001-one-kit.md': '# One kit\n',
      });

      const check = yield* builtCheck(ADR_CITATIONS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(
        Array.map(run.newViolations, ({ message }) => {
          return message;
        }),
        ['Line 3 of projects/kit/apps/docs/content/docs/index.mdx names an ADR on a page that users read.', 'Line 4 of projects/kit/apps/docs/content/docs/index.mdx names an ADR on a page that users read.'],
      );
    });
  });
});
