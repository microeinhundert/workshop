import { SetupSteps } from '@/features/connections/ui/setup-steps';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { Eyebrow } from '@/shared/ui/eyebrow';

import styles from '@/features/connections/ui/setup-guide.module.css';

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
