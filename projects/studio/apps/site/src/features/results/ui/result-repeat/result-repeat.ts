import type { Html } from '@effect/ui/html';
import { RepeatIcon } from '@microeinhundert/studio-icons/shared/ui/repeat.ts';
import { isBusy, type MutationProgress } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { ButtonControl, ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { Function, Option } from 'effect';

import { REPEAT_COPY, repeatNotice, type RepeatProgress, repeatResultUrl } from '#src/features/results/model/repeat-display.ts';

import styles from '#src/features/results/ui/result-repeat/result-repeat.module.css';

/**
 * Props of {@link ResultRepeat}: whether the repeat's submission runs or why it failed, and the live progress of the
 * submitted repeat, none before one is submitted.
 */
export interface ResultRepeatProps {
  readonly progress: Option.Option<RepeatProgress>;
  readonly submission: MutationProgress;
}

/**
 * Options of {@link ResultRepeatLink}.
 */
interface ResultRepeatLinkOptions {
  /**
   * The live progress of the submitted repeat.
   */
  readonly props: Option.Option<RepeatProgress>;
}

/**
 * Options of {@link ResultRepeat}.
 */
export interface ResultRepeatOptions<Msg> {
  /**
   * The press that asks for the repeat.
   */
  readonly onRepeat: Msg;
  /**
   * The props of the repeat.
   */
  readonly props: ResultRepeatProps;
}

/**
 * The link to the finished repeat's page, once its image is stored.
 */
const ResultRepeatLink = <Msg>(h: Html.H<Msg>, options: ResultRepeatLinkOptions) => {
  return Option.match(Option.flatMap(options.props, repeatResultUrl), {
    onNone: Function.constant([]),
    onSome: (url) => {
      return [
        ButtonLink(h, {
          props: {
            href: url,
            variant: 'primary',
          },
        })
          .attr('id', 'repeat-link')
          .children(REPEAT_COPY.open),
      ];
    },
  });
};

/**
 * The repeat action of an image's details: pressing it reports `onRepeat`, which submits the generation's saved input
 * again as a new paid image; it reports the repeat's progress inline and links to its page once it is ready. The
 * button is disabled while the submission runs.
 */
export const ResultRepeat = <Msg>(h: Html.H<Msg>, options: ResultRepeatOptions<Msg>) => {
  const { progress, submission } = options.props;

  return h.section
    .attr('aria-label', 'Repeat this image')
    .class(styles.repeat)
    .children(
      ButtonControl(h, {
        onPress: options.onRepeat,
        props: {
          disabled: isBusy(submission),
          type: 'button',
          variant: 'secondary',
        },
      })
        .attr('id', 'repeat')
        .children(RepeatIcon(h), REPEAT_COPY.action),
      h.output.attr('id', 'repeat-notice').class(styles.notice).children(repeatNotice(submission, progress)),
      ResultRepeatLink(h, {
        props: progress,
      }),
    );
};
