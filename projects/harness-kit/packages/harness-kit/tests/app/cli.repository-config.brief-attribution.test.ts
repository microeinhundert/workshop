import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, pipe, type Schema, String } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { repositoryConfigProject } from '#tests/helpers/repository-files.ts';
import { isPassed, isRefusedFor } from '#tests/helpers/repository-policies.ts';

/**
 * How long a case may run: one bundled hook run per text, on a loaded machine.
 */
const CASE_TIMEOUT = 60_000;

/**
 * How many hooks answer at once, each a process of its own.
 */
const HOOKS_AT_ONCE = 4;

/**
 * How much of a text a failed assertion shows: the longest one holds two hundred thousand characters.
 */
const SHOWN_TEXT = 120;

/**
 * What the `brief-attribution` Policy refuses a hand-off with.
 */
const GIVES_ATTRIBUTION = 'This text gives an agent or a session an attribution line';

/**
 * A tool, and the input that hands it a text.
 */
interface TextCall {
  readonly inputOf: (text: string) => Schema.JsonObject;
  readonly tool: string;
}

/**
 * The call of a tool that takes the text in the given field of its input.
 */
const callWith = (tool: string, field: string): TextCall => {
  return {
    inputOf: (text) => {
      return {
        [field]: text,
      };
    },
    tool,
  };
};

/**
 * The tool that starts an agent, with its brief.
 */
const START = callWith('Agent', 'prompt');

/**
 * The tool that messages an agent, with its message.
 */
const MESSAGE = callWith('SendMessage', 'message');

/**
 * The same tool, with the text that sums the message up.
 */
const SUMMARY = callWith('SendMessage', 'summary');

/**
 * The tool that runs a workflow, with its script, which holds the briefs of the agents it starts.
 */
const SCRIPT: TextCall = {
  inputOf: (brief) => {
    const escaped = String.replaceAll(brief, '`', String.String.raw`\``);

    return {
      script: `export const meta = { name: 'fix', description: 'Fix it' };\nawait agent(\`${escaped}\`);`,
    };
  },
  tool: 'Workflow',
};

/**
 * The same tool, with what it passes to a script on the disk.
 */
const SCRIPT_ARGUMENTS: TextCall = {
  inputOf: (brief) => {
    return {
      args: {
        briefs: [
          {
            brief,
          },
        ],
      },
      scriptPath: '/work/fix.js',
    };
  },
  tool: 'Workflow',
};

/**
 * The desktop app's tool that starts a session, with its brief.
 */
const SESSION_START = callWith('mcp__ccd_session__start_session', 'prompt');

/**
 * The desktop app's tool that moves a task into a session of its own, with what is left of it.
 */
const SESSION_HAND_OFF = callWith('mcp__ccd_session__hand_off_to_session', 'remaining_plan');

/**
 * The desktop app's tool that messages a session, with its message.
 */
const SESSION_MESSAGE = callWith('mcp__ccd_session_mgmt__send_message', 'message');

/**
 * The tool that writes a file, with what it writes.
 */
const WRITE = callWith('Write', 'content');

/**
 * The line of a session, whole.
 */
const LINE = 'Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>';

/**
 * A brief that tells its reader to end a commit with the line, as the ones did that made this Policy.
 */
const GIVING_BRIEF = `Commit with a message ending with the line \`${LINE}\`, and report.`;

/**
 * A brief that only names the line's key, with an address further on.
 */
const NAMING_BRIEF = 'End your commits with your own `Co-Authored-By:` line; the owner is Ada <ada@acme.dev>.';

/**
 * Texts that give an agent the line: alone, in backticks or a quote within a sentence, in a command, with its key in
 * another case or bold, wrapped over two lines, with a person's name, and at the end of a brief far longer than any.
 */
const GIVING_TEXTS = [
  `Build it and commit.\n\n${LINE}`,
  GIVING_BRIEF,
  `End the message with "${LINE}".`,
  `> ${LINE}`,
  `git commit -m "Fix it" -m "${LINE}"`,
  'co-authored-by:Claude Fable 5.2 <noreply@anthropic.com>',
  '**Co-Authored-By:** Claude Fable 5.2 <noreply@anthropic.com>',
  'End the message with Co-Authored-By: Claude\nFable 5.2 <noreply@anthropic.com>.',
  'Co-Authored-By: Ada Lovelace <ada@acme.dev>',
  `${pipe('Co-Authored-By: a. ', String.repeat(10_000))}\n\n${LINE}`,
];

/**
 * Texts that give no such line: none at all, the key alone, also with an address further on, the line's form without an
 * address, another trailer, and a name with its address alone.
 */
const OTHER_TEXTS = [
  'Build the ticket.',
  'End your commits with your own `Co-Authored-By` line.',
  'It refuses the key `Co-Authored-By:` followed by a name and an address in angle brackets.',
  NAMING_BRIEF,
  'Each commit has a Co-Authored-By: line.\n\nThe owner is Ada <ada@acme.dev>.',
  'Co-Authored-By: Claude <your model> <your address>',
  'Signed-off-by: Ada Lovelace <ada@acme.dev>',
  'Claude Fable 5.2 <noreply@anthropic.com>',
];

/**
 * The payload of a call of a tool that hands it the given text.
 */
const callOf = ({ inputOf, tool }: TextCall, text: string) => {
  return hookPayloadOf(
    HookInputSchema.cases.PreToolUse.make({
      ...preToolUse(''),
      toolInput: {
        command: Option.none(),
        filePath: Option.none(),
        notebookPath: Option.none(),
        raw: inputOf(text),
      },
      toolName: tool,
    }),
  );
};

/**
 * The texts, each handed to a tool, that the bundled hook, under the repository's own configuration, does not answer as
 * expected, each with its answer; a test asserts that there are none.
 */
const strayTexts = Effect.fnUntraced(function* (call: TextCall, texts: readonly string[], isExpected: typeof isPassed) {
  const project = yield* repositoryConfigProject();

  const answers = yield* Effect.forEach(
    texts,
    Effect.fnUntraced(function* (text) {
      const answer = yield* runBundledBinIn(project, ['hook', 'PreToolUse'], callOf(call, text));

      return {
        answer,
        text: pipe(text, String.slice(0, SHOWN_TEXT)),
      };
    }),
    {
      concurrency: HOOKS_AT_ONCE,
    },
  );

  return Array.filter(answers, ({ answer }) => {
    return !isExpected(answer);
  });
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's brief-attribution Policy", (it) => {
  it.effect.each([
    {
      call: START,
      kind: 'the brief of an agent',
      texts: GIVING_TEXTS,
    },
    {
      call: MESSAGE,
      kind: 'a message to an agent',
      texts: GIVING_TEXTS,
    },
    {
      call: SUMMARY,
      kind: 'another text beside the message',
      texts: [GIVING_BRIEF],
    },
    {
      call: SCRIPT,
      kind: 'the script of a workflow',
      texts: [GIVING_BRIEF],
    },
    {
      call: SCRIPT_ARGUMENTS,
      kind: 'the arguments of a workflow',
      texts: [GIVING_BRIEF],
    },
    {
      call: SESSION_START,
      kind: 'the brief of a session',
      texts: [GIVING_BRIEF],
    },
    {
      call: SESSION_HAND_OFF,
      kind: 'the rest of a task moved into a session',
      texts: [GIVING_BRIEF],
    },
    {
      call: SESSION_MESSAGE,
      kind: 'a message to a session',
      texts: [GIVING_BRIEF],
    },
  ])(
    'refuses a text that gives an attribution line: $kind',
    ({ call, texts }) => {
      return Effect.gen(function* () {
        const passed = yield* strayTexts(call, texts, isRefusedFor(GIVES_ATTRIBUTION));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each([
    {
      call: START,
      kind: 'the brief of an agent, which gives none',
      texts: OTHER_TEXTS,
    },
    {
      call: MESSAGE,
      kind: 'a message to an agent, which gives none',
      texts: OTHER_TEXTS,
    },
    {
      call: SCRIPT,
      kind: 'the script of a workflow, which gives none',
      texts: [NAMING_BRIEF],
    },
    {
      call: SCRIPT_ARGUMENTS,
      kind: 'the arguments of a workflow, which give none',
      texts: [NAMING_BRIEF],
    },
    {
      call: SESSION_START,
      kind: 'the brief of a session, which gives none',
      texts: [NAMING_BRIEF],
    },
    {
      call: SESSION_HAND_OFF,
      kind: 'the rest of a task moved into a session, which gives none',
      texts: [NAMING_BRIEF],
    },
    {
      call: SESSION_MESSAGE,
      kind: 'a message to a session, which gives none',
      texts: [NAMING_BRIEF],
    },
    {
      call: WRITE,
      kind: 'the line in a file, as a commit message is written',
      texts: [LINE],
    },
  ])(
    'lets any other text pass: $kind',
    ({ call, texts }) => {
      return Effect.gen(function* () {
        const refused = yield* strayTexts(call, texts, isPassed);

        assert.deepStrictEqual(refused, []);
      });
    },
    CASE_TIMEOUT,
  );
});
