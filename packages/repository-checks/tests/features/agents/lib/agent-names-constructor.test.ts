import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect } from 'effect';

import { AGENT_NAMES_CONSTRUCTOR } from '#src/features/agents/lib/agent-names-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * How to repair the name of an agent that is gone.
 */
const FIX = "Name an agent that `.agents/agents/` or a project's `.agents/agents/` defines, or one that Claude Code brings, or take the sentence out.";

layer(NodeServices.layer)('Agent names', (it) => {
  it.effect('reports an agent that no file defines, and passes the defined ones, the ones of Claude Code and a name in code', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/agents/mapper.md': 'Read-only.\n',
        'docs/agents/delegation.md': unindent`
          # Delegation

          The \`mapper\` agent reads, the \`builder\` agent builds, the \`painter\` subagent paints and a \`general-purpose\` agent does the rest.

          Start it with \`claude --agent planner\`.

          ~~~sh
          claude --agent fenced
          ~~~
        `,
        'package.json': {
          name: 'root',
        },
        'projects/kit/.agents/agents/painter.md': 'Paints.\n',
      });

      const check = yield* builtCheck(AGENT_NAMES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('agent-names'),
          fix: FIX,
          message: 'Line 3 of docs/agents/delegation.md names the agent `builder`, which does not exist.',
          subject: 'docs/agents/delegation.md:3',
        },
        {
          entry: CheckIdSchema.make('agent-names'),
          fix: FIX,
          message: 'Line 5 of docs/agents/delegation.md names the agent `planner`, which does not exist.',
          subject: 'docs/agents/delegation.md:5',
        },
      ]);
    });
  });

  it.effect('reports an agent that is gone where work is handed to it, where it does the work and where agents are listed', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/agents/researcher.md': unindent`
          ---
          description: Answers from outside the code; the \`mapper\` answers questions about the code itself.
          ---

          Read-only.
        `,
        'docs/agents/loop.md': unindent`
          # The loop

          - Find the facts first, through a \`mapper\` or a \`researcher\`, so that no question is open.
          - Find them through a \`researcher\` or a \`mapper\` (as above).
          - Give the brief, and for a \`worker\` the files.
          - Run it on a \`worker\`'s commit.
          - Run the \`code-auditor\` scoped to the diff.
          - The diff is reviewed by \`code-auditor\`, and every wave goes to \`code-auditor\`.
          - The \`worker\` takes what is decided.
          - An agent that only reads (\`mapper\`, \`researcher\`, an audit) does not count.
          - It is run by the [\`code-auditor\`](../../code-auditor.md) agent.
        `,
        'package.json': {
          name: 'root',
        },
      });

      const check = yield* builtCheck(AGENT_NAMES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(
        Array.map(run.newViolations, ({ message }) => {
          return message;
        }),
        [
          'Line 2 of .agents/agents/researcher.md names the agent `mapper`, which does not exist.',
          'Line 3 of docs/agents/loop.md names the agent `mapper`, which does not exist.',
          'Line 4 of docs/agents/loop.md names the agent `mapper`, which does not exist.',
          'Line 5 of docs/agents/loop.md names the agent `worker`, which does not exist.',
          'Line 6 of docs/agents/loop.md names the agent `worker`, which does not exist.',
          'Line 7 of docs/agents/loop.md names the agent `code-auditor`, which does not exist.',
          'Line 8 of docs/agents/loop.md names the agent `code-auditor`, which does not exist.',
          'Line 9 of docs/agents/loop.md names the agent `worker`, which does not exist.',
          'Line 10 of docs/agents/loop.md names the agent `mapper`, which does not exist.',
          'Line 11 of docs/agents/loop.md names the agent `code-auditor`, which does not exist.',
        ],
      );
    });
  });

  it.effect('passes a backticked word that is code, a tool or a skill', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/conventions/naming.md': unindent`
          # Naming

          - A label only groups cases that share a setup or a \`layer\`, and a value passes through a \`const\` of the file.
          - It replaces text through \`fixer\`, and the default is \`never\`.
          - The data comes to the page by the \`loader\`, and the \`loader\` answers with a 404.
          - Load the \`cf-cli\` skill, or go by the \`wrangler\` skill.
          - Its manifest starts with a \`minor\` changeset, and a file whose \`builder\` names a runner is built there.
          - Run \`prettier\` on the file.
        `,
        'package.json': {
          name: 'root',
        },
      });

      const check = yield* builtCheck(AGENT_NAMES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, []);
    });
  });
});
