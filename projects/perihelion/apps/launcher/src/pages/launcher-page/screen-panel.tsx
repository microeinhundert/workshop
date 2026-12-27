import { Function, Option } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { commandForm, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { PanelControls, PanelWords, ShowPlayer } from '#src/pages/launcher-page/panel-parts.tsx';
import { type LauncherScreen, ScreenProgress, titleOf } from '#src/pages/launcher-page/screen-parts.ts';
import { ShowTimeline } from '#src/pages/launcher-page/show-timeline.tsx';
import { type CommandSender, useCommand } from '#src/pages/launcher-page/use-command.ts';
import { useShowPosition } from '#src/pages/launcher-page/use-show-position.ts';

/**
 * Props of {@link ScreenPanel}: the screen it shows.
 */
interface ScreenPanelProps {
  readonly screen: LauncherScreen;
}

/**
 * Props of {@link PanelFrame}: the screen, what sends its commands, what says how far it is, what stands before its
 * buttons, and where the Show is.
 */
interface PanelFrameProps extends ScreenPanelProps {
  readonly commands: CommandSender;
  readonly player?: ReactNode;
  readonly progress: ReactNode;
  readonly seconds?: number;
}

/**
 * Props of {@link ShowPanel}: the screen, and where the Stage last said the Show is.
 */
interface ShowPanelProps extends ScreenPanelProps {
  readonly transport: Transport;
}

/**
 * Moves the focus to the title of a screen as it appears, so the keyboard and a screen reader follow the change: the
 * button that led to it is gone by then.
 */
const focusTitle = (title: HTMLHeadingElement | null) => {
  title?.focus();
};

/**
 * What became of a refused command, until the next one is sent. It is pasted over the poster where nothing is written,
 * so it hides none of what the screen says, a warning least of all, and moves none of it from its place.
 */
const RefusalNotice = ({ refusal }: Pick<CommandSender, 'refusal'>) => {
  return (
    <div className="panel-notice" role="status">
      {Option.isSome(refusal) && <p>{refusal.value}</p>}
    </div>
  );
};

/**
 * What every screen shares: its words and its buttons, each of which keeps its place from one screen to the next.
 */
const PanelFrame = ({ commands, player, progress, screen, seconds }: PanelFrameProps) => {
  return (
    <div className="panel" data-closing={commands.isClosing} data-screen={screen.key}>
      <PanelWords screen={screen} seconds={seconds} titleRef={focusTitle} />
      {progress}
      <PanelControls
        isBusy={commands.isBusy}
        onCommand={(command) => {
          void commands.send(commandForm(command));
        }}
        player={player}
        screen={screen}
      />
      <RefusalNotice refusal={commands.refusal} />
    </div>
  );
};

/**
 * The panel of a Show that can play: its timeline, and what plays and pauses it.
 */
const ShowPanel = ({ screen, transport }: ShowPanelProps) => {
  const commands = useCommand();

  const { hold, release, seconds, turn } = useShowPosition(transport, {
    isRefused: Option.isSome(commands.refusal),
    move: (next) => {
      return commands.send(transportForm(next));
    },
  });

  return <PanelFrame commands={commands} player={<ShowPlayer isPlaying={transport.isPlaying} onTurn={turn} />} progress={<ShowTimeline onHold={hold} onRelease={release} seconds={seconds} />} screen={screen} seconds={seconds} />;
};

/**
 * What a screen reader reads of the work the name's light shows.
 */
const WorkProgress = ({ screen }: ScreenPanelProps) => {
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
 * The panel of a screen without a Show.
 */
const WorkPanel = ({ screen }: ScreenPanelProps) => {
  const commands = useCommand();

  return <PanelFrame commands={commands} progress={<WorkProgress screen={screen} />} screen={screen} />;
};

/**
 * What a screen says and what the person can do there, below the name.
 */
export const ScreenPanel = ({ screen }: ScreenPanelProps): ReactElement => {
  const { progress } = screen;

  if (ScreenProgress.guards.Show(progress)) {
    return <ShowPanel screen={screen} transport={progress} />;
  }

  return <WorkPanel screen={screen} />;
};
