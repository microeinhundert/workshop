import { Schema } from 'effect';

import { MAX_GROUP_REQUEST_COUNT } from '#src/features/generations/model/group-request.ts';
import { GroupRequestCountSchema } from '#src/features/generations/model/group-views.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

/**
 * The group page's form that chooses how many images to add, before the addition is confirmed.
 */
export const GroupAdditionFormSchema = Schema.fromFormData(
  Schema.toCodecStringTree(
    Schema.Struct({
      count: GroupRequestCountSchema,
    }),
  ),
);

/**
 * The texts of the group page's addition form.
 */
export const ADDITION_FORM_COPY = {
  action: 'Add more…',
  invalidCount: `Choose a whole number of images from 1 to ${MAX_GROUP_REQUEST_COUNT}.`,
  label: 'Images to add',
  max: MAX_GROUP_REQUEST_COUNT,
};

/**
 * The confirmation heading, naming how many images the addition adds.
 */
export const additionTitle = (count: number) => {
  return `Add ${countedNoun(count, 'image')} to this group?`;
};

/**
 * What confirming the addition does: the number of paid images it submits and where they come from.
 */
export const additionDescription = (count: number) => {
  return `This submits ${countedNoun(count, 'paid BFL image')} generated from this group's saved prompt, references and resolution. Each image joins the group as it generates.`;
};

/**
 * The labels of the buttons that cancel or confirm the addition.
 */
export const additionChoices = (count: number) => {
  return {
    confirm: `Submit ${countedNoun(count, 'paid image')}`,
    keep: 'Cancel',
  };
};
