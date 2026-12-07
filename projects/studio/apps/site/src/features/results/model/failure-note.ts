import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, pipe, String } from 'effect';

import type { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';

/**
 * What a generation's moderation reasons are prefixed with in the stored failure (`reportedError`).
 */
const MODERATION_PREFIX = 'BFL moderation flagged: ';

/**
 * What a person can change after a moderation refusal.
 */
const MODERATION_ADVICE = 'Change the prompt or the reference images, then try again.';

/**
 * What an image without a picture and without a stored reason says of its status: the reason a failure of that status
 * stands for, and that no picture came for a status that is no failure.
 */
const STATUS_NOTES = LookupTable.make<typeof GenerationStatusSchema.Type, string>({
  'Content Moderated': 'The image service’s moderation refused this request.',
  Deleted: 'This image was deleted.',
  Error: 'The image service reported an error and sent no picture.',
  Failed: 'The image service reported an error and sent no picture.',
  Generating: 'The image service sent no picture.',
  Pending: 'The image service sent no picture.',
  Ready: 'The image service sent no picture.',
  Reasoning: 'The image service sent no picture.',
  Rejected: 'The image service rejected the request before it started.',
  'Request Moderated': 'The image service’s moderation refused this request.',
  Submitting: 'The image service sent no picture.',
  'Task not found': 'The image service no longer knows this request.',
  Unknown: 'Studio never learned how this request ended.',
});

/**
 * What an image still generating reads in user words: queued until the image service starts, rendering after.
 */
const ACTIVE_NOTES = LookupTable.make<typeof GenerationStatusSchema.Type, string>({
  'Content Moderated': 'Queued…',
  Deleted: 'Queued…',
  Error: 'Queued…',
  Failed: 'Queued…',
  Generating: 'Rendering…',
  Pending: 'Queued…',
  Ready: 'Queued…',
  Reasoning: 'Rendering…',
  Rejected: 'Queued…',
  'Request Moderated': 'Queued…',
  Submitting: 'Queued…',
  'Task not found': 'Queued…',
  Unknown: 'Queued…',
});

/**
 * Whether a status is one of the two moderation refusals.
 */
const isModerated = (status: typeof GenerationStatusSchema.Type) => {
  return status === 'Content Moderated' || status === 'Request Moderated';
};

/**
 * The categories a stored moderation reason names, none when it names none.
 */
const flaggedCategories = (reason: string) => {
  return pipe(
    reason,
    String.slice(MODERATION_PREFIX.length),
    Option.liftPredicate(() => {
      return pipe(reason, String.startsWith(MODERATION_PREFIX));
    }),
  );
};

/**
 * The plain words of a moderation refusal: the categories its stored reason names, and what to change.
 */
const moderationNote = (status: typeof GenerationStatusSchema.Type, error: Option.Option<string>) => {
  return Option.match(Option.flatMap(error, flaggedCategories), {
    onNone: () => {
      return `${STATUS_NOTES.get(status)} ${MODERATION_ADVICE}`;
    },
    onSome: (flagged) => {
      return `The image service’s moderation flagged: ${flagged}. ${MODERATION_ADVICE}`;
    },
  });
};

/**
 * Why an image has no picture, in plain words: the stored reason of its failure, with what to change for a moderation
 * refusal, else what its status means.
 */
export const failureNote = (status: typeof GenerationStatusSchema.Type, error: Option.Option<string>) => {
  if (isModerated(status)) {
    return moderationNote(status, error);
  }

  return Option.getOrElse(error, () => {
    return STATUS_NOTES.get(status);
  });
};

/**
 * What an image still generating reads in user words: queued until the image service starts, rendering after.
 */
export const activeNote = (status: typeof GenerationStatusSchema.Type) => {
  return ACTIVE_NOTES.get(status);
};
