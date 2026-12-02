import type { Html } from '@effect/ui/html';

import { SetupStep } from '#src/features/connections/ui/setup-step/setup-step.ts';

import styles from '#src/features/connections/ui/setup-steps/setup-steps.module.css';

/**
 * The first step: where to create a key, linking to the BFL Dashboard in a new tab.
 */
const SetupStepsKeyStep = <Msg>(h: Html.H<Msg>) => {
  return SetupStep(h, {
    explanation: h.p.children(
      'Open the ',
      h.a
        .attrs({
          href: 'https://dashboard.bfl.ai/',
          rel: 'noopener',
          target: '_blank',
        })
        .children('BFL Dashboard'),
      ', select your organization or project, and create an API key.',
    ),
    props: {
      number: '01',
      title: 'Get your API key',
    },
  });
};

/**
 * The three numbered steps of the setup guide: get a key, connect it, continue in ChatGPT.
 */
export const SetupSteps = <Msg>(h: Html.H<Msg>) => {
  return h.ol.class(styles.steps).children(
    SetupStepsKeyStep(h),
    SetupStep(h, {
      explanation: h.p.children('Ensure your BFL account has credits, then paste the key here. Verification doesn’t generate an image.'),
      props: {
        number: '02',
        title: 'Connect securely',
      },
    }),
    SetupStep(h, {
      explanation: h.p.children('Return to your conversation and say “BFL is connected.” Your drafts and references will be waiting.'),
      props: {
        number: '03',
        title: 'Continue in ChatGPT',
      },
    }),
  );
};
