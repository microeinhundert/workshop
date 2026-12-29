import { assert, describe, it } from '@effect/vitest';

import { namedAgents } from '#src/features/agents/lib/named-agents.ts';

describe('Named agents', () => {
  it.each([
    {
      agents: ['painter'],
      line: 'The `painter` subagent paints.',
    },
    {
      agents: ['mapper', 'researcher'],
      line: 'The `mapper` and `researcher` agents read.',
    },
    {
      agents: ['scout', 'mapper', 'general-purpose'],
      line: 'Start the `scout`, the `mapper` or the `general-purpose` agents.',
    },
    {
      agents: ['planner'],
      line: 'Start it with `claude --agent planner`.',
    },
    {
      agents: ['code-auditor'],
      line: 'It is run by the [`code-auditor`](../../code-auditor.md) agent.',
    },
  ])('takes what the prose calls an agent: $line', ({ agents, line }) => {
    assert.deepStrictEqual(namedAgents(line), agents);
  });

  it.each([
    {
      agents: ['mapper', 'researcher'],
      line: 'Find the facts first, through a `mapper` or a `researcher`, so that no question is open.',
    },
    {
      agents: ['researcher', 'mapper'],
      line: 'Find them through a `researcher` or a `mapper` (as above).',
    },
    {
      agents: ['worker'],
      line: 'Give the brief, and for a `worker` the files.',
    },
    {
      agents: ['worker'],
      line: "Run it on a `worker`'s commit.",
    },
    {
      agents: ['code-auditor'],
      line: 'Run the `code-auditor` scoped to the diff.',
    },
    {
      agents: ['code-auditor'],
      line: 'The diff is reviewed by `code-auditor`, and every wave goes to `code-auditor`.',
    },
    {
      agents: ['worker'],
      line: 'The `worker` takes what is decided.',
    },
  ])('takes a doer that is handed work or does it: $line', ({ agents, line }) => {
    assert.deepStrictEqual(namedAgents(line), agents);
  });

  it.each([
    {
      agents: ['mapper', 'researcher'],
      line: 'An agent that only reads (`mapper`, `researcher`, an audit) does not count.',
    },
    {
      agents: ['mapper', 'worker'],
      line: 'Subagents (`mapper`, `worker`) read.',
    },
  ])('takes the doers a bracket lists as agents: $line', ({ agents, line }) => {
    assert.deepStrictEqual(namedAgents(line), agents);
  });

  it.each([
    {
      line: 'A label only groups cases that share a setup or a `layer`, and a value passes through a `const` of the file.',
    },
    {
      line: 'It replaces text through `fixer`, and the default is `never`.',
    },
    {
      line: 'The data comes to the page by the `loader`, and the `loader` answers with a 404.',
    },
    {
      line: 'Load the `codebase-design` skill, or go by the `tdd` skill.',
    },
    {
      line: 'A file whose `builder` names a runner is built there.',
    },
    {
      line: 'Run `prettier` on the file.',
    },
    {
      line: 'Hand the agent a formatter (`prettier`).',
    },
  ])('leaves out a word that is code, a tool or a skill: $line', ({ line }) => {
    assert.deepStrictEqual(namedAgents(line), []);
  });

  it.each([
    {
      agents: ['wrapper'],
      line: 'The value passes through a `wrapper`.',
    },
    {
      agents: ['router'],
      line: 'The page is chosen by the `router`.',
    },
  ])('takes a new word for code that stands in the place of an agent, until it is added to the code words: $line', ({ agents, line }) => {
    assert.deepStrictEqual(namedAgents(line), agents);
  });

  it.each([
    {
      line: 'Find the facts first, through a `scout`.',
    },
    {
      line: 'Run `mapper` over the package.',
    },
    {
      line: 'An agent that reads the code (`mapper`) does not count.',
    },
  ])('misses a name no form of the sentence tells from code: $line', ({ line }) => {
    assert.deepStrictEqual(namedAgents(line), []);
  });
});
