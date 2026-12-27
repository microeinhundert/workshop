import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Cause, Effect, ErrorReporter, FileSystem, Layer, Option, type Redacted, Stream, String } from 'effect';

import { thisMachine } from '#src/features/reports/api/this-machine.ts';
import { consentedReportsLayer } from '#src/features/reports/lib/consented-reports.ts';
import { sentryReportServiceLayer } from '#src/features/reports/lib/sentry-report-service.ts';
import { MOST_PAGE_FAULTS } from '#src/features/reports/model/page-fault.ts';
import { Reports } from '#src/features/reports/model/reports.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { countIn, recordedSentry, SENTRY_ADDRESS } from '#tests/helpers/recorded-sentry.ts';

/**
 * Lets a Launcher do something that reports in the folder, and closes it: gives what it did, and what was sent.
 */
const reportedIn = Effect.fnUntraced(function* <Value, Failure>(folder: string, effect: Effect.Effect<Value, Failure, Reports>, address: Option.Option<Redacted.Redacted> = SENTRY_ADDRESS) {
  const { clientLayer, sent } = yield* recordedSentry;

  const reportsLayer = consentedReportsLayer(
    sentryReportServiceLayer({
      address,
      environment: 'production',
      names: thisMachine,
      version: '0.1.0',
    }),
  );

  const value = yield* effect.pipe(provideBuilt(Layer.provide(reportsLayer, [clientLayer, Layer.succeed(LauncherFolder, folder)])));

  return {
    sent: yield* sent,
    value,
  };
});

/**
 * What the Launcher knows of the person's choice.
 */
const chosen = Reports.use(({ changes }) => {
  return Effect.flatMap(Stream.runHead(changes), Effect.fromOption);
});

/**
 * Chooses whether reports are sent.
 */
const choose = (areSent: boolean) => {
  return Reports.use((reports) => {
    return reports.choose(areSent);
  });
};

/**
 * Goes wrong in every way a Launcher does: a crash, a log and a trace, each with the word.
 */
const goneWrong = Effect.fnUntraced(function* (word: string) {
  yield* ErrorReporter.report(Cause.die(new Error(`crash ${word}`)));
  yield* Effect.logWarning('lamp_burst').pipe(Effect.annotateLogs('word', `log ${word}`));
  yield* Effect.void.pipe(Effect.withSpan(`trace ${word}`));
});

layer(NodeServices.layer)('sentryReportsLayer', (it) => {
  it.effect('sends nothing, and asks, until the person has chosen', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const { sent, value } = yield* reportedIn(folder, Effect.andThen(goneWrong('unasked'), chosen));

      assert.strictEqual(value, 'unasked');
      assert.strictEqual(sent, '');
    });
  });

  it.effect('sends what happens after a yes, and nothing of what was before', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const { sent, value } = yield* reportedIn(
        folder,
        Effect.gen(function* () {
          yield* goneWrong('before');
          yield* choose(true);
          yield* goneWrong('after');

          return yield* chosen;
        }),
      );

      assert.strictEqual(value, 'agreed');
      assert.notInclude(sent, 'before');
      Array.forEach(['crash after', 'log after', 'trace after', '"environment":"production"', '"release":"perihelion-launcher@0.1.0"'], (text) => {
        assert.include(sent, text);
      });
    });
  });

  it.effect('says of each error, log and trace that it is the Launcher’s, since the Stage reports to the same place', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const { sent } = yield* reportedIn(folder, Effect.andThen(choose(true), goneWrong('told')));

      assert.strictEqual(countIn(sent, '"tags":{"app":"launcher"}'), 2);
      assert.strictEqual(countIn(sent, '"app":{"type":"string","value":"launcher"}'), countIn(sent, '"body":'));
      assert.isAbove(countIn(sent, '"body":'), 0);
    });
  });

  it.effect('throws away what was collected at a no, and sends nothing after it', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const { sent, value } = yield* reportedIn(
        folder,
        Effect.gen(function* () {
          yield* choose(true);
          yield* goneWrong('between');
          yield* choose(false);
          yield* goneWrong('after');

          return yield* chosen;
        }),
      );

      assert.strictEqual(value, 'declined');
      assert.notInclude(sent, 'log between');
      assert.notInclude(sent, 'after');
    });
  });

  it.effect.each([
    {
      areSent: true,
      state: 'agreed',
    },
    {
      areSent: false,
      state: 'declined',
    },
  ])('keeps the choice "$state" for the next start', ({ areSent, state }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      yield* reportedIn(`${folder}/Perihelion`, choose(areSent));

      const { sent, value } = yield* reportedIn(`${folder}/Perihelion`, Effect.andThen(goneWrong('again'), chosen));

      assert.strictEqual(value, state);
      assert.strictEqual(String.includes(sent, 'crash again'), areSent);
    });
  });

  it.effect.each([
    {
      text: 'yes',
    },
    {
      text: '{"areSent":"true"}',
    },
    {
      text: '',
    },
  ])('asks again where the file holds "$text"', ({ text }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'reports.json': text,
      });

      const { sent, value } = yield* reportedIn(folder, Effect.andThen(goneWrong('unasked'), chosen));

      assert.strictEqual(value, 'unasked');
      assert.strictEqual(sent, '');
    });
  });

  it.effect('sends nothing where a yes cannot be kept', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const file = yield* fileSystem.makeTempFileScoped();

      const { sent, value } = yield* reportedIn(
        `${file}/Perihelion`,
        Effect.gen(function* () {
          const failure = yield* Effect.flip(choose(true));

          yield* goneWrong('after');

          return failure._tag;
        }),
      );

      assert.strictEqual(value, 'ChoiceNotKept');
      assert.strictEqual(sent, '');
    });
  });

  it.effect('holds a no that can neither be kept nor the yes before it forgotten, and says so until it is kept', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory();

      const { sent, value } = yield* reportedIn(
        folder,
        Effect.gen(function* () {
          yield* choose(true);
          // What a file cannot take the place of.
          yield* fileSystem.remove(`${folder}/reports.json`);
          yield* fileSystem.makeDirectory(`${folder}/reports.json/kept`, {
            recursive: true,
          });

          const failure = yield* Effect.flip(choose(false));
          const unkept = yield* chosen;

          yield* goneWrong('after');
          yield* fileSystem.remove(`${folder}/reports.json`, {
            recursive: true,
          });
          yield* choose(false);

          return [failure._tag, unkept, yield* chosen];
        }),
      );

      const next = yield* reportedIn(folder, chosen);

      assert.deepStrictEqual(value, ['ChoiceNotKept', 'declinedUnkept', 'declined']);
      assert.strictEqual(next.value, 'declined');
      assert.notInclude(sent, 'after');
    });
  });

  it.effect('has nothing to ask in a build without an address', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory();
      const { sent, value } = yield* reportedIn(folder, choose(true).pipe(Effect.andThen(goneWrong('after')), Effect.andThen(chosen)), Option.none());
      const isKept = yield* fileSystem.exists(`${folder}/reports.json`);

      assert.strictEqual(value, 'unavailable');
      assert.strictEqual(sent, '');
      assert.isFalse(isKept);
    });
  });

  it.effect('sends neither the home folder nor the name of the machine, and no name of a server', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const { home, machine } = yield* thisMachine;
      const secret = `${home}/show.json on ${machine}`;
      const { sent } = yield* reportedIn(folder, Effect.andThen(choose(true), goneWrong(secret)));

      assert.include(sent, 'crash ~/show.json on [machine]');
      assert.notInclude(sent, home);
      assert.notInclude(sent, machine);
      assert.notInclude(sent, 'server_name');
    });
  });

  it.effect('reports an error of the page with its frames, up to a number of them', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const fault = Reports.use(({ reportPageFault }) => {
        return reportPageFault({
          message: 'no such lamp',
          name: 'TypeError',
          stack: 'TypeError: no such lamp\n    at glow (launcher://app/assets/page.js:3:14)',
        });
      });

      const { sent } = yield* reportedIn(
        folder,
        Effect.andThen(
          choose(true),
          Effect.replicateEffect(fault, MOST_PAGE_FAULTS + 1, {
            concurrency: 1,
          }),
        ),
      );

      assert.strictEqual(countIn(sent, '"type":"TypeError"'), MOST_PAGE_FAULTS);
      assert.include(sent, '"filename":"launcher://app/assets/page.js"');
      assert.include(sent, 'launcher_page_failed');
    });
  });
});
