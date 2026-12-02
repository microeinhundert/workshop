import { Context, Effect, HashMap, Layer, Ref } from 'effect';

import type { BflBehaviour } from '#src/features/bfl/model/bfl-behaviour.ts';
import { type FakeJobId, FakeJobIdSchema } from '#src/features/bfl/model/fake-job-id.ts';

/**
 * The fake BFL's script: the behaviour new generations get, and the behaviour every submitted job was given.
 */
interface BflScriptState {
  readonly current: BflBehaviour;
  readonly jobs: HashMap.HashMap<FakeJobId, BflBehaviour>;
}

/**
 * The script of a fake BFL that treats every generation as a success.
 */
const SUCCESS_SCRIPT: BflScriptState = {
  current: 'success',
  jobs: HashMap.empty(),
};

/**
 * The script with one more job, which keeps the behaviour that is current now.
 */
const withNextJob = (script: BflScriptState): readonly [FakeJobId, BflScriptState] => {
  const id = FakeJobIdSchema.make(`fake-job-${HashMap.size(script.jobs) + 1}`);

  return [
    id,
    {
      ...script,
      jobs: HashMap.set(script.jobs, id, script.current),
    },
  ];
};

/**
 * Builds the script over its state.
 */
const makeBflScript = Effect.gen(function* () {
  const state = yield* Ref.make(SUCCESS_SCRIPT);

  return {
    /**
     * The behaviour a job was submitted under, or none for a job the fake never accepted.
     */
    behaviourOf: (id: FakeJobId) => {
      return Effect.map(Ref.get(state), (script) => {
        return HashMap.get(script.jobs, id);
      });
    },
    /**
     * The behaviour new generations get.
     */
    current: Effect.map(Ref.get(state), (script) => {
      return script.current;
    }),
    /**
     * Gives every generation submitted from now on the behaviour; jobs already submitted keep theirs.
     */
    select: (behaviour: BflBehaviour) => {
      return Ref.update(state, (script) => {
        return {
          ...script,
          current: behaviour,
        };
      });
    },
    /**
     * Accepts a submission as a new job under the current behaviour and returns the job's id.
     */
    submit: Ref.modify(state, withNextJob),
  };
});

/**
 * Scripts the fake BFL: a test case selects a behaviour, and each job keeps the behaviour it was submitted under, so
 * a state seeded under one behaviour stays as it is when the next is selected.
 */
export class BflScript extends Context.Service<BflScript>()('@microeinhundert/studio-browser-tests/features/bfl/lib/bfl-script/BflScript', {
  make: makeBflScript,
}) {
  /**
   * A script that starts with the `success` behaviour and no jobs.
   */
  static readonly layer = Layer.effect(this, this.make);
}
