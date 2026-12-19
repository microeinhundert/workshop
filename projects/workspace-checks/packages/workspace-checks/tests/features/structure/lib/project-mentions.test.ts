import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { mentionViolations } from '#src/features/structure/lib/project-mentions.ts';
import { PROJECTS_LAYOUT } from '#tests/helpers/projects-layout.ts';

describe('project mentions', () => {
  it('reports a project named outside its folder, with the file, the lines, the project and where the text belongs', () => {
    const violations = mentionViolations({
      configFile: 'workspace-checks.config.ts',
      consumptionPoints: [],
      files: [{ path: 'README.md', text: 'The kit.\nAtlas renders the pages.\nUse @microeinhundert/atlas-ui.\n' }],
      layout: PROJECTS_LAYOUT,
      ownFiles: [],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(violations, [
      {
        fix: "Move the project-specific text into projects/atlas/, or, where the file consumes the project (a dependency entry, an import, a command, the project's own workflow), list it with its reason in names.consumptionPoints of workspace-checks.config.ts.",
        message: 'README.md:2,3 names the project "atlas" outside projects/atlas/.',
        subject: 'README.md names atlas',
      },
    ]);
  });

  it("allows the name in the project's own folder and at a consumption point of the project", () => {
    const violations = mentionViolations({
      configFile: 'workspace-checks.config.ts',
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
      layout: PROJECTS_LAYOUT,
      ownFiles: [],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(violations, []);
  });

  it('allows the name in every file below a consumption point that is a folder, its path ending in a slash, and nowhere beside it', () => {
    const violations = mentionViolations({
      configFile: 'workspace-checks.config.ts',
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
      layout: PROJECTS_LAYOUT,
      ownFiles: [],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(
      Array.map(violations, ({ subject }) => {
        return subject;
      }),
      ['.changesets.md names atlas'],
    );
  });

  it('lets an absolute web URL name a project, as it consumes nothing, while the name in words still counts', () => {
    const violations = mentionViolations({
      configFile: 'workspace-checks.config.ts',
      consumptionPoints: [],
      files: [
        {
          path: 'projects/other/README.md',
          text: 'See [the site](https://example.com/atlas/) and https://example.com/atlas.\nAtlas renders the pages, see [the site](https://example.com/atlas/).\n',
        },
      ],
      layout: PROJECTS_LAYOUT,
      ownFiles: [],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(
      Array.map(violations, ({ message }) => {
        return message;
      }),
      ['projects/other/README.md:2 names the project "atlas" outside projects/atlas/.'],
    );
  });

  it('counts only whole words, so a longer word that contains the name is no mention', () => {
    const violations = mentionViolations({
      configFile: 'workspace-checks.config.ts',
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
      layout: PROJECTS_LAYOUT,
      ownFiles: [],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(
      Array.map(violations, ({ subject }) => {
        return subject;
      }),
      ['package.json names atlas'],
    );
  });

  it('counts no name inside the name of a file the run reads itself, wherever the path puts it, but the same name beside it', () => {
    const violations = mentionViolations({
      configFile: 'atlas.config.ts',
      consumptionPoints: [],
      files: [{ path: 'notes.md', text: 'Edit atlas.config.ts.\nSync config/atlas.baseline.json.\nThe atlas kit reads atlas.config.ts.\n' }],
      layout: PROJECTS_LAYOUT,
      ownFiles: ['atlas.config.ts', 'config/atlas.baseline.json'],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(
      Array.map(violations, ({ message }) => {
        return message;
      }),
      ['notes.md:3 names the project "atlas" outside projects/atlas/.'],
    );
  });

  it('lists the first five lines and counts the rest', () => {
    const violations = mentionViolations({
      configFile: 'workspace-checks.config.ts',
      consumptionPoints: [],
      files: [
        {
          path: 'notes.md',
          text: Array.join(Array.replicate('atlas', 7), '\n'),
        },
      ],
      layout: PROJECTS_LAYOUT,
      ownFiles: [],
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
