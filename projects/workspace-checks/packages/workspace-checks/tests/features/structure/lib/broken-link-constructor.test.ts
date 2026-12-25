import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigLoosened } from '@microeinhundert/kit-foundation';
import { Effect, FileSystem, Path, Schema } from 'effect';

import { runConfig } from '#src/features/testing/lib/check-runs.ts';
import { temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';
import { builtInRun, foundSubjects, plainViolations } from '#tests/helpers/built-in-runs.ts';

/**
 * Reads any JSON text, as Effect does: what it says of a text that is none is what the Check passes on.
 */
const decodeJsonText = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * A repository (git lists its paths in byte order, so `README.md` before `generated/`) whose README links a missing
 * guide and an untracked page, with a vendored skill and a folder of generated notes that link missing files too, a
 * binary file and a symbolic link beside them.
 */
const LINKED = {
  'generated/notes.md': '[gone](missing.md)\n',
  'package.json': {
    name: 'root',
    workspaces: [],
  },
  'README.md': '# The repository\n\nSee [the guide](docs/guide.md), [the page](docs/page.md) and [the site](https://example.com).\n',
  'skills.lock': {
    skills: {
      'grill-me': {},
    },
  },
  'skills/grill-me/SKILL.md': '[gone](missing.md)\n',
};

/**
 * A run of the broken-link check with the given options over the linked repository, `docs/page.md` on disk but
 * untracked.
 */
const linkedRun = (options: Schema.Json) => {
  return builtInRun(
    {
      checks: [
        {
          id: 'links',
          options,
          use: 'broken-link',
        },
      ],
    },
    LINKED,
    {
      untracked: {
        'docs/page.md': '# Page\n',
      },
    },
  );
};

layer(NodeServices.layer)('the broken-link Check', (it) => {
  it.effect('reports every broken relative link of a tracked Markdown file, saying `git add` for an untracked target', () => {
    return Effect.gen(function* () {
      const report = yield* linkedRun({});

      assert.deepStrictEqual(plainViolations(report), [
        {
          entry: 'links',
          fix: 'Fix the link or the file name.',
          message: 'README.md:3 links to docs/guide.md, which does not exist (docs/guide.md).',
          subject: 'README.md links docs/guide.md',
        },
        {
          entry: 'links',
          fix: 'Add it with `git add`, since a file git does not track is left out of every commit.',
          message: 'README.md:3 links to docs/page.md, which exists (docs/page.md) but is not tracked by git.',
          subject: 'README.md links docs/page.md',
        },
        {
          entry: 'links',
          fix: 'Fix the link or the file name.',
          message: 'generated/notes.md:1 links to missing.md, which does not exist (generated/missing.md).',
          subject: 'generated/notes.md links missing.md',
        },
        {
          entry: 'links',
          fix: 'Fix the link or the file name.',
          message: 'skills/grill-me/SKILL.md:1 links to missing.md, which does not exist (skills/grill-me/missing.md).',
          subject: 'skills/grill-me/SKILL.md links missing.md',
        },
      ]);
    });
  });

  it.effect('skips the folders its options name and the skills of the skills lock its options name', () => {
    return Effect.gen(function* () {
      const report = yield* linkedRun({
        skillsLock: {
          file: 'skills.lock',
          folder: 'skills',
        },
        skip: ['generated'],
      });

      assert.deepStrictEqual(foundSubjects(report), ['links: README.md links docs/guide.md', 'links: README.md links docs/page.md']);
    });
  });

  it.effect('reads ./ and ../ paths of an extended configuration from its own folder', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          checks: [],
          extend: './config/central.json',
        },
        {
          ...LINKED,
          'config/central.json': {
            checks: [
              {
                id: 'links',
                options: {
                  skillsLock: {
                    file: '../skills.lock',
                    folder: '../skills',
                  },
                  skip: ['../generated', './notes'],
                },
                use: 'broken-link',
              },
            ],
          },
          'config/notes/todo.md': '[gone](missing.md)\n',
        },
      );

      assert.deepStrictEqual(foundSubjects(report), ['links: README.md links docs/guide.md', 'links: README.md links docs/page.md']);
    });
  });

  it.effect('runs twice under two entries with different skips', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          checks: [
            {
              id: 'docs-links',
              options: {
                skip: ['generated/', 'skills/'],
              },
              use: 'broken-link',
            },
            {
              id: 'generated-links',
              options: {
                skip: ['README.md', 'skills/'],
              },
              use: 'broken-link',
            },
          ],
        },
        LINKED,
      );

      assert.deepStrictEqual(foundSubjects(report), ['docs-links: README.md links docs/guide.md', 'docs-links: README.md links docs/page.md', 'generated-links: generated/notes.md links missing.md']);
    });
  });

  it.effect('fails when the skills lock its options name holds no skills', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryRepository({
        ...LINKED,
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'links',
              options: {
                skillsLock: {
                  file: 'skills.lock',
                  folder: 'skills',
                },
              },
              use: 'broken-link',
            },
          ],
        },
      });

      yield* fileSystem.writeFileString(path.join(root, 'skills.lock'), '{');

      const failure = yield* Effect.flip(runConfig(root));
      const noJson = yield* Effect.flip(decodeJsonText('{'));

      assert.strictEqual(failure.message, noJson.message);
    });
  });

  it.effect('refuses an extending entry that skips more than the entry it extends', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        ...LINKED,
        'central.json': {
          checks: [
            {
              id: 'links',
              options: {
                skip: ['generated'],
              },
              use: 'broken-link',
            },
          ],
        },
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'links',
              options: {
                skillsLock: {
                  file: 'skills.lock',
                  folder: 'skills',
                },
                skip: ['docs'],
              },
              use: 'broken-link',
            },
          ],
          extend: './central.json',
        },
      });

      const failure = yield* Effect.flip(runConfig(root));

      assert.instanceOf(failure, ConfigLoosened);
      assert.include(failure.message, 'Check links skips docs, which the extended entry checks');
      assert.include(failure.message, 'Check links skips the skills of skills.lock, which the extended entry checks');
    });
  });

  it.effect('accepts an extending entry that skips less than the entry it extends', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        ...LINKED,
        'central.json': {
          checks: [
            {
              id: 'links',
              options: {
                skillsLock: {
                  file: 'skills.lock',
                  folder: 'skills',
                },
                skip: ['generated', 'docs'],
              },
              use: 'broken-link',
            },
          ],
        },
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'links',
              options: {
                skip: ['generated/docs'],
              },
              use: 'broken-link',
            },
          ],
          extend: './central.json',
        },
      });

      const report = yield* runConfig(root);

      assert.deepStrictEqual(foundSubjects(report), ['links: README.md links docs/guide.md', 'links: README.md links docs/page.md', 'links: generated/notes.md links missing.md', 'links: skills/grill-me/SKILL.md links missing.md']);
    });
  });
});
