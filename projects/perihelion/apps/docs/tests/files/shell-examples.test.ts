import { assert, layer } from '@effect/vitest';
import { PRINT_TIMEOUT, type WrittenPage } from '@microeinhundert/docs/testing';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Equal, Function, Option, pipe, Predicate, Result, String } from 'effect';

import { commandLinesIn, type ExampleTabs, exampleTabsOf, includedExamples, outsideTabs, stageFilesIn } from '#tests/helpers/example-tabs.ts';
import { guides, requestOf, withoutQuestions } from '#tests/helpers/guide-requests.ts';
import { sentBy, type SentRequests, ShellRequests } from '#tests/helpers/shell-requests.ts';
import { outputMismatches, shownOutputsIn } from '#tests/helpers/shown-outputs.ts';

/**
 * Whether a command line goes over WebSocket, which the stand-in for the
 * stage does not answer: `watch` and any command with `--websocket`.
 */
const goesOverWebSocket = (commandLine: readonly string[]) => {
  return Array.head(commandLine).pipe(Option.contains('watch')) || Array.contains(commandLine, '--websocket');
};

/**
 * A made-up page whose shell tab tilts the Rail by 11°, where the request beside it tilts it by 10°.
 */
const MADE_UP_PAGE = unindent`
  <Tabs groupId="call" items={['JSON', 'Client', 'Shell']} persist>
  <Tab value="JSON">

  <include meta='title="PUT /remote/object/call"'>../../../../examples/requests/set-trusses.json</include>

  </Tab>
  <Tab value="Shell">

  \`\`\`sh
  npm run unreal:remote -- set-trusses --rail 3 --height 12 --tilt 11
  \`\`\`

  </Tab>
  </Tabs>
`;

/**
 * A made-up page whose blocks titled "Output" show, in this order: what its two command lines print, other words than
 * its command line prints, the output of a command line that goes over WebSocket, and an output after no command line.
 */
const MADE_UP_OUTPUTS = unindent`
  \`\`\`sh
  npm run unreal:remote -- set-view --view crane
  npm run unreal:remote -- release
  \`\`\`

  \`\`\`text title="Output"
  showing crane
  released every channel
  \`\`\`

  \`\`\`sh
  npm run unreal:remote -- release --channel fixtures
  \`\`\`

  \`\`\`text title="Output"
  released the Fixtures
  \`\`\`

  \`\`\`sh
  npm run unreal:remote -- next-act --websocket
  \`\`\`

  \`\`\`text title="Output"
  moved to the next Act
  \`\`\`

  The Stage goes on.

  \`\`\`text title="Output"
  showing crane
  \`\`\`
`;

/**
 * A command line that names a View the stage does not have.
 */
const REFUSED_LINE = ['set-view', '--view', 'balcony'];

/**
 * The command lines of a text that go over HTTP.
 */
const httpLinesIn = (text: string) => {
  return Array.filter(commandLinesIn(text), Predicate.not(goesOverWebSocket));
};

/**
 * The command lines every guide shows, and the made-up ones, that go over
 * HTTP, and the files the guides have the reader save in the stage's folder.
 */
const shownCommandLines = Effect.gen(function* () {
  const pages = yield* guides;

  const texts = [
    ...Array.map(pages, ({ text }) => {
      return text;
    }),
    MADE_UP_PAGE,
    MADE_UP_OUTPUTS,
  ];

  return {
    commandLines: [...Array.flatMap(texts, httpLinesIn), REFUSED_LINE],
    files: Array.flatMap(texts, stageFilesIn),
  };
});

/**
 * The bodies the command lines of a shell tab sent, in their order.
 */
const bodiesOf = (sent: readonly SentRequests[], commandLines: readonly (readonly string[])[]) => {
  return Array.flatMap(commandLines, (commandLine) => {
    return Option.match(sentBy(sent, commandLine), {
      onNone: Function.constant([]),
      onSome: ({ bodies }) => {
        return bodies;
      },
    });
  });
};

/**
 * The bodies a shell tab sent, without the questions the command line asks besides what it is told to send: the
 * version of the stage's API before its first command, and the state it reports from after one.
 */
const commandsOf = withoutQuestions(['GetApi', 'GetState']);

/**
 * Where a block's shell tab sends anything but the request of its JSON tab, as the page, the file, what it sent and
 * what the file holds; nothing for a block without both, or whose shell tab only says why it has no command.
 */
const shellMismatch = Effect.fnUntraced(function* (sent: readonly SentRequests[], tabs: ExampleTabs) {
  if (Option.isNone(tabs.json) || Array.isReadonlyArrayEmpty(tabs.commandLines)) {
    return Option.none();
  }

  const request = yield* requestOf(tabs.json.value);
  const bodies = commandsOf(bodiesOf(sent, tabs.commandLines), request);

  if (Equal.equals(bodies, [request])) {
    return Option.none();
  }

  return Option.some({
    file: tabs.json.value,
    page: tabs.page,
    sent: bodies,
    shown: request,
  });
});

/**
 * Every block of tabs of the given texts, each with its page.
 */
const tabsIn = (pages: readonly WrittenPage[]) => {
  return Array.flatMap(pages, ({ file, text }) => {
    return exampleTabsOf(file, text);
  });
};

/**
 * Whether an example is a request a guide shows in every form: JSON that is neither an answer, nor a WebSocket message,
 * nor a request the stage refuses, which a page shows as JSON alone with its answer.
 */
const isRequest = pipe(String.endsWith('.json'), Predicate.and(Predicate.not(String.startsWith('answers/'))), Predicate.and(Predicate.not(String.startsWith('refused/'))), Predicate.and(Predicate.not(String.startsWith('web-socket/'))));

/**
 * The page about how the JSON of a request is written, which shows that JSON alone and says why.
 */
const JSON_PAGE = 'content/docs/(guides)/remote-control/requests.mdx';

/**
 * What a guide lacks for every request it shows: a block of tabs, and in it a client program and a shell tab.
 */
const missingForms = (page: string, text: string): readonly string[] => {
  if (page === JSON_PAGE) {
    return [];
  }

  const loose = Array.filterMap(includedExamples(outsideTabs(text)), (file) => {
    if (!isRequest(file)) {
      return Result.failVoid;
    }

    return Result.succeed(`${page}: ${file} stands outside a block of tabs`);
  });

  const lacking = Array.flatMap(exampleTabsOf(page, text), ({ items, json }) => {
    return Array.map(Array.difference(['JSON', 'Client', 'Shell'], items), (item) => {
      return `${page}: ${Option.getOrElse(json, Function.constant('?'))} has no ${item} tab`;
    });
  });

  return [...loose, ...lacking];
};

layer(ShellRequests.layerFrom(shownCommandLines), {
  timeout: PRINT_TIMEOUT,
})('The shell examples of the guides', (it) => {
  it.effect('send the request of the JSON tab beside them, value for value', () => {
    return Effect.gen(function* () {
      const { sent } = yield* ShellRequests;
      const pages = yield* guides;
      const tabs = tabsIn(pages);

      const mismatches = yield* Effect.forEach(
        tabs,
        (block) => {
          return shellMismatch(sent, block);
        },
        {
          concurrency: 1,
        },
      );

      const compared = Array.filter(tabs, ({ commandLines, json }) => {
        return Option.isSome(json) && Array.isReadonlyArrayNonEmpty(commandLines);
      });

      assert.isAbove(compared.length, 30);
      assert.deepStrictEqual(Array.getSomes(mismatches), []);
    });
  });

  it.effect('would fail that check where a shell tab sends another value', () => {
    return Effect.gen(function* () {
      const { sent } = yield* ShellRequests;
      const tabs = exampleTabsOf('made-up.mdx', MADE_UP_PAGE);

      const mismatches = yield* Effect.forEach(
        tabs,
        (block) => {
          return shellMismatch(sent, block);
        },
        {
          concurrency: 1,
        },
      );

      const found = Array.getSomes(mismatches);

      assert.strictEqual(found.length, 1);
      assert.deepStrictEqual(
        Array.map(found, ({ sent: bodies }) => {
          return bodies.length;
        }),
        [1],
      );
    });
  });

  it.effect('print what the block titled "Output" after them shows', () => {
    return Effect.gen(function* () {
      const { sent } = yield* ShellRequests;
      const pages = yield* guides;

      const outputs = Array.flatMap(pages, ({ text }) => {
        return shownOutputsIn(text);
      });

      const mismatches = Array.flatMap(pages, ({ file, text }) => {
        return outputMismatches(sent, file, text);
      });

      assert.isAbove(outputs.length, 3);
      assert.deepStrictEqual(mismatches, []);
    });
  });

  it.effect('would fail that check where a page shows other words, or an output of no command line the test runs', () => {
    return Effect.gen(function* () {
      const { sent } = yield* ShellRequests;

      assert.deepStrictEqual(outputMismatches(sent, 'made-up.mdx', MADE_UP_OUTPUTS), [
        {
          page: 'made-up.mdx',
          printed: 'released fixtures',
          shown: 'released the Fixtures',
        },
        {
          page: 'made-up.mdx',
          printed: 'nothing this test can run',
          shown: 'moved to the next Act',
        },
        {
          page: 'made-up.mdx',
          printed: 'nothing this test can run',
          shown: 'showing crane',
        },
      ]);
    });
  });

  it.effect('run as they are written, every flag and value taken', () => {
    return Effect.gen(function* () {
      const { sent } = yield* ShellRequests;
      const pages = yield* guides;

      const runs = Array.flatMap(pages, ({ text }) => {
        return Array.getSomes(
          Array.map(httpLinesIn(text), (commandLine) => {
            return sentBy(sent, commandLine);
          }),
        );
      });

      const refused = Array.filter(runs, ({ exitCode }) => {
        return exitCode !== 0;
      });

      assert.isAbove(runs.length, 40);
      assert.deepStrictEqual(refused, []);
    });
  });

  it.effect('would fail that check where the command line is refused, which ends with 1 and says why on standard error alone', () => {
    return Effect.gen(function* () {
      const { sent } = yield* ShellRequests;
      const { bodies, errors, exitCode, output } = yield* Effect.fromOption(sentBy(sent, REFUSED_LINE));

      assert.deepStrictEqual(bodies, []);
      assert.strictEqual(exitCode, 1);
      assert.strictEqual(output, '');
      assert.include(errors, 'balcony');
    });
  });

  it.effect('show every request a guide shows beside its client program and its shell command', () => {
    return Effect.gen(function* () {
      const pages = yield* guides;

      const missing = Array.flatMap(pages, ({ file, text }) => {
        return missingForms(file, text);
      });

      assert.deepStrictEqual(missing, []);
    });
  });
});
