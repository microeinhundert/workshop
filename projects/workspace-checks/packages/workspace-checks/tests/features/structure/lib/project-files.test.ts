import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { mapTargets, type ProjectFilesScope, projectFileViolations } from '#src/features/structure/lib/project-files.ts';
import { PROJECT_FILES, PROJECTS_LAYOUT } from '#tests/helpers/projects-layout.ts';

/**
 * The subjects of the findings of the check.
 */
const subjects = (
  violations: readonly {
    readonly subject: string;
  }[],
): readonly string[] => {
  return Array.map(violations, ({ subject }) => {
    return subject;
  });
};

/**
 * The scope of the project `atlas` with the given map, tracked and untracked paths.
 */
const atlasScope = (scope: Pick<ProjectFilesScope, 'glossaryMap' | 'paths' | 'untracked'>): ProjectFilesScope => {
  return {
    ...scope,
    layout: PROJECTS_LAYOUT,
    projectFiles: PROJECT_FILES,
    projects: ['atlas'],
  };
};

describe('project files', () => {
  it("reads the glossaries the map links to, with or without a leading './', relative to the map's folder", () => {
    assert.deepStrictEqual(mapTargets('GLOSSARY-MAP.md', '- [Atlas](projects/atlas/GLOSSARY.md)\n- [Root](./GLOSSARY.md)\n- [ADRs](docs/adr/)', 'GLOSSARY.md'), ['projects/atlas/GLOSSARY.md', 'GLOSSARY.md']);
    assert.deepStrictEqual(mapTargets('docs/map.md', '- [Atlas](../projects/atlas/GLOSSARY.md)\n- [Not one](projects/atlas/OLD-GLOSSARY.md)', 'GLOSSARY.md'), ['projects/atlas/GLOSSARY.md']);
  });

  it('reports a project without its README or agent instructions', () => {
    const violations = projectFileViolations(
      atlasScope({
        glossaryMap: Option.none(),
        paths: ['projects/atlas/README.md'],
        untracked: [],
      }),
    );

    assert.deepStrictEqual(subjects(violations), ['projects/atlas/AGENTS.md']);
  });

  it('reports a glossary the map does not list and a map entry that points at no glossary', () => {
    const violations = projectFileViolations(
      atlasScope({
        glossaryMap: Option.some('- [Beacon](projects/beacon/GLOSSARY.md)'),
        paths: ['projects/atlas/README.md', 'projects/atlas/AGENTS.md', 'projects/atlas/GLOSSARY.md'],
        untracked: [],
      }),
    );

    assert.deepStrictEqual(subjects(violations), ['GLOSSARY-MAP.md lacks projects/atlas/GLOSSARY.md', 'GLOSSARY-MAP.md links projects/beacon/GLOSSARY.md']);
  });

  it('reports a glossary when there is no map at all', () => {
    const violations = projectFileViolations(
      atlasScope({
        glossaryMap: Option.none(),
        paths: ['projects/atlas/README.md', 'projects/atlas/AGENTS.md', 'projects/atlas/GLOSSARY.md'],
        untracked: [],
      }),
    );

    assert.deepStrictEqual(subjects(violations), ['GLOSSARY-MAP.md lacks projects/atlas/GLOSSARY.md']);
  });

  it('says that a missing project file and a linked glossary exist on disk when they are only untracked', () => {
    const violations = projectFileViolations(
      atlasScope({
        glossaryMap: Option.some('- [Atlas](projects/atlas/GLOSSARY.md)'),
        paths: ['projects/atlas/README.md'],
        untracked: ['projects/atlas/AGENTS.md', 'projects/atlas/GLOSSARY.md'],
      }),
    );

    assert.deepStrictEqual(
      Array.map(violations, ({ fix, message, subject }) => {
        return [subject, message, fix];
      }),
      [
        ['projects/atlas/AGENTS.md', 'projects/atlas/AGENTS.md exists but is not tracked by git.', 'Add it with `git add`, since a file git does not track is left out of every commit.'],
        ['GLOSSARY-MAP.md links projects/atlas/GLOSSARY.md', 'GLOSSARY-MAP.md links to projects/atlas/GLOSSARY.md, which exists but is not tracked by git.', 'Add it with `git add`, since a file git does not track is left out of every commit.'],
      ],
    );
  });

  it('accepts a project with its files and its mapped glossary', () => {
    const violations = projectFileViolations(
      atlasScope({
        glossaryMap: Option.some('- [Atlas](projects/atlas/GLOSSARY.md)'),
        paths: ['projects/atlas/README.md', 'projects/atlas/AGENTS.md', 'projects/atlas/GLOSSARY.md'],
        untracked: [],
      }),
    );

    assert.deepStrictEqual(violations, []);
  });
});
