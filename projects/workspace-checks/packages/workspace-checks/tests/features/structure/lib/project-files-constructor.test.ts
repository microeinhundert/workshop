import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { builtInRun, foundSubjects, plainViolations, PROJECTS_DESCRIPTION } from '#tests/helpers/built-in-runs.ts';

/**
 * The entry of the project-files check.
 */
const PROJECT_FILES_ENTRY = {
  id: 'project-files',
  use: 'project-files',
};

/**
 * Two projects: one with every file and its glossary in the map, one without its agent instructions and with a
 * glossary the map lacks; the map also links a glossary that does not exist.
 */
const PROJECTS = {
  'GLOSSARY-MAP.md': '- [atlas](projects/atlas/GLOSSARY.md)\n- [gone](./projects/gone/GLOSSARY.md)\n',
  'package.json': {
    name: 'root',
    workspaces: [],
  },
  'projects/atlas/AGENTS.md': '# Agents\n',
  'projects/atlas/GLOSSARY.md': '# Glossary\n',
  'projects/atlas/README.md': '# atlas\n',
  'projects/beacon/GLOSSARY.md': '# Glossary\n',
  'projects/beacon/README.md': '# beacon\n',
};

layer(NodeServices.layer)('the project-files Check', (it) => {
  it.effect('reports a missing required file, a glossary the map lacks and a map entry with no glossary', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: [PROJECT_FILES_ENTRY],
        },
        PROJECTS,
      );

      assert.deepStrictEqual(plainViolations(report), [
        {
          entry: 'project-files',
          fix: 'Add projects/beacon/AGENTS.md: every project holds README.md and AGENTS.md.',
          message: 'projects/beacon/AGENTS.md is missing.',
          subject: 'projects/beacon/AGENTS.md',
        },
        {
          entry: 'project-files',
          fix: "Link it from GLOSSARY-MAP.md, the one index of the projects' glossaries.",
          message: 'projects/beacon/GLOSSARY.md is not listed in GLOSSARY-MAP.md.',
          subject: 'GLOSSARY-MAP.md lacks projects/beacon/GLOSSARY.md',
        },
        {
          entry: 'project-files',
          fix: 'Point the entry at an existing glossary, or remove it.',
          message: 'GLOSSARY-MAP.md links to projects/gone/GLOSSARY.md, which does not exist.',
          subject: 'GLOSSARY-MAP.md links projects/gone/GLOSSARY.md',
        },
      ]);
    });
  });

  it.effect('says `git add` for a required file that exists but is untracked', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: [PROJECT_FILES_ENTRY],
          projectFiles: {
            required: ['README.md', 'AGENTS.md'],
          },
        },
        PROJECTS,
        {
          untracked: {
            'projects/beacon/AGENTS.md': '# Agents\n',
          },
        },
      );

      assert.deepStrictEqual(plainViolations(report), [
        {
          entry: 'project-files',
          fix: 'Add it with `git add`, since a file git does not track is left out of every commit.',
          message: 'projects/beacon/AGENTS.md exists but is not tracked by git.',
          subject: 'projects/beacon/AGENTS.md',
        },
      ]);
    });
  });

  it.effect('asks for the configured files and glossary under their own names', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: [PROJECT_FILES_ENTRY],
          projectFiles: {
            glossary: {
              file: 'TERMS.md',
              map: 'docs/terms.md',
            },
            required: ['OWNERS'],
          },
        },
        {
          'docs/terms.md': '- [atlas](../projects/atlas/TERMS.md)\n',
          'package.json': {
            name: 'root',
            workspaces: [],
          },
          'projects/atlas/OWNERS': 'ada\n',
          'projects/atlas/TERMS.md': '# Terms\n',
          'projects/beacon/TERMS.md': '# Terms\n',
        },
      );

      assert.deepStrictEqual(foundSubjects(report), ['project-files: projects/beacon/OWNERS', 'project-files: docs/terms.md lacks projects/beacon/TERMS.md']);
    });
  });

  it.effect('reports nothing in a repository without projects', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          checks: [PROJECT_FILES_ENTRY],
          layout: {
            shared: ['packages/*'],
          },
        },
        PROJECTS,
      );

      assert.deepStrictEqual(plainViolations(report), []);
    });
  });
});
