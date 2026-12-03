import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { mentionViolations } from '#src/features/structure/lib/project-mentions.ts';

describe('project mentions', () => {
  it('reports a project named outside its folder, with the file, the lines, the project and where the text belongs', () => {
    const violations = mentionViolations({
      consumptionPoints: [],
      files: [{ path: 'README.md', text: 'The kit.\nAtlas renders the pages.\nUse @microeinhundert/atlas-ui.\n' }],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(violations, [
      {
        check: 'mention',
        message:
          'README.md:2,3 names the project "atlas" outside projects/atlas/: project-specific text belongs in projects/atlas/, and a file that consumes the project (a dependency entry, an import, a command, the project\'s own workflow) is listed with its reason in the consumption points of @microeinhundert/workspace-checks (data/name-lists.json)',
        subject: 'README.md names atlas',
      },
    ]);
  });

  it("allows the name in the project's own folder and at a consumption point of the project", () => {
    const violations = mentionViolations({
      consumptionPoints: [
        {
          file: 'package.json',
          projects: ['atlas'],
          reason: 'the root consumes the kit',
        },
      ],
      files: [
        { path: 'projects/atlas/README.md', text: 'atlas' },
        { path: 'package.json', text: '"@microeinhundert/atlas": "*"' },
      ],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(violations, []);
  });

  it('allows the name in every file below a consumption point that is a folder, its path ending in a slash, and nowhere beside it', () => {
    const violations = mentionViolations({
      consumptionPoints: [
        {
          file: '.changeset/',
          projects: ['atlas'],
          reason: 'the release notes of the pending versions name the packages they bump',
        },
      ],
      files: [
        { path: '.changeset/brave-owls-sing.md', text: '"@microeinhundert/atlas": minor' },
        { path: '.changesets.md', text: 'atlas' },
      ],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(
      Array.map(violations, ({ subject }) => {
        return subject;
      }),
      ['.changesets.md names atlas'],
    );
  });

  it('counts only whole words, so a longer word that contains the name is no mention', () => {
    const violations = mentionViolations({
      consumptionPoints: [
        {
          file: 'package.json',
          projects: ['beacon'],
          reason: 'another project',
        },
      ],
      files: [
        { path: 'notes.md', text: 'an atlases page' },
        { path: 'package.json', text: 'atlas' },
      ],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(
      Array.map(violations, ({ subject }) => {
        return subject;
      }),
      ['package.json names atlas'],
    );
  });

  it('lists the first five lines and counts the rest', () => {
    const violations = mentionViolations({
      consumptionPoints: [],
      files: [
        {
          path: 'notes.md',
          text: Array.join(Array.replicate('atlas', 7), '\n'),
        },
      ],
      projects: ['atlas'],
    });

    assert.match(
      Array.join(
        Array.map(violations, ({ message }) => {
          return message;
        }),
        '\n',
      ),
      /^notes\.md:1,2,3,4,5 and 2 more lines names/u,
    );
  });
});
