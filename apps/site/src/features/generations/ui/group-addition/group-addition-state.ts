import { Validation } from '@effect/ui';
import { IDLE } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Option } from 'effect';

import { ADDITION_COPY, CountEntryCodec } from '#src/features/generations/model/group-addition.ts';
import type { AdditionDraft, GroupAdditionModel } from '#src/features/generations/ui/group-addition/group-addition-messages.ts';
import { schemaRule } from '#src/shared/client/schema-rule.ts';

/**
 * The count field's validation: its text decodes through {@link CountEntryCodec}, an empty field is refused with the
 * same message, and its result shows once the field is left or a submit was tried.
 */
export const AdditionValidation = Validation.make(
  {
    count: {
      required: ADDITION_COPY.invalidCount,
      rules: [schemaRule(CountEntryCodec, ADDITION_COPY.invalidCount)],
    },
  },
  {
    mode: 'onBlur',
  },
);

/**
 * An addition holding `entry` in its count field, submitted or not.
 */
export const additionDraft = (entry: string, isSubmitted: boolean): AdditionDraft => {
  return {
    form: AdditionValidation.init({
      count: entry,
    }),
    isSubmitted,
  };
};

/**
 * The addition a newly opened dialog prepares: one image, not yet submitted.
 */
export const NEW_ADDITION = additionDraft(`${ADDITION_COPY.min}`, false);

/**
 * The count field of an addition as its validation derives it, showing its error once the field was left or a submit
 * was tried.
 */
export const countField = (draft: AdditionDraft) => {
  return AdditionValidation.validate(draft.form).fields.count;
};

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
      form: AdditionValidation.change(model.draft.form, 'count', change(model.draft.form.values.count)),
    },
  };
};

/**
 * The addition with its count field recorded as left, which shows the field's error.
 */
export const leftCount = (model: GroupAdditionModel): GroupAdditionModel => {
  return {
    ...model,
    draft: {
      ...model.draft,
      form: AdditionValidation.blur(model.draft.form, 'count'),
    },
  };
};

/**
 * The addition with a submit tried on its count field, which shows the field's error.
 */
export const triedSubmit = (model: GroupAdditionModel): GroupAdditionModel => {
  return {
    ...model,
    draft: {
      ...model.draft,
      form: AdditionValidation.submit(model.draft.form),
    },
  };
};
