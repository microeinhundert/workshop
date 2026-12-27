import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failingFileSystem, temporaryDirectory } from '@microeinhundert/test-kit';
import { Cause, Effect, ErrorReporter, Exit, FileSystem, Ref } from 'effect';

import { Reports } from '#src/features/reports/model/reports.ts';
import { choose, chosen, reportedIn } from '#tests/helpers/reporting-reports.ts';

/**
 * What a yes is told from another by: hexadecimal digits in groups, which name a folder of the Stage's safely.
 */
const CONSENT = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;

/**
 * The yes a Stage is told it runs under, none where it may not report.
 */
const consentOfStage = Effect.map(
  Reports.use(({ stageVariables }) => {
    return stageVariables('1.4.0');
  }),
  ({ SENTRY_CONSENT = 'none' }) => {
    return SENTRY_CONSENT;
  },
);

/**
 * Chooses whether reports are sent, and gives the yes a Stage is told of after that.
 */
const consentAfter = (areSent: boolean) => {
  return Effect.andThen(choose(areSent), consentOfStage);
};

/**
 * Makes the listing of a folder fail as a disk with an error does, while `fails` says so.
 */
const withFailingLists = (fails: Effect.Effect<boolean>) => {
  return Effect.updateService(FileSystem.FileSystem, (fileSystem) => {
    return FileSystem.FileSystem.of({
      ...fileSystem,
      readDirectory: (path, options) => {
        return Effect.flatMap(fails, (isFailing) => {
          if (isFailing) {
            return failingFileSystem('readDirectory', 'Unknown').readDirectory(path);
          }

          return fileSystem.readDirectory(path, options);
        });
      },
    });
  });
};

layer(NodeServices.layer)('the yes a Stage reports under', (it) => {
  it.effect('is another one after each no, and the same for as long as it holds', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const { value } = yield* reportedIn(
        folder,
        Effect.all([consentAfter(true), consentAfter(true), consentAfter(false), consentAfter(true)], {
          concurrency: 1,
        }),
      );

      const [first, again, declined, second] = value;
      const next = yield* reportedIn(folder, consentOfStage);

      assert.match(first, CONSENT);
      assert.match(second, CONSENT);
      assert.strictEqual(again, first);
      assert.strictEqual(declined, 'none');
      assert.notStrictEqual(second, first);
      assert.strictEqual(next.value, second);
    });
  });

  it.effect('is another one where the no before it was given in an earlier run', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const first = yield* reportedIn(folder, consentAfter(true));

      yield* reportedIn(folder, choose(false));

      const second = yield* reportedIn(folder, consentAfter(true));

      assert.match(second.value, CONSENT);
      assert.notStrictEqual(second.value, first.value);
    });
  });

  it.effect('is given to a yes that was kept without one, which stays a yes', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'reports.json': '{"areSent":true}',
      });

      const { value } = yield* reportedIn(
        folder,
        Effect.all([chosen, consentOfStage], {
          concurrency: 1,
        }),
      );

      const next = yield* reportedIn(folder, consentOfStage);
      const [state, consent] = value;

      assert.strictEqual(state, 'agreed');
      assert.match(consent, CONSENT);
      assert.strictEqual(next.value, consent);
    });
  });

  it.effect('is given to such a yes for one run where it cannot be written down', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const folder = yield* temporaryDirectory({
        'reports.json': '{"areSent":true}',
      });

      yield* Effect.acquireRelease(fileSystem.chmod(folder, 0o500), () => {
        return Effect.orDie(fileSystem.chmod(folder, 0o700));
      });

      const { value } = yield* reportedIn(
        folder,
        Effect.all([chosen, consentOfStage, consentOfStage], {
          concurrency: 1,
        }),
      );

      const [state, consent, again] = value;
      const kept = yield* fileSystem.readFileString(`${folder}/reports.json`);

      assert.strictEqual(state, 'agreed');
      assert.match(consent, CONSENT);
      assert.strictEqual(again, consent);
      assert.strictEqual(kept, '{"areSent":true}');
    });
  });

  it.effect('is in no report', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const { sent, value } = yield* reportedIn(folder, Effect.tap(consentAfter(true), ErrorReporter.report(Cause.die(new Error('a lamp burst')))));

      assert.match(value, CONSENT);
      assert.include(sent, 'a lamp burst');
      assert.notInclude(sent, value);
    });
  });

  it.effect.each([
    {
      text: '{"areSent":true,"consentId":"../Logs"}',
    },
    {
      text: '{"areSent":true,"consentId":""}',
    },
  ])('is asked for again where the file holds "$text"', ({ text }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'reports.json': text,
      });

      const { value } = yield* reportedIn(
        folder,
        Effect.all([chosen, consentOfStage], {
          concurrency: 1,
        }),
      );

      assert.deepStrictEqual(value, ['unasked', 'none']);
    });
  });

  it.effect('is there for a yes without an id though the disk fails as it is written down', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'reports.json': '{"areSent":true}',
      });

      const { value } = yield* reportedIn(folder, consentOfStage).pipe(withFailingLists(Effect.succeed(true)));

      assert.match(value, CONSENT);
    });
  });

  it.effect('says that a no is not kept where the disk fails as it is', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const failsNow = yield* Ref.make(false);

      const { value } = yield* reportedIn(
        folder,
        Effect.gen(function* () {
          yield* choose(true);
          yield* Ref.set(failsNow, true);

          const answer = yield* Effect.exit(choose(false));

          return {
            answer,
            state: yield* chosen,
          };
        }),
      ).pipe(withFailingLists(Ref.get(failsNow)));

      assert.isTrue(Exit.hasDies(value.answer));
      assert.strictEqual(value.state, 'declinedUnkept');
    });
  });
});
