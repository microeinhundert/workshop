import { assert, layer } from '@effect/vitest';
import { INSTALL_PLATFORM } from '@microeinhundert/updates/testing';
import { Array, Duration, Effect, FileSystem, Option, Schedule, Schema, String } from 'effect';
import type { Page } from 'playwright';

import manifest from '#package.json' with { type: 'json' };
import { thisMachine } from '#src/features/reports/api/this-machine.ts';
import { ConsentIdSchema } from '#src/features/reports/model/reports-standing.ts';
import { electronPath } from '#tests/helpers/electron.ts';
import { breakInPage, crashPageInElectron, sendInPage } from '#tests/helpers/in-electron.ts';
import { pressed, quit, screenShown } from '#tests/helpers/opened-launcher.ts';
import { readyToOpen } from '#tests/helpers/ready-launcher.ts';
import { countIn, tracesIn } from '#tests/helpers/recorded-sentry.ts';
import { sentryServer } from '#tests/helpers/sentry-server.ts';

/**
 * The folder of the Launcher that has a command that dies.
 */
const REPORTED = 'tests/reported';

/**
 * How long the build, Electron's starts, the whole run and its end may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * How long the reports may take to arrive: logs wait a few seconds for company.
 */
const ARRIVAL = Duration.seconds(30);

/**
 * Reads the id of the yes that was kept.
 */
const decodeConsent = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      consentId: ConsentIdSchema,
    }),
  ),
);

/**
 * Waits until a text that grows holds each of the words.
 */
const holdsAll = <Failure, Requirements>(text: Effect.Effect<string, Failure, Requirements>, words: readonly string[]) => {
  return text.pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(100)),
      until: (held) => {
        return Array.every(words, (word) => {
          return String.includes(held, word);
        });
      },
    }),
    Effect.timeout(ARRIVAL),
  );
};

/**
 * Sends a form from the page: gives the status of the answer.
 */
const sent = (page: Page, path: string, fields: { readonly [Name in string]: string } = {}) => {
  return Effect.promise(() => {
    return page.evaluate(sendInPage, {
      fields,
      path,
    });
  });
};

/**
 * Lets the page break, with the message.
 */
const broken = (page: Page, message: string) => {
  return Effect.promise(() => {
    return page.evaluate(breakInPage, message);
  });
};

/**
 * A Launcher whose build reports to a stand-in for Sentry, and whose command that dies names this machine.
 */
const reporting = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const { address, sent: envelopes } = yield* sentryServer;
  const names = yield* thisMachine;
  const { folder, open, ...stage } = yield* readyToOpen(REPORTED);

  return {
    ...stage,
    address,
    consent: Effect.flatMap(fileSystem.readFileString(`${folder}/reports.json`), decodeConsent),
    envelopes,
    folder,
    log: fileSystem.readFileString(`${folder}/launcher.log`),
    names,
    open: open({
      PERIHELION_SENTRY_DSN: address,
      REPORTED_DEFECT: `no lamp in ${names.home}/Shows/first.json of ${names.user} on ${names.machine}`,
      SENTRY_RELEASE: 'shell@1',
    }),
  };
});

// The live clock, so that a build or a program that hangs is ended.
layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('the reports of the whole Launcher in Electron', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'are sent from a yes to a no alone, and name neither this machine nor its person',
    () => {
      return Effect.gen(function* () {
        const { address, consent, envelopes, log, names, open, pid, reportVariables } = yield* reporting;
        const { application, page } = yield* open;

        yield* screenShown(page, 'Tell us what goes wrong?');

        const crashed = yield* sent(page, '/install/retry');

        yield* broken(page, 'a lamp before the yes');
        yield* holdsAll(log, ['no lamp in', 'a lamp before the yes']);

        const beforeYes = yield* envelopes;

        assert.strictEqual(crashed, 500);
        assert.strictEqual(beforeYes, '');

        const agreed = yield* sent(page, '/reports/choice', {
          areSent: 'true',
        });

        assert.strictEqual(agreed, 200);

        yield* sent(page, '/install/retry');
        yield* broken(page, 'a lamp after the yes');
        yield* pressed(page, 'Start the Stage');
        yield* screenShown(page, 'This Show has flashing lights');

        const reported = yield* holdsAll(envelopes, ['no lamp in', 'a lamp after the yes', '"transaction":"stage.start"', '"body":"launcher_page_failed"']);
        const stagePid = yield* pid;
        const variables = yield* reportVariables;
        const { consentId } = yield* consent;

        assert.isAbove(stagePid, 0);
        assert.strictEqual(countIn(reported, '"type":"event"'), 2);
        assert.include(reported, 'no lamp in ~/Shows/first.json of [user] on [machine]');
        assert.include(reported, `"release":"perihelion-launcher@${manifest.version}"`);
        assert.notInclude(reported, 'before the yes');
        assert.notInclude(reported, names.home);
        assert.notInclude(reported, names.machine);
        assert.notInclude(reported, names.user);
        assert.deepStrictEqual(tracesIn(reported), ['stage.start']);
        assert.include(variables, `SENTRY_DSN=${address}`);
        assert.include(variables, 'SENTRY_ENVIRONMENT=development');
        assert.include(variables, 'SENTRY_RELEASE=perihelion-stage@1.0.0');
        assert.include(variables, `SENTRY_CONSENT=${consentId}`);
        assert.notInclude(reported, consentId);

        yield* sent(page, '/reports/choice', {
          areSent: 'false',
        });

        const atNo = yield* envelopes;

        yield* sent(page, '/install/retry');
        yield* broken(page, 'a lamp after the no');
        yield* holdsAll(log, ['a lamp after the no']);

        const exitCode = yield* quit(application);
        const atEnd = yield* envelopes;

        assert.strictEqual(exitCode, 0);
        assert.strictEqual(atEnd, atNo);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'begin with the opening where the person agreed before, and hold the crash of the page',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const { envelopes, folder, open } = yield* reporting;

        yield* fileSystem.makeDirectory(folder, {
          recursive: true,
        });
        yield* fileSystem.writeFileString(`${folder}/reports.json`, '{"areSent":true}');

        const { application, page } = yield* open;

        yield* screenShown(page, 'The Stage is ready');
        yield* Effect.promise(() => {
          return application.evaluate(crashPageInElectron);
        });

        const reported = yield* holdsAll(envelopes, ['The process page ended', '"transaction":"launcher.open"', '"transaction":"stage.install"']);

        assert.strictEqual(countIn(reported, '"type":"event"'), 1);
        assert.notInclude(reported, 'http.client');

        const exitCode = yield* quit(application);

        assert.strictEqual(exitCode, 0);
      });
    },
    RUN_TIMEOUT,
  );
});
