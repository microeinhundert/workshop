import { Array, Effect, Function, Option } from 'effect';

import { claimMarkerOf, stateOf } from '#src/features/claim/model/claim-records.ts';
import type { FakeRepository } from '#tests/helpers/fake-repository.ts';

/**
 * The ids of the comments the fake issue holds, lowest first.
 */
export const commentIdsOf = (fake: FakeRepository['Service']) => {
  return Effect.map(fake.issue, (held) => {
    return Array.map(held.comments, (comment) => {
      return comment.id;
    });
  });
};

/**
 * The ids of the claim comments the fake issue holds, lowest first.
 */
export const claimIdsOf = (fake: FakeRepository['Service']) => {
  return Effect.map(fake.issue, (held) => {
    return Array.flatMap(held.comments, (comment) => {
      return Option.match(claimMarkerOf(comment.body), {
        onNone: Function.constant([]),
        onSome: () => {
          return [comment.id];
        },
      });
    });
  });
};

/**
 * The states of the state comments the fake issue holds, in the order of their comments.
 */
export const statesOf = (fake: FakeRepository['Service']) => {
  return Effect.map(fake.issue, (held) => {
    return Array.getSomes(
      Array.map(held.comments, (comment) => {
        return stateOf(comment.body);
      }),
    );
  });
};

/**
 * The only state the fake issue holds, none where it holds none or several.
 */
export const onlyStateOf = (fake: FakeRepository['Service']) => {
  return Effect.map(statesOf(fake), (states) => {
    if (states.length !== 1) {
      return Option.none();
    }

    return Array.head(states);
  });
};
