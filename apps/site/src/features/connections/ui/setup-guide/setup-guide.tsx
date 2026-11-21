import { Eyebrow } from '@studio/ui/components/eyebrow/eyebrow.tsx';

import { SetupSteps } from '#src/features/connections/ui/setup-steps/setup-steps.tsx';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

import styles from '#src/features/connections/ui/setup-guide/setup-guide.module.css';

/**
 * Guide explaining how to get a BFL key, connect it and return to the conversation.
 */
export const SetupGuide = () => {
  return () => {
    return (
      <section aria-labelledby="guide-title" class={styles.guide}>
        <Eyebrow class={styles.eyebrow} compact text="A MOMENT TO SET UP" />
        <h2 class={styles.title} id="guide-title">
          Then, back to the ideas.
        </h2>
        <SetupSteps />
        <a class={styles.returnLink} data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
          Explore your generations ↗
        </a>
      </section>
    );
  };
};
