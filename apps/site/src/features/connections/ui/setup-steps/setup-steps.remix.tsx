import { SetupStep } from '#src/features/connections/ui/setup-step/setup-step.remix.tsx';

import styles from '#src/features/connections/ui/setup-steps/setup-steps.module.css';

/**
 * The three numbered steps of the setup guide: get a key, connect it, continue in ChatGPT.
 */
export const SetupSteps = () => {
  return () => {
    return (
      <ol class={styles.steps}>
        <SetupStep number="01" title="Get your API key">
          <p>
            Open the{' '}
            <a href="https://dashboard.bfl.ai/" rel="noopener" target="_blank">
              BFL Dashboard
            </a>
            , select your organization or project, and create an API key.
          </p>
        </SetupStep>
        <SetupStep number="02" title="Connect securely">
          <p>Ensure your BFL account has credits, then paste the key here. Verification doesn’t generate an image.</p>
        </SetupStep>
        <SetupStep number="03" title="Continue in ChatGPT">
          <p>Return to your conversation and say “BFL is connected.” Your drafts and references will be waiting.</p>
        </SetupStep>
      </ol>
    );
  };
};
