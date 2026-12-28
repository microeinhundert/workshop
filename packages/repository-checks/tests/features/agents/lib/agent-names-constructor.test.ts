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
const FIX =
  "Name an agent that `.agents/agents/` or a project's `.agents/agents/` defines, or one that Claude Code brings, or take the sentence out. Where the word is code and no agent, add it to `CODE_WORDS` of `packages/repository-checks/src/features/agents/lib/named-agents.ts`, or write the sentence so that no work is handed to the word.";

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

  it.effect("reports an agent that is gone in another agent's description and where work is handed to it", () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/agents/researcher.md': unindent`
          ---
          description: Answers from outside the code; the \`mapper\` answers questions about the code itself.
          ---

          Read-only.
        `,
        'docs/agents/loop.md': 'Find the facts first, through a `mapper` or a `researcher`.\n',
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
        ['Line 2 of .agents/agents/researcher.md names the agent `mapper`, which does not exist.', 'Line 1 of docs/agents/loop.md names the agent `mapper`, which does not exist.'],
      );
    });
  });
});
