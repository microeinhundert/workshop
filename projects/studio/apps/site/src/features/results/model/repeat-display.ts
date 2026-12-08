import { isBusy, type MutationProgress, progressFailure } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Function, Option, Predicate } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { isGenerationPending } from '#src/features/generations/model/generation-status.ts';
import type { PollOutcomeSchema } from '#src/features/generations/model/generation-views.ts';
import { additionChoices } from '#src/features/generations/model/group-addition.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';
import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';

/**
 * The outcome of one poll of a repeat.
 */
type RepeatOutcome = typeof PollOutcomeSchema.Type;

/**
 * The live progress of a repeat.
 */
export type RepeatProgress = AsyncResult.AsyncResult<RepeatOutcome, StreamFailure>;

/**
 * The fixed texts of the repeat action.
 */
export const REPEAT_COPY = {
  action: 'Repeat',
  open: 'Open the repeat',
  submitting: 'Submitting a repeat. It is a new paid image.',
};

/**
 * What the dialog that asks before a repeat reads: its title, and what confirming it spends. The labels of its choices
 * are the group addition's for one image (`additionChoices`).
 */
export const REPEAT_CONFIRMATION = {
  description: `This submits ${countedNoun(1, 'paid BFL image')} generated from this image's saved prompt, references and resolution.`,
  title: 'Repeat this image?',
};

/**
 * The labels of the buttons that cancel or confirm a repeat: it submits one paid image, as an addition of one does.
 */
export const repeatChoices = (isSubmitting: boolean) => {
  return additionChoices(Option.some(1), isSubmitting);
};

/**
 * How a poll of the repeat reads: ready, still generating, or the reason it stopped.
 */
const outcomeText = (outcome: RepeatOutcome) => {
  if (Predicate.hasProperty(outcome, 'result')) {
    return 'The repeat is ready.';
  }

  if (isGenerationPending(outcome.status)) {
    return 'Generating the repeat…';
  }

  return Option.getOrElse(outcome.error, () => {
    return outcome.message ?? `The repeat ended as ${outcome.status}.`;
  });
};

/**
 * How the progress of a submitted repeat reads: submitted until its first poll answers, then the latest poll, or why
 * its progress could not be followed.
 */
const repeatProgressText = (progress: RepeatProgress) => {
  if (AsyncResult.isFailure(progress)) {
    return causeFailureMessage(progress.cause);
  }

  return Option.match(AsyncResult.value(progress), {
    onNone: Function.constant('Repeat submitted.'),
    onSome: outcomeText,
  });
};

/**
 * What the repeat action reports: that a repeat is being submitted, why the last submission failed, or the progress
 * of the submitted repeat, if any.
 */
export const repeatNotice = (submission: MutationProgress, progress: Option.Option<RepeatProgress>) => {
  if (isBusy(submission)) {
    return REPEAT_COPY.submitting;
  }

  return Option.getOrElse(Option.orElse(progressFailure(submission), Function.constant(Option.map(progress, repeatProgressText))), Function.constant(''));
};

/**
 * The detail page of the finished repeat, once its image is stored.
 */
export const repeatResultUrl = (progress: RepeatProgress) => {
  return Option.flatMap(AsyncResult.value(progress), (outcome) => {
    if (!Predicate.hasProperty(outcome, 'result')) {
      return Option.none();
    }

    return Option.some(outcome.result.viewUrl);
  });
};
