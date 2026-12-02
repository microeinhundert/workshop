import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { mapTargets, projectFileViolations } from '#src/features/structure/lib/project-files.ts';

/**
 * The subjects of the violations the check finds.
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

describe('project files', () => {
  it("reads the glossaries the map links to, with or without a leading './'", () => {
    assert.deepStrictEqual(mapTargets('- [Atlas](projects/atlas/GLOSSARY.md)\n- [Root](./GLOSSARY.md)\n- [ADRs](docs/adr/)'), ['projects/atlas/GLOSSARY.md', 'GLOSSARY.md']);
  });

  it('reports a project without its README or agent instructions', () => {
    const violations = projectFileViolations({
      glossaryMap: Option.none(),
      paths: ['projects/atlas/README.md'],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(subjects(violations), ['projects/atlas/AGENTS.md']);
  });

  it('reports a glossary the map does not list and a map entry that points at no glossary', () => {
    const violations = projectFileViolations({
      glossaryMap: Option.some('- [Beacon](projects/beacon/GLOSSARY.md)'),
      paths: ['projects/atlas/README.md', 'projects/atlas/AGENTS.md', 'projects/atlas/GLOSSARY.md'],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(subjects(violations), ['GLOSSARY-MAP.md lacks projects/atlas/GLOSSARY.md', 'GLOSSARY-MAP.md links projects/beacon/GLOSSARY.md']);
  });

  it('reports a glossary when there is no map at all', () => {
    const violations = projectFileViolations({
      glossaryMap: Option.none(),
      paths: ['projects/atlas/README.md', 'projects/atlas/AGENTS.md', 'projects/atlas/GLOSSARY.md'],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(subjects(violations), ['GLOSSARY-MAP.md lacks projects/atlas/GLOSSARY.md']);
  });

  it('accepts a project with its files and its mapped glossary', () => {
    const violations = projectFileViolations({
      glossaryMap: Option.some('- [Atlas](projects/atlas/GLOSSARY.md)'),
      paths: ['projects/atlas/README.md', 'projects/atlas/AGENTS.md', 'projects/atlas/GLOSSARY.md'],
      projects: ['atlas'],
    });

    assert.deepStrictEqual(violations, []);
  });
});
