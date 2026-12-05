import { assert, describe, it } from '@effect/vitest';

import { noSharedConsoleReads } from '#src/app/lint/no-shared-console-reads.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each read of a shared test console reports.
 */
const SHARED_READ = {
  messageId: 'sharedConsoleRead',
};

/**
 * The diagnostic of a read in a block whose tests also run concurrently, where `printedBy` cannot separate them.
 */
const CONCURRENT_READ = {
  messageId: 'concurrentConsoleRead',
};

ruleTester.run('house/no-shared-console-reads', noSharedConsoleReads, {
  invalid: [
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer, { concurrent: true })('prints', (it) => { it.effect('prints', () => TestConsole.logLines); });",
      errors: [CONCURRENT_READ],
      name: 'a read in a concurrent block that shares its console',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer, { buildPerTest: false, concurrent: true })('prints', (it) => { it.effect('prints', () => TestConsole.logLines); });",
      errors: [CONCURRENT_READ],
      name: 'a concurrent block that passes buildPerTest: false',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer)('prints', (it) => { it.effect('prints', () => Effect.gen(function* () { const lines = yield* TestConsole.logLines; })); });",
      errors: [SHARED_READ],
      name: 'a read in a block without options',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer, { excludeTestServices: true })('prints', (it) => { it.effect('prints', () => TestConsole.errorLines); });",
      errors: [SHARED_READ],
      name: 'a read of the error lines in a block whose options leave out buildPerTest',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer, { buildPerTest: false })('prints', (it) => { it.effect('prints', () => TestConsole.logLines); });",
      errors: [SHARED_READ],
      name: 'a block that passes buildPerTest: false',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole as Console } from 'effect/testing'; layer(TestLayer)((it) => { it.effect('prints', () => Console.logLines); });",
      errors: [SHARED_READ],
      name: 'an aliased import in a block without a name',
    },
    {
      code: "import { layer } from '@effect/vitest'; import * as Testing from 'effect/testing'; layer(TestLayer)('prints', (it) => { it.layer(OtherLayer)('nested', (nested) => { nested.effect('prints', () => Testing.TestConsole.logLines); }); });",
      errors: [SHARED_READ],
      name: 'a read in a nested block where no block builds per test',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer)('prints', (it) => { it.layer(OtherLayer, { buildPerTest: true })('nested', (nested) => { nested.effect('prints', () => TestConsole.logLines); }); });",
      errors: [SHARED_READ],
      name: 'a nested block that builds per test inside a shared one, whose test console it shares',
    },
  ],
  valid: [
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer, { buildPerTest: true, concurrent: true })('prints', (it) => { it.effect('prints', () => TestConsole.logLines); });",
      name: 'a concurrent block that builds per test, where each test has a console of its own',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer, { buildPerTest: true })('prints', (it) => { it.effect('prints', () => TestConsole.logLines); });",
      name: 'a block that builds per test',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer, { buildPerTest: true })('prints', (it) => { it.layer(OtherLayer)('nested', (nested) => { nested.effect('prints', () => TestConsole.logLines); }); });",
      name: 'a block nested in one that builds per test, which builds per test too',
    },
    {
      code: "import { it } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; it.effect('prints', () => TestConsole.logLines);",
      name: 'a top-level it.effect, which gets a test console of its own',
    },
    {
      code: "import { TestConsole } from 'effect/testing'; const printed = Effect.map(TestConsole.logLines, Array.map(String));",
      name: 'a helper outside any block',
    },
    {
      code: "import { layer } from '@effect/vitest'; import { TestConsole } from 'effect/testing'; layer(TestLayer)('prints', (it) => { it.effect('prints', () => TestConsole.layer); });",
      name: 'a member of the test console other than its lines',
    },
  ],
});

describe('house/no-shared-console-reads messages', () => {
  it('names buildPerTest as the one remedy of a concurrent block, and says printedBy needs cases that run in sequence', () => {
    const message = messageOf(noSharedConsoleReads, 'concurrentConsoleRead');

    assert.include(message, '`{ buildPerTest: true }`');
    assert.include(message, '`printedBy` cannot tell');
  });
});
