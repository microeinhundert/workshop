import { Array, Function } from 'effect';
import { type ReactElement, type ReactNode, type Ref, useId } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { type LauncherScreen, type ScreenCommand, ScreenProgress } from '#src/pages/launcher-page/screen-parts.ts';
import { SHOW_SECONDS, showTime } from '#src/pages/launcher-page/show-time.ts';
import { ActionButton } from '#src/shared/ui/action-button.tsx';

/**
 * Props of {@link PanelWords}: the screen, where the Show is, and what is done with the title once it is there.
 */
interface PanelWordsProps {
  readonly screen: LauncherScreen;
  /**
   * The moment the timeline shows, in seconds, on a screen that has one.
   */
  readonly seconds: number | undefined;
  readonly titleRef?: Ref<HTMLHeadingElement>;
}

/**
 * Props of {@link PanelControls}: the screen, what stands before its buttons, whether a command is under way, and what
 * a button does.
 */
interface PanelControlsProps {
  readonly isBusy: boolean;
  readonly onCommand: (command: ScreenCommand) => void;
  readonly player?: ReactNode;
  readonly screen: LauncherScreen;
}

/**
 * Props of {@link ShowPlayer}: whether the Show plays, and what plays and pauses it.
 */
interface ShowPlayerProps extends Pick<Transport, 'isPlaying'> {
  readonly onTurn: () => void;
}

/**
 * The figure that ends a title: how much of a download has arrived, or where the Show is, which the timeline says to a
 * screen reader.
 */
const PanelFigure = ({ screen, seconds = 0 }: Pick<PanelWordsProps, 'screen' | 'seconds'>) => {
  return ScreenProgress.match(screen.progress, {
    Download: ({ part, percent }) => {
      return (
        <p className="panel-figure" data-part={part}>
          {percent}
        </p>
      );
    },
    None: Function.constNull,
    Show: () => {
      return (
        <p aria-hidden="true" className="panel-figure" data-part={seconds / SHOW_SECONDS}>
          {showTime(seconds)}
        </p>
      );
    },
    Work: Function.constNull,
  });
};

/**
 * What a screen says: its title, how far a download or the Show is, and what that means for the person. A screen reader
 * that follows the focus to the title reads the rest with it.
 */
export const PanelWords = ({ screen, seconds, titleRef }: PanelWordsProps): ReactElement => {
  const textId = useId();
  const { progress, text, title } = screen;
  const [first, second] = title;

  return (
    <>
      <div className="panel-head">
        <h1 aria-describedby={textId} ref={titleRef} tabIndex={-1}>
          <span className="panel-line">{first}</span> <span className="panel-line">{second}</span>
        </h1>
        <PanelFigure screen={screen} seconds={seconds} />
      </div>
      <p className="panel-text" id={textId}>
        {text}
      </p>
      {ScreenProgress.guards.Download(progress) && <p className="panel-amount">{progress.amount}</p>}
    </>
  );
};

/**
 * What plays and pauses the Show.
 */
export const ShowPlayer = ({ isPlaying, onTurn }: ShowPlayerProps): ReactElement => {
  return <ActionButton isBusy={false} label={isPlaying ? 'Pause' : 'Play'} look="main" onPress={onTurn} />;
};

/**
 * What a person can do on a screen: the main step first.
 */
export const PanelControls = ({ isBusy, onCommand, player, screen }: PanelControlsProps): ReactElement => {
  return (
    <div className="panel-controls">
      {player}
      {Array.map(screen.actions, ({ command, isMain, label }) => {
        return (
          <ActionButton
            isBusy={isBusy}
            key={command}
            label={label}
            look={isMain ? 'main' : 'other'}
            onPress={() => {
              onCommand(command);
            }}
          />
        );
      })}
    </div>
  );
};
