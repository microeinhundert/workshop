import type { Html } from '@effect/ui/html';
import { Eyebrow } from '@studio/ui/primitives/eyebrow/eyebrow.ts';

import { SetupSteps } from '#src/features/connections/ui/setup-steps/setup-steps.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

import styles from '#src/features/connections/ui/setup-guide/setup-guide.module.css';

/**
 * Guide explaining how to get a BFL key, connect it and return to the conversation, ending with the link back to the
 * library.
 */
export const SetupGuide = <Msg>(h: Html.H<Msg>) => {
  return h.section
    .attr('aria-labelledby', 'guide-title')
    .class(styles.guide)
    .children(
      Eyebrow(h).class(styles.eyebrow).children('A moment to set up'),
      h.h2.id('guide-title').children('Then, back to the ideas.'),
      SetupSteps(h),
      h.a.attr('href', StudioRoute.print(StudioRoute.Library())).class(styles.returnLink).children('Back to your library'),
    );
};
