import { Option } from 'effect';
import { type ReactElement, type Ref, useId } from 'react';

import { QuestionView } from '#src/pages/launcher-page/question-view.tsx';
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
 * Props of {@link PageBody}: the screen, and what it is worked with.
 */
interface PageBodyProps {
  readonly hands: ScreenHands;
  readonly screen: PageScreen;
}

/**
 * Props of {@link PageView}: the screen, what it is worked with, and what holds its title.
 */
interface PageViewProps extends PageBodyProps {
  readonly titleRef: Ref<HTMLHeadingElement>;
}

/**
 * What stands below the rule of a page: what it asks for, and otherwise what is to be known.
 */
const PageBody = ({ hands, screen: { caption, facts, question } }: PageBodyProps) => {
  if (Option.isSome(question)) {
    return <QuestionView hands={hands} question={question.value} />;
  }

  return <FactList caption={caption} facts={facts} />;
};

/**
 * A screen of the Launcher as a page. Its title is described by what is read with it, and not by what is filled in,
 * which says itself what it is.
 */
export const PageView = ({ hands, screen, titleRef }: PageViewProps): ReactElement => {
  const factsAnchor = useId();
  const leadAnchor = useId();
  const { actions, lead, note, question, title, tone } = screen;

  return (
    <Page
      actions={<ScreenButtons actions={actions} hands={hands} place="page" />}
      facts={<PageBody hands={hands} screen={screen} />}
      factsAnchor={factsAnchor}
      lead={<Lead lines={lead} tone="plain" />}
      leadAnchor={leadAnchor}
      note={<ScreenNote note={note} refusal={hands.refusal} />}
      title={
        <Title describedBy={Option.isSome(question) ? leadAnchor : `${leadAnchor} ${factsAnchor}`} titleRef={titleRef} tone={tone}>
          <Lines lines={title} />
        </Title>
      }
    />
  );
};
