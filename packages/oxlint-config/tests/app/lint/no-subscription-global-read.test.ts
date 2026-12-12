import { noSubscriptionGlobalRead } from '#src/app/lint/no-subscription-global-read.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'globalRead',
};

/**
 * The imports the snippets build on.
 */
const IMPORTS = "import { Subscription } from '@effect/ui';\nimport { DateTime, Effect, Stream } from 'effect';\n";

ruleTester.run('house/no-subscription-global-read', noSubscriptionGlobalRead, {
  invalid: [
    {
      code: `${IMPORTS}const zone = Subscription.make('zone', Stream.make(DateTime.zoneMakeLocal()));`,
      errors: [ERROR],
      name: 'the local zone read in a stream',
    },
    {
      code: `${IMPORTS}const zone = Subscription.make('zone', [], () => Stream.make(Intl.DateTimeFormat().resolvedOptions().timeZone));`,
      errors: [ERROR],
      name: 'Intl in the build function',
    },
    {
      code: `${IMPORTS}const tick = Subscription.make('tick', [], () => Stream.make(Date.now()));`,
      errors: [ERROR],
      name: 'Date',
    },
    {
      code: `${IMPORTS}const tick = Subscription.make('tick', [], () => Stream.make(new Date()));`,
      errors: [ERROR],
      name: 'a new Date',
    },
    {
      code: `${IMPORTS}const online = Subscription.make('online', [], () => Stream.make(navigator.onLine));`,
      errors: [ERROR],
      name: 'navigator',
    },
    {
      code: `${IMPORTS}const size = Subscription.make('size', [], () => Stream.make(window.innerWidth));`,
      errors: [ERROR],
      name: 'window',
    },
    {
      code: `${IMPORTS}const host = Subscription.make('host', [], () => Stream.make(globalThis.location));`,
      errors: [ERROR],
      name: 'globalThis',
    },
    {
      code: "import { Subscription as Feed } from '@effect/ui';\nconst tick = Feed.make('tick', [], () => Stream.make(Date.now()));",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: `${IMPORTS}const both = Subscription.make('both', [], () => Stream.make(Date.now(), navigator.onLine));`,
      errors: [ERROR, ERROR],
      name: 'two reads, two reports',
    },
  ],
  valid: [
    `${IMPORTS}const zone = Subscription.make('zone', Stream.fromEffect(Effect.map(DateTime.CurrentTimeZone, resolved)));`,
    `${IMPORTS}const tick = Subscription.make('tick', [], () => Stream.make(1));`,
    `${IMPORTS}const now = Date.now();`,
    `${IMPORTS}const zone = DateTime.zoneMakeLocal();`,
    `${IMPORTS}const tick = Subscription.make('tick', [], () => Stream.make(clock.Date));`,
    `${IMPORTS}const tick = Subscription.make('tick', [], () => Stream.make({ Date: 1 }));`,
    "const tick = Subscription.make('tick', [], () => Stream.make(Date.now()));",
    "import { Subscription } from 'other';\nconst tick = Subscription.make('tick', [], () => Stream.make(Date.now()));",
    `${IMPORTS}const tick = Subscription.make('tick', [], (Date) => Stream.make(Date.now()));`,
  ],
});
