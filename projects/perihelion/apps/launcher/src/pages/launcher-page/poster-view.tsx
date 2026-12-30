import { Array, Function, Option } from 'effect';
import { type ReactElement, type Ref, useId } from 'react';

import { ScreenButtons } from '#src/pages/launcher-page/screen-buttons.tsx';
import { figureOf } from '#src/pages/launcher-page/screen-figure.ts';
import type { ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
import { ScreenNote } from '#src/pages/launcher-page/screen-note.tsx';
import { type PosterScreen, ScreenProgress } from '#src/pages/launcher-page/screen-parts.ts';
import { openingPart, SHOW_SECONDS, showTime } from '#src/pages/launcher-page/show-time.ts';
import { Figure } from '#src/shared/ui/figure.tsx';
import { HiddenProgress } from '#src/shared/ui/hidden-progress.tsx';
import { Lead } from '#src/shared/ui/lead.tsx';
import { Poster } from '#src/shared/ui/poster.tsx';
import { Timeline } from '#src/shared/ui/timeline.tsx';
import { Title } from '#src/shared/ui/title.tsx';

/**
 * Props of the parts of {@link PosterView}: the screen, and what it is worked with.
 */
interface PosterPartProps {
  readonly hands: ScreenHands;
  readonly screen: PosterScreen;
}

/**
 * Props of {@link PosterView}: the screen, what it is worked with, and what holds its title.
 */
interface PosterViewProps extends PosterPartProps {
  readonly titleRef: Ref<HTMLHeadingElement>;
}

/**
 * Props of {@link PosterSentences}: what is said, a sentence each.
 */
interface PosterSentencesProps {
  readonly sentences: readonly string[];
}

/**
 * The sentences of a poster beside each other, of which the first is read first.
 */
const PosterSentences = ({ sentences }: PosterSentencesProps) => {
  return Array.map(sentences, (sentence, index) => {
    return <Lead key={sentence} lines={[sentence]} tone={index === 0 ? 'plain' : 'quiet'} />;
  });
};

/**
 * What lies over the name: the timeline of a Show, or what a screen reader reads of the work its light shows.
 */
const PosterProgress = ({ hands: { onCancel, onHold, onRelease }, screen: { progress, title } }: PosterPartProps) => {
  return ScreenProgress.match(progress, {
    Download: ({ part }) => {
      return <HiddenProgress label={title} part={Option.some(part)} />;
    },
    None: Function.constNull,
    Opening: ({ secondsLeft }) => {
      return <HiddenProgress label={title} part={Option.some(openingPart(secondsLeft))} />;
    },
    Show: ({ seconds }) => {
      return <Timeline end={SHOW_SECONDS} label="Moment of the Show" now={seconds} onCancel={onCancel} onHold={onHold} onRelease={onRelease} text={`${showTime(seconds)} of ${showTime(SHOW_SECONDS)}`} />;
    },
    Work: () => {
      return <HiddenProgress label={title} part={Option.none()} />;
    },
  });
};

/**
 * How far a download or the Show is, at the end of the title. The timeline says the latter to a screen reader.
 */
const PosterFigure = ({ screen: { progress } }: Pick<PosterPartProps, 'screen'>) => {
  return Option.match(figureOf(progress), {
    onNone: Function.constNull,
    onSome: ({ part, text }) => {
      return <Figure isDecorative={ScreenProgress.guards.Show(progress)} part={part} text={text} />;
    },
  });
};

/**
 * What a poster says: its sentences and what has arrived of a
 * download, or in their place what became of a refused command.
 */
const PosterWords = ({ hands: { refusal }, screen: { progress, words } }: PosterPartProps) => {
  if (Option.isSome(refusal)) {
    return null;
  }

  return (
    <>
      <PosterSentences sentences={words} />
      {ScreenProgress.guards.Download(progress) && <Lead lines={[progress.amount]} tone="amount" />}
    </>
  );
};

/**
 * A screen of the Launcher as a poster.
 */
export const PosterView = ({ hands, screen, titleRef }: PosterViewProps): ReactElement => {
  const wordsAnchor = useId();
  const { actions, title } = screen;

  return (
    <Poster
      actions={<ScreenButtons actions={actions} hands={hands} place="poster" />}
      alert={<ScreenNote note={Option.none()} refusal={hands.refusal} />}
      figure={<PosterFigure screen={screen} />}
      timeline={<PosterProgress hands={hands} screen={screen} />}
      title={
        <Title describedBy={wordsAnchor} titleRef={titleRef} tone="plain">
          {title}
        </Title>
      }
      words={<PosterWords hands={hands} screen={screen} />}
      wordsAnchor={wordsAnchor}
    />
  );
};
