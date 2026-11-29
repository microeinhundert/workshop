import { IDLE } from '@studio/ui/shared/model/mutation-progress.ts';
import { Option } from 'effect';

import type { GroupAdditionModel } from '#src/features/generations/ui/group-addition/group-addition-messages.ts';

/**
 * The addition with its dialog closed and its intent settled: the next one mints a request ID of its own.
 */
export const closedAddition = (model: GroupAdditionModel): GroupAdditionModel => {
  return {
    ...model,
    isOpen: false,
    progress: IDLE,
    requestId: Option.none(),
  };
};

/**
 * The addition with its entry changed by `change`, unless it was submitted, after which the count stays as it is.
 */
export const changedEntry = (model: GroupAdditionModel, change: (entry: string) => string): GroupAdditionModel => {
  if (model.draft.isSubmitted) {
    return model;
  }

  return {
    ...model,
    draft: {
      ...model.draft,
      entry: change(model.draft.entry),
    },
  };
};
