import { Function, Option } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { commandForm, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { PanelControls, PanelWords, ShowPlayer } from '#src/pages/launcher-page/panel-parts.tsx';
import { isAtReports } from '#src/pages/launcher-page/reports-focus.ts';
import { type LauncherScreen, ScreenProgress, titleOf } from '#src/pages/launcher-page/screen-parts.ts';
import { ShowTimeline } from '#src/pages/launcher-page/show-timeline.tsx';
import type { CommandSender } from '#src/pages/launcher-page/use-command.ts';
import { useShowPosition } from '#src/pages/launcher-page/use-show-position.ts';

/**
 * Props of {@link ScreenPanel}: the screen it shows, and what sends its commands.
 */
interface ScreenPanelProps {
  readonly commands: CommandSender;
  readonly screen: LauncherScreen;
}

/**
 * Props of {@link PanelFrame}: the screen, what sends its commands, what says how far it is, and what stands before its
 * buttons.
 */
interface PanelFrameProps extends ScreenPanelProps {
  readonly player?: ReactNode;
  readonly progress: ReactNode;
}

/**
 * Props of {@link ShowPanel}: the screen, and where the Stage last said the Show is.
 */
interface ShowPanelProps extends ScreenPanelProps {
  readonly transport: Transport;
}

/**
 * Moves the focus to the title of a screen as it appears, so the keyboard and a screen reader follow the change: the
 * button that led to it is gone by then. A person who is at the reports stays there: the screen changes by itself
 * below them.
 */
const focusTitle = (title: HTMLHeadingElement | null) => {
  if (!isAtReports()) {
    title?.focus();
  }
};

/**
 * What every screen shares: its words and its buttons, each of which keeps its place from one screen to the next.
 */
const PanelFrame = ({ commands, player, progress, screen }: PanelFrameProps) => {
  return (
    <div className="panel" data-screen={screen.key}>
      <PanelWords screen={screen} titleRef={focusTitle} />
      {progress}
      <PanelControls
        isBusy={commands.isBusy}
        onCommand={(command) => {
          void commands.send(commandForm(command));
        }}
        player={player}
        screen={screen}
      />
    </div>
  );
};

/**
 * The panel of a Show that can play: its timeline, and what plays and pauses it.
 */
const ShowPanel = ({ commands, screen, transport }: ShowPanelProps) => {
  const { hold, release, seconds, turn } = useShowPosition(transport, {
    isRefused: Option.isSome(commands.refusal),
    move: (next) => {
      return commands.send(transportForm(next));
    },
  });

  const { isPlaying } = transport;

  // The figure in the title says the moment the timeline shows, which is ahead of the last one the Stage has told.
  const shown = {
    ...screen,
    progress: ScreenProgress.cases.Show.make({
      isPlaying,
      seconds,
    }),
  };

  return <PanelFrame commands={commands} player={<ShowPlayer isPlaying={isPlaying} onTurn={turn} />} progress={<ShowTimeline onHold={hold} onRelease={release} seconds={seconds} />} screen={shown} />;
};

/**
 * What a screen reader reads of the work the name's light shows.
 */
const WorkProgress = ({ screen }: Pick<ScreenPanelProps, 'screen'>) => {
  return ScreenProgress.match(screen.progress, {
    Download: ({ part }) => {
      return <progress aria-label={titleOf(screen)} max={1} value={part} />;
    },
    None: Function.constNull,
    Show: Function.constNull,
    Work: () => {
      return <progress aria-label={titleOf(screen)} />;
    },
  });
};

/**
 * What a screen says and what the person can do there, below the name.
 */
export const ScreenPanel = ({ commands, screen }: ScreenPanelProps): ReactElement => {
  const { progress } = screen;

  if (ScreenProgress.guards.Show(progress)) {
    return <ShowPanel commands={commands} screen={screen} transport={progress} />;
  }

  return <PanelFrame commands={commands} progress={<WorkProgress screen={screen} />} screen={screen} />;
};
