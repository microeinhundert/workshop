import type { Handle, RemixNode } from 'remix/component';

import { studioRoutes } from '@/shared/ui/routes';

/**
 * Props of one numbered step of the setup guide.
 */
interface SetupStepProps {
  readonly children?: RemixNode;
  readonly number: string;
  readonly title: string;
}

/**
 * One numbered step of the setup guide.
 */
const SetupStep = (handle: Handle<SetupStepProps>) => {
  return () => {
    return (
      <li>
        <span aria-hidden="true" class="step-number">
          {handle.props.number}
        </span>
        <div>
          <h3>{handle.props.title}</h3>
          {handle.props.children}
        </div>
      </li>
    );
  };
};

/**
 * Guide explaining how to get a BFL key, connect it and return to the conversation.
 */
export const SetupGuide = () => {
  return () => {
    return (
      <section aria-labelledby="guide-title" class="connection-guide">
        <p class="eyebrow">A MOMENT TO SET UP</p>
        <h2 id="guide-title">Then, back to the ideas.</h2>
        <ol class="setup-steps">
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
        <a class="return-link" data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
          Explore your generations ↗
        </a>
      </section>
    );
  };
};
