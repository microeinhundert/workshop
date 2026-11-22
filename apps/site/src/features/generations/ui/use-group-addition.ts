import { type ComponentHandle, useState } from '@studio/ui/lib/component-atoms.ts';
import type { ComponentProgram } from '@studio/ui/lib/component-programs.ts';
import { Effect, Function, Option, Schema, Struct } from 'effect';
import { Atom } from 'effect/reactivity';

import { ADDITION_FORM_COPY, GroupAdditionFormSchema } from '#src/features/generations/model/group-addition.ts';
import type { GroupAdditionRequestSchema } from '#src/features/generations/model/group-views.ts';
import { GENERATION_REF_KEYS, type GenerationRef } from '#src/shared/model/identifiers.ts';
import { GENERATION_KEYS, StudioClient } from '#src/shared/rpc/studio-client.ts';
import { type RequestIntent, useRequestIntent } from '#src/shared/ui/request-intent.ts';
import { type StudioMutation, useStudioMutation } from '#src/shared/ui/studio-mutation.ts';

/**
 * Props of a component that adds images to a group: the group and the program that runs once the addition is
 * submitted in full.
 */
export interface GroupAdditionProps {
  readonly group: GenerationRef;
  readonly onAdded: ComponentProgram;
}

/**
 * The count of an addition awaiting confirmation, if its dialog is open.
 */
type Chosen = Atom.Writable<Option.Option<number>>;

/**
 * What an addition works with: the count awaiting confirmation, the request intent and the tracked submission.
 */
interface AdditionState {
  readonly chosen: Chosen;
  readonly intent: RequestIntent;
  readonly submission: StudioMutation;
}

/**
 * Decodes the count the addition form submitted.
 */
const decodeAdditionForm = Schema.decodeUnknownEffect(GroupAdditionFormSchema);

/**
 * Submits one round of the addition and repeats it with the same request ID while images of it remain to be
 * submitted, then continues with what follows the addition.
 */
const submitRounds = (submission: StudioMutation, payload: typeof GroupAdditionRequestSchema.Type, finished: ComponentProgram): ComponentProgram => {
  const input = {
    payload,
    reactivityKeys: GENERATION_KEYS,
  };

  return submission.run(StudioClient.mutation('AddToGroup'), input, (group) => {
    if (group.submissionRemaining) {
      return submitRounds(submission, payload, finished);
    }

    return finished;
  });
};

/**
 * Opens the confirmation for the count the form submitted; a count outside the request limit is rejected on the
 * page without opening it.
 */
const chooseCount = Effect.fnUntraced(function* (state: AdditionState, data: FormData) {
  const form = yield* Effect.option(decodeAdditionForm(data));

  if (Option.isNone(form)) {
    return yield* state.submission.reject(ADDITION_FORM_COPY.invalidCount);
  }

  yield* state.submission.clearFailure;

  return yield* Atom.set(state.chosen, Option.some(form.value.count));
});

/**
 * Closes the confirmation and forgets the request ID of the intent, so the next addition is new work.
 */
const closeAddition = (state: AdditionState) => {
  return Effect.andThen(state.intent.settle, Atom.set(state.chosen, Option.none()));
};

/**
 * Submits the given number of images to the group under the request ID of the user's intent; once all are
 * submitted, it closes the confirmation and continues with what follows the addition.
 */
const submitCount = (state: AdditionState, handle: ComponentHandle<GroupAdditionProps>, count: number) => {
  return Effect.flatMap(state.intent.requestId, (additionRequestId) => {
    const payload = {
      ...Struct.pick(handle.props.group, GENERATION_REF_KEYS),
      additionRequestId,
      count,
    };

    return submitRounds(state.submission, payload, Effect.andThen(closeAddition(state), handle.props.onAdded));
  });
};

/**
 * Submits the count awaiting confirmation, if any.
 */
const confirmAddition = (state: AdditionState, handle: ComponentHandle<GroupAdditionProps>) => {
  return Effect.flatMap(
    Atom.get(state.chosen),
    Option.match({
      onNone: Function.constant(Effect.void),
      onSome: (count) => {
        return submitCount(state, handle, count);
      },
    }),
  );
};

/**
 * Gives a group page its addition: `choose` opens the confirmation for the count its form submitted, `confirm`
 * submits that many paid images only then, in rounds until all are submitted, and `dismiss` closes the confirmation
 * and forgets the request ID of the intent, so the next addition is new work. A retry after a failed round reuses the
 * request ID and pays only for images not yet submitted.
 */
export const useGroupAddition = (handle: ComponentHandle<GroupAdditionProps>) => {
  const chosen = useState(handle, Option.none<number>());

  const state: AdditionState = {
    chosen: chosen.atom,
    intent: useRequestIntent(),
    submission: useStudioMutation(handle),
  };

  return {
    choose: (data: FormData) => {
      return state.submission.unlessBusy(chooseCount(state, data)).pipe(Effect.asVoid);
    },
    chosen: chosen.read,
    confirm: state.submission.unlessBusy(confirmAddition(state, handle)).pipe(Effect.asVoid),
    dismiss: state.submission.unlessBusy(Effect.andThen(state.submission.clearFailure, closeAddition(state))).pipe(Effect.asVoid),
    progress: state.submission.read,
  };
};
