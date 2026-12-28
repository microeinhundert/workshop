import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect } from 'effect';

import { OWNER_QUESTIONS_CONSTRUCTOR } from '#src/features/agents/lib/owner-questions-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('Questions to the owner', (it) => {
  it.effect('reports a sentence that sends an agent to the owner in a chat, and in a skill to its user', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        '.agents/skills/ship/SKILL.md': unindent`
          # Ship

          2. Show the user its title. Where the merge is refused, give the user its link.
        `,
        'docs/agents/tools.md': unindent`
          # Tools

          - **The app.** Run no gate until it is right: ask the owner to quit the app.
          - Start none, and tell the owner immediately.
        `,
        'package.json': {
          name: 'root',
        },
      });

      const check = yield* builtCheck(OWNER_QUESTIONS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(
        Array.map(run.newViolations, ({ message }) => {
          return message;
        }),
        [
          'Line 3 of .agents/skills/ship/SKILL.md sends an agent to the owner without an issue: "Show the user its title."',
          'Line 3 of .agents/skills/ship/SKILL.md sends an agent to the owner without an issue: "Where the merge is refused, give the user its link."',
          'Line 3 of docs/agents/tools.md sends an agent to the owner without an issue: "ask the owner to quit the app."',
          'Line 4 of docs/agents/tools.md sends an agent to the owner without an issue: "Start none, and tell the owner immediately."',
        ],
      );
    });
  });

  it.effect('reports a sentence whose issue, ticket or comment is what the owner hears about and not what carries it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/agents/loop.md': unindent`
          # The loop

          - Ask the owner whether the comment should stay.
          - Tell the owner in chat that the issue is done.
          - Ask the owner about the comment on the issue.
          - Show the owner the comment on the ticket.
          - Tell the owner once that the \`ready-for-human\` issue is open.
        `,
        'package.json': {
          name: 'root',
        },
      });

      const check = yield* builtCheck(OWNER_QUESTIONS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(
        Array.map(run.newViolations, ({ subject }) => {
          return subject;
        }),
        ['docs/agents/loop.md:3', 'docs/agents/loop.md:4', 'docs/agents/loop.md:5', 'docs/agents/loop.md:6', 'docs/agents/loop.md:7'],
      );
    });
  });

  it.effect('passes a sentence whose issue carries what the owner hears, before the asking or after it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/agents/loop.md': unindent`
          # The loop

          - On the ticket, ask the owner which one stays.
          - Ask the owner which one stays, on the issue.
          - Tell the owner the result in a comment on it.
          - Tell the owner the result in one short comment.
          - Comment on the issue and tell the owner what changed.
          - Open a \`ready-for-human\` issue, and give the owner the command.
          - Leave the step on an issue assigned to them, and tell the owner nothing else.
        `,
        'package.json': {
          name: 'root',
        },
      });

      const check = yield* builtCheck(OWNER_QUESTIONS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, []);
    });
  });

  it.effect('passes a sentence that names the issue, one that describes or forbids the asking, and what an interface tells its user', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/agents/loop.md': unindent`
          # The loop

          Ask the owner on the issue. Nobody asks the owner twice. Never ask the owner in between.
        `,
        'docs/agents/user-interface.md': unindent`
          # User interface

          Where the input is wrong, tell the user which field.
        `,
        'docs/handbook.md': 'Ask the owner.\n',
        'package.json': {
          name: 'root',
        },
      });

      const check = yield* builtCheck(OWNER_QUESTIONS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, []);
    });
  });
});
