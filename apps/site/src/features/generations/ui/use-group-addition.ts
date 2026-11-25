import { type ComponentHandle, useState } from '@studio/ui/lib/component-atoms.ts';
import type { ComponentProgram } from '@studio/ui/lib/component-programs.ts';
import { Effect, Function, Option, Struct } from 'effect';
import { Atom } from 'effect/reactivity';

import { additionCount, type AdditionDraft, NEW_ADDITION, steppedEntry } from '#src/features/generations/model/group-addition.ts';
import type { GroupAdditionRequestSchema } from '#src/features/generations/model/group-views.ts';
import { GENERATION_REF_KEYS, type GenerationRef } from '#src/shared/model/identifiers.ts';
import { GENERATION_KEYS } from '#src/shared/rpc/client/reactivity-keys.ts';
import { StudioClient } from '#src/shared/rpc/client/studio-client.ts';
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
 * The addition its dialog is preparing, if the dialog is open.
 */
type Prepared = Atom.Writable<Option.Option<AdditionDraft>>;

/**
 * What an addition works with: the addition its dialog prepares, the request intent and the tracked submission.
 */
interface AdditionState {
  readonly intent: RequestIntent;
  readonly prepared: Prepared;
  readonly submission: StudioMutation;
}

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
 * Changes the count field of an addition that was not submitted yet; a submitted addition keeps the count its request
 * ID was sent with.
 */
const changeEntry = (state: AdditionState, change: (entry: string) => string) => {
  return Atom.update(
    state.prepared,
    Option.map((draft) => {
      if (draft.isSubmitted) {
        return draft;
      }

      return {
        ...draft,
        entry: change(draft.entry),
      };
    }),
  );
};

/**
 * Closes the dialog and forgets the request ID of the intent, so the next addition is new work.
 */
const closeAddition = (state: AdditionState) => {
  return Effect.andThen(state.intent.settle, Atom.set(state.prepared, Option.none()));
};

/**
 * Submits the given number of images to the group under the request ID of the user's intent, keeping the count as
 * it was sent; once all are submitted, it closes the dialog and continues with what follows the addition.
 */
const submitCount = Effect.fnUntraced(function* (state: AdditionState, handle: ComponentHandle<GroupAdditionProps>, count: number) {
  yield* Atom.update(
    state.prepared,
    Option.map((draft) => {
      return {
        ...draft,
        isSubmitted: true,
      };
    }),
  );

  const additionRequestId = yield* state.intent.requestId;

  const payload = {
    ...Struct.pick(handle.props.group, GENERATION_REF_KEYS),
    additionRequestId,
    count,
  };

  return yield* submitRounds(state.submission, payload, Effect.andThen(closeAddition(state), handle.props.onAdded));
});

/**
 * Submits the count the dialog holds, if it is open and holds one within the request limit.
 */
const confirmAddition = (state: AdditionState, handle: ComponentHandle<GroupAdditionProps>) => {
  return Effect.flatMap(Atom.get(state.prepared), (prepared) => {
    return Option.match(Option.flatMap(prepared, Function.compose(Struct.get('entry'), additionCount)), {
      onNone: Function.constant(Effect.void),
      onSome: (count) => {
        return submitCount(state, handle, count);
      },
    });
  });
};

/**
 * Gives a group page its addition: `open` shows the dialog with one image chosen, `enter` and `step` change the count
 * until the addition is submitted, `confirm` submits that many paid images only then, in rounds until all are
 * submitted, and `dismiss` closes the dialog and forgets the request ID of the intent, so the next addition is new
 * work. A retry after a failed round reuses the request ID and the count it was sent with, and pays only for images
 * not yet submitted.
 */
export const useGroupAddition = (handle: ComponentHandle<GroupAdditionProps>) => {
  const prepared = useState(handle, Option.none<AdditionDraft>());

  const state: AdditionState = {
    intent: useRequestIntent(),
    prepared: prepared.atom,
    submission: useStudioMutation(handle),
  };

  return {
    confirm: state.submission.unlessBusy(confirmAddition(state, handle)).pipe(Effect.asVoid),
    dismiss: state.submission.unlessBusy(Effect.andThen(state.submission.clearFailure, closeAddition(state))).pipe(Effect.asVoid),
    enter: (entry: string) => {
      return changeEntry(state, Function.constant(entry));
    },
    open: state.submission.unlessBusy(Atom.set(state.prepared, Option.some(NEW_ADDITION))).pipe(Effect.asVoid),
    prepared: prepared.read,
    progress: state.submission.read,
    step: (step: -1 | 1) => {
      return changeEntry(state, (entry) => {
        return steppedEntry(entry, step);
      });
    },
  };
};
