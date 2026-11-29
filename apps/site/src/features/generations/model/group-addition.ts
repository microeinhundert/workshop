import { Function, Number, Option, Schema } from 'effect';

import { GroupRequestCountSchema, MAX_GROUP_REQUEST_COUNT } from '#src/features/drafts/model/group-request-count.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

/**
 * An addition the group page is preparing in its dialog: the count as its field reads, and whether it was submitted,
 * after which the count stays as it is until the addition is accepted or abandoned.
 */
export const AdditionDraftSchema = Schema.Struct({
  entry: Schema.String,
  isSubmitted: Schema.Boolean,
});

/**
 * An addition the group page is preparing, as {@link AdditionDraftSchema} holds it.
 */
export type AdditionDraft = typeof AdditionDraftSchema.Type;

/**
 * The fewest images one addition adds.
 */
const MIN_ADDITION_COUNT = 1;

/**
 * The fixed texts of the group page's addition: the name of its round button in the header, the labels of the count
 * field and its two steps, why a count is refused, and what the confirmation reads before a count is chosen and while
 * the addition is submitted.
 */
export const ADDITION_COPY = {
  action: 'Add images',
  countLabel: 'Images to add',
  decrease: 'One image fewer',
  increase: 'One image more',
  invalidCount: `Choose a whole number of images from ${MIN_ADDITION_COUNT} to ${MAX_GROUP_REQUEST_COUNT}.`,
  max: MAX_GROUP_REQUEST_COUNT,
  min: MIN_ADDITION_COUNT,
  submitting: 'Submitting…',
  uncounted: {
    confirm: 'Submit paid images',
    description: "Every image you add is a paid BFL image generated from this group's saved prompt, references and resolution.",
    title: 'Add images to this group',
  },
};

/**
 * The addition a newly opened dialog prepares: one image, not yet submitted.
 */
export const NEW_ADDITION: AdditionDraft = {
  entry: `${MIN_ADDITION_COUNT}`,
  isSubmitted: false,
};

/**
 * Keeps a count within the request limit.
 */
const withinLimit = Number.clamp({
  maximum: MAX_GROUP_REQUEST_COUNT,
  minimum: MIN_ADDITION_COUNT,
});

/**
 * Decodes the text of the count field into a count within the request limit.
 */
const decodeCount = Schema.decodeUnknownOption(Schema.toCodecStringTree(GroupRequestCountSchema));

/**
 * The number of images the count field asks for, or none while it holds no whole number within the request limit.
 */
export const additionCount = (entry: string): Option.Option<number> => {
  return decodeCount(entry);
};

/**
 * The count field after one step up or down from the count it holds, kept within the request limit; a field without
 * a valid count starts again at one image.
 */
export const steppedEntry = (entry: string, step: -1 | 1) => {
  return Option.match(additionCount(entry), {
    onNone: Function.constant(NEW_ADDITION.entry),
    onSome: (count) => {
      return `${withinLimit(count + step)}`;
    },
  });
};

/**
 * Whether a step would leave the request limit, so its control is off: one fewer than the fewest, or one more than
 * the most.
 */
export const isStepOff = (entry: string, step: -1 | 1) => {
  return Option.exists(additionCount(entry), (count) => {
    return steppedEntry(entry, step) === `${count}`;
  });
};

/**
 * Why the count field is refused, if it holds no count within the request limit.
 */
export const countProblem = (entry: string) => {
  if (Option.isSome(additionCount(entry))) {
    return Option.none<string>();
  }

  return Option.some(ADDITION_COPY.invalidCount);
};

/**
 * The confirmation heading, naming how many images the addition adds once a count is chosen.
 */
export const additionTitle = (count: Option.Option<number>) => {
  return Option.match(count, {
    onNone: Function.constant(ADDITION_COPY.uncounted.title),
    onSome: (chosen) => {
      return `Add ${countedNoun(chosen, 'image')} to this group?`;
    },
  });
};

/**
 * What confirming the addition does: the number of paid images it submits and where they come from.
 */
export const additionDescription = (count: Option.Option<number>) => {
  return Option.match(count, {
    onNone: Function.constant(ADDITION_COPY.uncounted.description),
    onSome: (chosen) => {
      return `This submits ${countedNoun(chosen, 'paid BFL image')} generated from this group's saved prompt, references and resolution. Each image joins the group as it generates.`;
    },
  });
};

/**
 * What the button that confirms the addition reads: that it is submitting while it does, otherwise the number of
 * paid images it submits.
 */
const confirmLabel = (count: Option.Option<number>, isSubmitting: boolean) => {
  if (isSubmitting) {
    return ADDITION_COPY.submitting;
  }

  return Option.match(count, {
    onNone: Function.constant(ADDITION_COPY.uncounted.confirm),
    onSome: (chosen) => {
      return `Submit ${countedNoun(chosen, 'paid image')}`;
    },
  });
};

/**
 * The labels of the buttons that cancel or confirm the addition; the confirmation names the number of paid images
 * it submits, and reads that it is submitting while it does.
 */
export const additionChoices = (count: Option.Option<number>, isSubmitting: boolean) => {
  return {
    confirm: confirmLabel(count, isSubmitting),
    keep: 'Cancel',
  };
};
