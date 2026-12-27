import { type ReactElement, type Ref, useId } from 'react';

import { ScreenButtons } from '#src/pages/launcher-page/screen-buttons.tsx';
import type { ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
import { ScreenNote } from '#src/pages/launcher-page/screen-note.tsx';
import type { PageScreen } from '#src/pages/launcher-page/screen-parts.ts';
import { FactList } from '#src/shared/ui/fact-list.tsx';
import { Lead } from '#src/shared/ui/lead.tsx';
import { Lines } from '#src/shared/ui/lines.tsx';
import { Page } from '#src/shared/ui/page.tsx';
import { Title } from '#src/shared/ui/title.tsx';

/**
 * Props of {@link PageView}: the screen, what it is worked with, and what holds its title.
 */
interface PageViewProps {
  readonly hands: ScreenHands;
  readonly screen: PageScreen;
  readonly titleRef: Ref<HTMLHeadingElement>;
}

/**
 * A screen of the Launcher as a page.
 */
export const PageView = ({ hands, screen, titleRef }: PageViewProps): ReactElement => {
  const factsAnchor = useId();
  const leadAnchor = useId();
  const { actions, caption, facts, lead, note, title, tone } = screen;

  return (
    <Page
      actions={<ScreenButtons actions={actions} hands={hands} place="page" />}
      facts={<FactList caption={caption} facts={facts} />}
      factsAnchor={factsAnchor}
      lead={<Lead lines={lead} tone="plain" />}
      leadAnchor={leadAnchor}
      note={<ScreenNote note={note} refusal={hands.refusal} />}
      title={
        <Title describedBy={`${leadAnchor} ${factsAnchor}`} titleRef={titleRef} tone={tone}>
          <Lines lines={title} />
        </Title>
      }
    />
  );
};
