import { assert, describe, it } from '@effect/vitest';
import type { WireArguments } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect, Ref } from 'effect';
import { HttpClient } from 'effect/http';

import { buildScenario } from '#src/features/scenarios/lib/scenario-builders.ts';
import type { ScenarioStudio } from '#src/features/scenarios/model/scenario-studio.ts';

/**
 * The generation the fake Site prepares and submits.
 */
const GENERATION = {
  ref: {
    draftId: 'draft-1',
    requestId: 'request-1',
  },
};

/**
 * One call the builders made on the fake Site: what they called, and the arguments of a tool.
 */
interface StudioCall {
  readonly args?: WireArguments;
  readonly call: string;
}

/**
 * A fake seeded Site: `studio` records every call the builders make on it, and `calls` reads them.
 */
const recordingStudio = Effect.gen(function* () {
  const received = yield* Ref.make<readonly StudioCall[]>([]);

  /**
   * Records one call.
   */
  const record = (call: StudioCall) => {
    return Ref.update(received, Array.append(call));
  };

  /**
   * Records a call without arguments.
   */
  const called = (call: string) => {
    return record({
      call,
    });
  };

  const studio: ScenarioStudio = {
    completed: called('completed'),
    connect: called('connect'),
    prepared: Effect.as(called('prepared'), GENERATION),
    selectBflBehaviour: (behaviour) => {
      return called(`bfl ${behaviour}`);
    },
    submitted: Effect.as(called('submitted'), GENERATION),
    tool: (name, args) => {
      return record({
        args: args ?? {},
        call: name,
      });
    },
  };

  return {
    calls: Ref.get(received),
    studio,
  };
});

/**
 * Runs the builders without an HTTP client to call: the fake Site's behaviour switch makes no request.
 */
const withoutHttp = Effect.provideService(
  HttpClient.HttpClient,
  HttpClient.make(() => {
    return Effect.die('the builders made a request');
  }),
);

describe('Scenario building', () => {
  it.effect('builds nothing for an empty library', () => {
    return Effect.gen(function* () {
      const { calls, studio } = yield* recordingStudio;

      yield* buildScenario(studio, [
        {
          builder: 'empty-library',
        },
      ]).pipe(withoutHttp);

      const received = yield* calls;

      assert.deepStrictEqual(received, []);
    });
  });

  it.effect('runs every step in its order, each through the Site', () => {
    return Effect.gen(function* () {
      const { calls, studio } = yield* recordingStudio;

      yield* buildScenario(studio, [
        {
          builder: 'connected-key',
        },
        {
          builder: 'completed-generations',
          count: 2,
        },
        {
          builder: 'group-in-progress',
          size: 3,
        },
        {
          builder: 'failed-generation',
        },
      ]).pipe(withoutHttp);

      const received = yield* calls;

      assert.deepStrictEqual(received, [
        {
          call: 'connect',
        },
        {
          call: 'bfl success',
        },
        {
          call: 'completed',
        },
        {
          call: 'completed',
        },
        {
          call: 'bfl pending',
        },
        {
          call: 'prepared',
        },
        {
          args: {
            count: 3,
            draftId: 'draft-1',
            requestId: 'group-request',
          },
          call: 'compose_generate_group',
        },
        {
          call: 'bfl failed',
        },
        {
          call: 'submitted',
        },
        {
          args: GENERATION.ref,
          call: 'compose_poll',
        },
      ]);
    });
  });
});
