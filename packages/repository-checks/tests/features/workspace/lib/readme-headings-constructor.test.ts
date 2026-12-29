import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { README_HEADINGS_CONSTRUCTOR } from '#src/features/workspace/lib/readme-headings-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * The fix every finding of the Check gives.
 */
const FIX = 'Give the README only the second-level headings docs/conventions/documentation.md#the-parts-of-a-readme lists for it, in that order; put anything else under one of them as a subsection.';

layer(NodeServices.layer)('README headings', (it) => {
  it.effect('reports a README with a heading the convention does not list, or one out of its order, and passes the rest', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*', 'projects/*/packages/*'],
        },
        'packages/fenced/package.json': {
          name: '@demo/fenced',
        },
        'packages/fenced/README.md': '# fenced\n\n## Usage\n\n```md\n## Entries\n```\n\n## Reference\n\n### Entries\n',
        'packages/ordered/package.json': {
          name: '@demo/ordered',
        },
        'packages/ordered/README.md': '# ordered\n\n## Usage\n\n## Reference\n\n## Limits\n\n## Development\n',
        'packages/silent/package.json': {
          name: '@demo/silent',
        },
        'packages/stray/package.json': {
          name: '@demo/stray',
        },
        'packages/stray/README.md': '# stray\n\n## Usage\n\n## Entries\n\n## Reference\n',
        'packages/swapped/package.json': {
          name: '@demo/swapped',
        },
        'packages/swapped/README.md': '# swapped\n\n## Usage\n\n## Development\n\n## Reference\n',
        'projects/demo/packages/core/package.json': {
          name: '@demo/core',
        },
        'projects/demo/packages/core/README.md': '# core\n\n## Usage\n',
        'projects/demo/README.md': '# demo\n\n## Workspaces\n\n## Reference\n\n## Knowledge\n',
        'README.md': '# root\n\n## Workspaces\n\n## Development\n\n## Knowledge\n',
      });

      const check = yield* builtCheck(README_HEADINGS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('readme-headings'),
          fix: FIX,
          message: 'packages/stray/README.md has the heading "Entries", which a workspace README does not have; its headings are Usage, Documentation, Reference, Limits, Development and License, in that order.',
          subject: 'packages/stray/README.md',
        },
        {
          entry: CheckIdSchema.make('readme-headings'),
          fix: FIX,
          message: 'packages/swapped/README.md has the heading "Reference" after "Development"; a workspace README\'s headings are Usage, Documentation, Reference, Limits, Development and License, in that order.',
          subject: 'packages/swapped/README.md',
        },
        {
          entry: CheckIdSchema.make('readme-headings'),
          fix: FIX,
          message: 'projects/demo/README.md has the heading "Reference", which a project README does not have; its headings are Workspaces, Usage, Development and Knowledge, in that order.',
          subject: 'projects/demo/README.md',
        },
      ]);
    });
  });
});
