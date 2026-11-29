import { Function, Number, Option, Schema } from 'effect';

import { GroupRequestCountSchema, MAX_GROUP_REQUEST_COUNT } from '#src/features/drafts/model/group-request-count.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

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
 * Keeps a count within the request limit.
 */
const withinLimit = Number.clamp({
  maximum: MAX_GROUP_REQUEST_COUNT,
  minimum: MIN_ADDITION_COUNT,
});

/**
 * The text of the count field as a count within the request limit: the codec of its validation rule and of the count
 * the dialog reads, so the field's verdict and the count cannot disagree.
 */
export const CountEntryCodec = Schema.toCodecStringTree(GroupRequestCountSchema);

/**
 * Decodes the text of the count field into a count within the request limit.
 */
const decodeCount = Schema.decodeUnknownOption(CountEntryCodec);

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
    onNone: Function.constant(`${MIN_ADDITION_COUNT}`),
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
