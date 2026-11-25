import { type ComponentHandle, useAtom, useState } from '@studio/ui/lib/component-atoms.ts';
import type { ComponentProgram } from '@studio/ui/lib/component-programs.ts';
import { Effect, Function, Option, Struct } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';

import type { RepeatProgress } from '#src/features/results/model/repeat-display.ts';
import { GENERATION_REF_KEYS, type GenerationRef } from '#src/shared/model/identifiers.ts';
import { GENERATION_KEYS } from '#src/shared/rpc/client/reactivity-keys.ts';
import { StudioClient } from '#src/shared/rpc/client/studio-client.ts';
import { generationProgressQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { type RequestIntent, useRequestIntent } from '#src/shared/ui/request-intent.ts';
import { type StudioMutation, useStudioMutation } from '#src/shared/ui/studio-mutation.ts';

/**
 * Props of a component that repeats a generation: the generation it repeats.
 */
export interface ResultRepeatProps {
  readonly generation: GenerationRef;
}

/**
 * The submitted repeat, if any.
 */
type Repeated = Atom.Writable<Option.Option<GenerationRef>>;

/**
 * The progress of a repeat that is not being followed.
 */
const NOT_FOLLOWED: Atom.Atom<RepeatProgress> = Atom.make<RepeatProgress>(AsyncResult.initial());

/**
 * The progress the action follows: the live progress of the submitted repeat, nothing before one is submitted.
 */
const followedProgress = (repeated: Option.Option<GenerationRef>) => {
  return Option.match(repeated, {
    onNone: Function.constant(NOT_FOLLOWED),
    onSome: generationProgressQuery,
  });
};

/**
 * Submits a repeat of the generation under the request ID of the user's intent; once it is accepted, the intent is
 * settled and the repeat is followed.
 */
const submitRepeat = (submission: StudioMutation, intent: RequestIntent, repeated: Repeated) => {
  return (generation: GenerationRef): ComponentProgram => {
    return Effect.flatMap(intent.requestId, (repeatRequestId) => {
      const input = {
        payload: {
          ...Struct.pick(generation, GENERATION_REF_KEYS),
          repeatRequestId,
        },
        reactivityKeys: GENERATION_KEYS,
      };

      return submission.run(StudioClient.mutation('Repeat'), input, (repeat) => {
        return Effect.andThen(intent.settle, Atom.set(repeated, Option.some(Struct.pick(repeat, GENERATION_REF_KEYS))));
      });
    });
  };
};

/**
 * Gives a result page its repeat: `repeat` submits the generation's saved input again as a new paid image, under a
 * request ID that a retry after a failed submission reuses; `progress` reads the live progress of the submitted
 * repeat, none before one is submitted; `submission` reads whether the submission runs or why it failed.
 */
export const useResultRepeat = (handle: ComponentHandle<ResultRepeatProps>) => {
  const repeated = useState(handle, Option.none<GenerationRef>());
  const submission = useStudioMutation(handle);
  const submit = submitRepeat(submission, useRequestIntent(), repeated.atom);

  const progress = useAtom(handle, {
    atom: () => {
      return followedProgress(repeated.read());
    },
    initial: Function.constant<RepeatProgress>(AsyncResult.initial()),
  });

  return {
    progress: () => {
      return Option.map(repeated.read(), progress);
    },
    repeat: submission
      .unlessBusy(
        Effect.suspend(() => {
          return submit(handle.props.generation);
        }),
      )
      .pipe(Effect.asVoid),
    submission: submission.read,
  };
};
