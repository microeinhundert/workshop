import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { instructionFiles, isNestedInstructions, isSkillFile } from '#src/features/agents/lib/instruction-files.ts';

/**
 * The paths among the given ones that instruct an agent, beside a lock that vendors the skill `tdd`.
 */
const instructionPaths = (paths: readonly string[]): readonly string[] => {
  const files = Array.map(paths, (path) => {
    return {
      path,
      text: '',
    };
  });

  const lock = {
    path: 'skills-lock.json',
    text: '{ "skills": { "tdd": {} } }',
  };

  return Array.map(instructionFiles([...files, lock]), ({ path }) => {
    return path;
  });
};

describe('Instruction files', () => {
  it('takes the instructions, the agent documents, the conventions and the own skills, at the root and in a project', () => {
    const paths = [
      '.agents/agents/mapper.md',
      '.agents/rules/look.md',
      '.agents/skills/effect/SKILL.md',
      'AGENTS.md',
      'docs/agents/loop.md',
      'docs/conventions.md',
      'docs/conventions/tests.md',
      'projects/kit/.agents/skills/kit/SKILL.md',
      'projects/kit/AGENTS.md',
      'projects/kit/CONVENTIONS.md',
      'projects/kit/docs/agents/gates.md',
    ];

    assert.deepStrictEqual(instructionPaths(paths), paths);
  });

  it('leaves out a vendored skill, a script of a skill, and a document of another kind', () => {
    assert.deepStrictEqual(instructionPaths(['.agents/VENDORED.md', '.agents/skills/effect/scripts/run.mjs', '.agents/skills/tdd/SKILL.md', 'README.md', 'docs/OLD-AGENTS.md', 'docs/adr/0001-one.md']), []);
  });

  it('tells the instructions below the root from those at it', () => {
    assert.deepStrictEqual([isNestedInstructions('projects/kit/AGENTS.md'), isNestedInstructions('AGENTS.md'), isNestedInstructions('projects/kit/README.md')], [true, false, false]);
  });

  it('tells a file of a skill from an agent', () => {
    assert.deepStrictEqual([isSkillFile('projects/kit/.agents/skills/kit/SKILL.md'), isSkillFile('.agents/agents/mapper.md')], [true, false]);
  });
});
