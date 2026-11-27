import { Eyebrow } from '@studio/ui/components/eyebrow/eyebrow.tsx';

import { SetupSteps } from '#src/features/connections/ui/setup-steps/setup-steps.remix.tsx';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

import styles from '#src/features/connections/ui/setup-guide/setup-guide.module.css';

/**
 * Guide explaining how to get a BFL key, connect it and return to the conversation.
 */
export const SetupGuide = () => {
  return () => {
    return (
      <section aria-labelledby="guide-title" class={styles.guide}>
        <Eyebrow class={styles.eyebrow} text="A moment to set up" />
        <h2 id="guide-title">Then, back to the ideas.</h2>
        <SetupSteps />
        <a class={styles.returnLink} data-rmx-prefetch="intent" href={studioRoutes.pages.library.href()}>
          Back to your library
        </a>
      </section>
    );
  };
};
