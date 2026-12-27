import { Array, Function, Match } from 'effect';
import { type ReactElement, type ReactNode, type Ref, useId } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { type LauncherScreen, type ScreenAction, type ScreenCommand, ScreenLine, type ScreenSign } from '#src/pages/launcher-page/screen-parts.ts';
import { SHOW_SECONDS, showTime } from '#src/pages/launcher-page/show-time.ts';
import { ActionButton, type ActionLook } from '#src/shared/ui/action-button.tsx';
import { PauseIcon, PlayIcon, TroubleIcon, WarningIcon } from '#src/shared/ui/icons.tsx';

/**
 * Props of {@link PanelWords}: the screen, and what is done with its title once it is there.
 */
interface PanelWordsProps {
  readonly screen: LauncherScreen;
  readonly titleRef?: Ref<HTMLHeadingElement>;
}

/**
 * Props of {@link PanelControls}: the screen, what stands before its buttons, whether a command is under way, and what
 * a button does.
 */
interface PanelControlsProps {
  readonly isBusy: boolean;
  readonly onCommand: (command: ScreenCommand) => void;
  readonly player: ReactNode;
  readonly screen: LauncherScreen;
}

/**
 * Props of {@link ShowPlayer}: whether the Show plays, where it is, and what plays and pauses it.
 */
interface ShowPlayerProps extends Transport {
  readonly onTurn: () => void;
}

/**
 * The sign above a title, whose words say the same.
 */
const PanelSign = ({ sign }: { readonly sign: ScreenSign }) => {
  return Match.value(sign).pipe(
    Match.when('none', Function.constNull),
    Match.when('trouble', () => {
      return (
        <div className="panel-sign" data-sign="trouble">
          <TroubleIcon />
        </div>
      );
    }),
    Match.when('warning', () => {
      return (
        <div className="panel-sign" data-sign="warning">
          <WarningIcon />
        </div>
      );
    }),
    Match.exhaustive,
  );
};

/**
 * What a screen says: its sign, its title, how far a download is, and what that means for the person. A screen reader
 * that follows the focus to the title reads the rest with it.
 */
export const PanelWords = ({ screen, titleRef }: PanelWordsProps): ReactElement => {
  const textId = useId();
  const { line, sign, text, title } = screen;

  return (
    <>
      <PanelSign sign={sign} />
      <div className="panel-head">
        <h1 aria-describedby={textId} ref={titleRef} tabIndex={-1}>
          {title}
        </h1>
        {ScreenLine.guards.Download(line) && <p className="panel-figure">{line.percent}</p>}
      </div>
      <p className="panel-text" id={textId}>
        {text}
      </p>
    </>
  );
};

/**
 * What plays and pauses the Show, and beside it where the Show is.
 */
export const ShowPlayer = ({ isPlaying, onTurn, seconds }: ShowPlayerProps): ReactElement => {
  return (
    <>
      <ActionButton isBusy={false} label={isPlaying ? 'Pause' : 'Play'} look="play" onPress={onTurn}>
        {isPlaying ? <PauseIcon /> : <PlayIcon />}
      </ActionButton>
      <p aria-hidden="true" className="panel-amount">
        <span>{showTime(seconds)}</span> / {showTime(SHOW_SECONDS)}
      </p>
    </>
  );
};

/**
 * How much a button asks to be pressed: what closes the Stage stands apart from what goes on.
 */
const lookOf = ({ command, isMain }: ScreenAction): ActionLook => {
  if (isMain) {
    return 'main';
  }

  if (command !== 'stop') {
    return 'other';
  }

  return 'out';
};

/**
 * What a person can do on a screen, below its line: the steps on from the left, and the way out on the right.
 */
export const PanelControls = ({ isBusy, onCommand, player, screen }: PanelControlsProps): ReactElement => {
  const { actions, line } = screen;

  return (
    <div className="panel-controls">
      {player}
      {ScreenLine.guards.Download(line) && <p className="panel-amount">{line.amount}</p>}
      {Array.map(actions, (action) => {
        return (
          <ActionButton
            isBusy={isBusy}
            key={action.command}
            look={lookOf(action)}
            onPress={() => {
              onCommand(action.command);
            }}
          >
            {action.label}
          </ActionButton>
        );
      })}
    </div>
  );
};
