import { assert, layer } from '@effect/vitest';
import { Array, Deferred, Effect, Exit, Number, Ref } from 'effect';

import { refusalText } from '#tests/helpers/approval-scenario.ts';
import { attach, attachedNames, HANDMADE_NAME, handmadeProject, startedRuns, TWO_HANDMADE_CONFIG, TWO_HANDMADE_RELEASED, waitingProject } from '#tests/helpers/attach-scenario.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import type { FakeWorld } from '#tests/helpers/fake-world.ts';
import { shownFiles } from '#tests/helpers/files-run.ts';
import { meetingPoint } from '#tests/helpers/meeting-point.ts';
import { workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import type { PortOverrides } from '#tests/helpers/world-services.ts';

/**
 * How often `attach` of two files reads the version's GitHub Releases: for its checks, before each upload, and to see
 * whether the version is complete.
 */
const ATTACH_READS = 4;

/**
 * A GitHub that holds the given read of a version's releases back while something else happens: what a case lets happen
 * meanwhile ({@link meanwhile}) starts once the read is reached and ends before it is answered.
 */
const heldRead = Effect.fnUntraced(function* (world: FakeWorld, held: number) {
  const reads = yield* Ref.make(0);
  const reached = yield* Deferred.make<void>();
  const over = yield* Deferred.make<void>();

  const overrides: PortOverrides = {
    github: {
      releases: Effect.fnUntraced(function* (tag: string) {
        const read = yield* Ref.updateAndGet(reads, Number.increment);

        if (read === held) {
          yield* Deferred.succeed(reached, undefined);
          yield* Deferred.await(over);
        }

        return yield* fakeGitHub(world).releases(tag);
      }),
    },
  };

  return {
    /**
     * Runs an effect while the read is held back.
     */
    meanwhile: <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
      return Deferred.await(reached).pipe(Effect.andThen(effect), Effect.ensuring(Deferred.succeed(over, undefined)));
    },
    overrides,
  };
});

layer(SCENARIO_SERVICES)('Attaching while others work on the version', (it) => {
  it.effect('leaves one file of each name where two people attach at once', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);
      const other = yield* handmadeProject(TWO_HANDMADE_CONFIG);
      const meeting = yield* meetingPoint(2);

      /**
       * A person with a checkout of their own. Both read a draft without the files before either uploads the first, so
       * GitHub refuses the second one's name.
       */
      const person = Effect.fnUntraced(function* (checkout: string) {
        const uploads = yield* Ref.make(0);

        return yield* attach({
          configFile: checkout,
          overrides: {
            github: {
              uploadAsset: Effect.fnUntraced(function* (...upload) {
                const count = yield* Ref.updateAndGet(uploads, Number.increment);

                if (count === 1) {
                  yield* meeting.meet;
                }

                return yield* fakeGitHub(world).uploadAsset(...upload);
              }),
            },
          },
          world,
        });
      });

      const exits = yield* Effect.all([person(configFile), person(other.configFile)], {
        concurrency: 'unbounded',
      });

      const names = yield* attachedNames(world);
      const runs = yield* startedRuns(world, configFile);
      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(Array.map(exits, refusalText), ['', '']);
      assert.deepStrictEqual(names, [HANDMADE_NAME, 'manual.pdf']);
      assert.isTrue(Array.every(runs, Exit.isSuccess));
      assert.deepStrictEqual(shown, TWO_HANDMADE_RELEASED);
    });
  });

  it.effect.each(Array.range(1, ATTACH_READS))('has the version published whatever a run of the workflow does before it reads the draft for the %i. time', (read) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);
      const { meanwhile, overrides } = yield* heldRead(world, read);

      const [person, run] = yield* Effect.all(
        [
          attach({
            configFile,
            overrides,
            world,
          }),
          meanwhile(workflowRun(world, configFile, 'run-2')),
        ],
        {
          concurrency: 'unbounded',
        },
      );

      yield* startedRuns(world, configFile);

      const shown = yield* shownFiles(world);
      assert.strictEqual(refusalText(person), '');
      assert.deepStrictEqual([Exit.isSuccess(person), Exit.isSuccess(run)], [true, true]);
      assert.deepStrictEqual(shown, TWO_HANDMADE_RELEASED);
    });
  });

  it.effect.each(Array.range(2, ATTACH_READS))('starts no run where another person’s released the version before it reads the draft for the %i. time', (read) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);
      const other = yield* handmadeProject(TWO_HANDMADE_CONFIG);
      const { meanwhile, overrides } = yield* heldRead(world, read);

      const otherPerson = attach({
        configFile: other.configFile,
        world,
      }).pipe(Effect.andThen(startedRuns(world, configFile)));

      const [person] = yield* Effect.all(
        [
          attach({
            configFile,
            overrides,
            world,
          }),
          meanwhile(otherPerson),
        ],
        {
          concurrency: 'unbounded',
        },
      );

      const { dispatches } = yield* Ref.get(world.state);
      const shown = yield* shownFiles(world);
      assert.strictEqual(refusalText(person), '');
      assert.isTrue(Exit.isSuccess(person));
      assert.lengthOf(dispatches, 1);
      assert.deepStrictEqual(shown, TWO_HANDMADE_RELEASED);
    });
  });
});
