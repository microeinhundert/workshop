import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/features/connections/ui/setup-step/setup-step.module.css';

/**
 * Props of {@link SetupStep}: its number and its title.
 */
export interface SetupStepProps {
  readonly number: string;
  readonly title: string;
}

/**
 * Options of {@link SetupStep}.
 */
export interface SetupStepOptions<Msg> {
  /**
   * The explanation of the step.
   */
  readonly explanation: View.Content<Msg>;
  /**
   * The props of the step.
   */
  readonly props: SetupStepProps;
}

/**
 * One numbered step of the setup guide, with the text that explains it chained by the caller as `explanation`.
 */
export const SetupStep = <Msg>(h: Html.H<Msg>, options: SetupStepOptions<Msg>) => {
  return h.li.class(styles.step).children(h.span.attr('aria-hidden', 'true').class(styles.number).children(options.props.number), h.div.children(h.h3.class(styles.title).children(options.props.title), options.explanation));
};
