import type { Html } from '@effect/ui/html';

import { SetupSteps } from '#src/features/connections/ui/setup-steps/setup-steps.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

import styles from '#src/features/connections/ui/setup-guide/setup-guide.module.css';

/**
 * Props of {@link SetupGuide}: whether a key is connected.
 */
export interface SetupGuideProps {
  readonly connected: boolean;
}

/**
 * Options of {@link SetupGuide}.
 */
export interface SetupGuideOptions {
  /**
   * The props of the guide.
   */
  readonly props: SetupGuideProps;
}

/**
 * What the guide says while a key is connected: that it is set, and how to return to the conversation.
 */
const SetupGuideConnected = <Msg>(h: Html.H<Msg>) => {
  return [h.h2.id('guide-title').children('Your key is set'), h.p.children('Return to your ChatGPT conversation to continue.')];
};

/**
 * What the guide says while no key is connected: the steps to get one and connect it.
 */
const SetupGuideSteps = <Msg>(h: Html.H<Msg>) => {
  return [h.h2.id('guide-title').children('Get your key and connect it'), SetupSteps(h)];
};

/**
 * Guide under the connection card, ending with the link back to the library: the steps to get a BFL key and connect it
 * while no key is connected, and once one is, that it is set and how to return to the conversation.
 */
export const SetupGuide = <Msg>(h: Html.H<Msg>, options: SetupGuideOptions) => {
  const body = options.props.connected ? SetupGuideConnected(h) : SetupGuideSteps(h);

  return h.section
    .attr('aria-labelledby', 'guide-title')
    .class(styles.guide)
    .children(...body, h.a.attr('href', StudioRoute.print(StudioRoute.Library())).class(styles.returnLink).children('Back to your library'));
};
