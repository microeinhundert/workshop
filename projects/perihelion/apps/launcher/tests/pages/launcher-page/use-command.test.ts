// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Array, Deferred, Effect, MutableRef, Option } from 'effect';
import { createElement, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { type ActionFunctionArgs, createRoutesStub } from 'react-router';

import { type CommandForm, commandOutcome, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { type CommandSender, useCommand } from '#src/pages/launcher-page/use-command.ts';

/**
 * What asks the Stage to skip its Opening.
 */
const SKIP: CommandForm = {
  fields: {},
  path: '/show/skip-opening',
};

/**
 * What asks the Stage to pause its Show.
 */
const PAUSE = transportForm({
  isPlaying: false,
});

/**
 * A command that reached the Launcher: where it went, and what tells whether the page has given it up.
 */
interface Arrived {
  readonly path: string;
  readonly signal: AbortSignal;
}

/**
 * Notes each command that arrives, and answers the first once this has happened, and every other at once.
 */
const answering = (arrived: MutableRef.MutableRef<readonly Arrived[]>, answered: Deferred.Deferred<void>) => {
  return ({ params: { command }, request: { signal } }: ActionFunctionArgs) => {
    const isFirst = Array.isReadonlyArrayEmpty(MutableRef.get(arrived));

    MutableRef.update(
      arrived,
      Array.append({
        path: `/show/${command}`,
        signal,
      }),
    );

    return Effect.runPromise(commandOutcome(isFirst ? Deferred.await(answered) : Effect.void));
  };
};

/**
 * Mounts a page with one place that sends commands, for as long as the test runs: the first command is answered once
 * the test says so, and every other at once. Gives what sends one, what has arrived, and what answers the first.
 */
const mounted = Effect.gen(function* () {
  const arrived = MutableRef.make<readonly Arrived[]>([]);
  const latest = MutableRef.make(Option.none<CommandSender>());
  const answered = yield* Deferred.make<void>();

  /**
   * A page that sends commands, and shows nothing of them.
   */
  const Sending = (): null => {
    const sender = useCommand(['poster']).from('poster');

    useLayoutEffect(() => {
      MutableRef.set(latest, Option.some(sender));
    });

    return null;
  };

  const root = yield* Effect.acquireRelease(
    Effect.sync(() => {
      return createRoot(document.createElement('div'));
    }),
    (page) => {
      return Effect.sync(() => {
        page.unmount();
      });
    },
  );

  flushSync(() => {
    root.render(
      createElement(
        createRoutesStub([
          {
            Component: Sending,
            path: '/',
          },
          {
            action: answering(arrived, answered),
            path: '/show/:command',
          },
        ]),
      ),
    );
  });

  return {
    answer: Deferred.succeed(answered, undefined),
    arrived: () => {
      return Array.map(MutableRef.get(arrived), ({ path, signal }) => {
        return {
          isGivenUp: signal.aborted,
          path,
        };
      });
    },
    send: (...command: Parameters<CommandSender['send']>) => {
      return Option.getOrThrow(MutableRef.get(latest)).send(...command);
    },
  };
});

describe('useCommand', () => {
  it.effect('lets a command on its way be answered before the next one goes', () => {
    return Effect.gen(function* () {
      const { answer, arrived, send } = yield* mounted;
      const skipped = send(SKIP);
      const paused = send(PAUSE);

      assert.strictEqual(Array.length(arrived()), 1);

      yield* answer;
      yield* Effect.promise(() => {
        return Promise.all([skipped, paused]);
      });

      assert.deepStrictEqual(arrived(), [
        {
          isGivenUp: false,
          path: SKIP.path,
        },
        {
          isGivenUp: false,
          path: PAUSE.path,
        },
      ]);
    });
  });

  it.effect('leaves out a command that is no longer wanted as its turn comes', () => {
    return Effect.gen(function* () {
      const { answer, arrived, send } = yield* mounted;
      const isWanted = MutableRef.make(true);
      const skipped = send(SKIP);

      const paused = send(PAUSE, () => {
        return MutableRef.get(isWanted);
      });

      MutableRef.set(isWanted, false);

      yield* answer;
      yield* Effect.promise(() => {
        return Promise.all([skipped, paused]);
      });

      assert.deepStrictEqual(arrived(), [
        {
          isGivenUp: false,
          path: SKIP.path,
        },
      ]);
    });
  });
});
