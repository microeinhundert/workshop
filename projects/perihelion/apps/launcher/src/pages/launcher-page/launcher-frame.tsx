import { LookupTable } from '@microeinhundert/effect-kit';
import { Option } from 'effect';
import type { ReactElement, Ref } from 'react';

import { HeaderView } from '#src/pages/launcher-page/header-view.tsx';
import type { LauncherView } from '#src/pages/launcher-page/launcher-view.ts';
import { PageView } from '#src/pages/launcher-page/page-view.tsx';
import { PosterView } from '#src/pages/launcher-page/poster-view.tsx';
import { NO_HANDS, type ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
import type { LauncherScreen } from '#src/pages/launcher-page/screen-parts.ts';
import { Name, type NamePlace } from '#src/shared/ui/name.tsx';
import { type ScreenCurrency, type ScreenEntrance, WindowFrame } from '#src/shared/ui/window-frame.tsx';

/**
 * Props of {@link LauncherFrame}: everything the window shows, what it is worked with, and what holds the parts of it
 * that take the focus.
 */
interface LauncherFrameProps {
  readonly currency: ScreenCurrency;
  readonly hands: ScreenHands;
  /**
   * The screen that stood there before, none until the first change.
   */
  readonly leaving: Option.Option<LauncherScreen>;
  readonly linkRef: Ref<HTMLButtonElement>;
  readonly onReports: () => void;
  readonly titleRef: Ref<HTMLHeadingElement>;
  readonly view: LauncherView;
}

/**
 * Props of {@link ScreenView}: the screen, what it is worked with, and what holds its title.
 */
interface ScreenViewProps extends Pick<LauncherFrameProps, 'hands' | 'titleRef'> {
  readonly screen: LauncherScreen;
}

/**
 * Where the name stands beside a poster and beside a page.
 */
const NAME_PLACES = LookupTable.make<LauncherScreen['kind'], NamePlace>({
  page: 'cropped',
  poster: 'whole',
});

/**
 * One screen of the Launcher, in the layout the model chose for it.
 */
const ScreenView = ({ hands, screen, titleRef }: ScreenViewProps) => {
  if (screen.kind !== 'poster') {
    return <PageView hands={hands} screen={screen} titleRef={titleRef} />;
  }

  return <PosterView hands={hands} screen={screen} titleRef={titleRef} />;
};

/**
 * What the screen follows: the name, where it has to go to its other place first, or only the words before it.
 */
const entranceAfter = (leaving: Option.Option<LauncherScreen>, { kind }: LauncherScreen): ScreenEntrance => {
  const isTravelled = Option.exists(leaving, (before) => {
    return before.kind !== kind;
  });

  if (!isTravelled) {
    return 'words';
  }

  return 'travel';
};

/**
 * The whole window of the Launcher from plain values: no part of it asks for more than it is given.
 */
export const LauncherFrame = ({ currency, hands, leaving, linkRef, onReports, titleRef, view: { header, screen } }: LauncherFrameProps): ReactElement => {
  return (
    <WindowFrame
      currency={currency}
      entrance={entranceAfter(leaving, screen)}
      header={<HeaderView hands={hands} header={header} linkRef={linkRef} onReports={onReports} />}
      leaving={Option.isSome(leaving) && <ScreenView hands={NO_HANDS} screen={leaving.value} titleRef={null} />}
      name={<Name light={screen.light} place={NAME_PLACES.get(screen.kind)} />}
      onEscape={() => {
        hands.onCommand('close');
      }}
      screenKey={screen.key}
    >
      <ScreenView hands={hands} screen={screen} titleRef={titleRef} />
    </WindowFrame>
  );
};
