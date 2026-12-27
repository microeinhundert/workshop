import { Function, Option } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { commandForm, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { PanelControls, PanelWords, ShowPlayer } from '#src/pages/launcher-page/panel-parts.tsx';
import { type LauncherScreen, ScreenLine } from '#src/pages/launcher-page/screen-parts.ts';
import { ShowTimeline } from '#src/pages/launcher-page/show-timeline.tsx';
import { type CommandSender, useCommand } from '#src/pages/launcher-page/use-command.ts';
import { useShowPosition } from '#src/pages/launcher-page/use-show-position.ts';
import { TroubleIcon } from '#src/shared/ui/icons.tsx';

/**
 * Props of {@link ScreenPanel}: the screen it shows.
 */
interface ScreenPanelProps {
  readonly screen: LauncherScreen;
}

/**
 * Props of {@link PanelFrame}: the screen, what sends its commands, what stands on its line, and what stands before
 * its buttons.
 */
interface PanelFrameProps extends ScreenPanelProps {
  readonly commands: CommandSender;
  readonly line: ReactNode;
  readonly player: ReactNode;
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
 * What became of a refused command, until the next one is sent. It stands above everything the screen says, so it hides
 * none of it, a warning least of all, and moves none of it from its place.
 */
const RefusalNotice = ({ refusal }: Pick<CommandSender, 'refusal'>) => {
  return (
    <div className="panel-notice" role="status">
      {Option.isSome(refusal) && (
        <p>
          <TroubleIcon />
          {refusal.value}
        </p>
      )}
    </div>
  );
};

/**
 * What every screen shares: its words, its line and its buttons, each of which keeps its place from one screen to the
 * next.
 */
const PanelFrame = ({ commands, line, player, screen }: PanelFrameProps) => {
  return (
    <div className="panel">
      <RefusalNotice refusal={commands.refusal} />
      <PanelWords screen={screen} titleRef={focusTitle} />
      <div className="panel-line">{line}</div>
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
const ShowPanel = ({ screen, transport }: ShowPanelProps) => {
  const commands = useCommand();
  const { isPlaying } = transport;

  const { hold, release, seconds, turn } = useShowPosition(transport, {
    isRefused: Option.isSome(commands.refusal),
    move: (next) => {
      return commands.send(transportForm(next));
    },
  });

  return <PanelFrame commands={commands} line={<ShowTimeline isPlaying={isPlaying} onHold={hold} onRelease={release} seconds={seconds} />} player={<ShowPlayer isPlaying={isPlaying} onTurn={turn} seconds={seconds} />} screen={screen} />;
};

/**
 * What a screen reader reads of the work the window's line shows.
 */
const WorkProgress = ({ screen }: ScreenPanelProps) => {
  return ScreenLine.match(screen.line, {
    Done: Function.constNull,
    Download: ({ part }) => {
      return <progress aria-label={screen.title} max={1} value={part} />;
    },
    None: Function.constNull,
    Show: Function.constNull,
    Work: () => {
      return <progress aria-label={screen.title} />;
    },
  });
};

/**
 * The panel of a screen without a Show.
 */
const WorkPanel = ({ screen }: ScreenPanelProps) => {
  const commands = useCommand();

  return <PanelFrame commands={commands} line={<WorkProgress screen={screen} />} player={null} screen={screen} />;
};

/**
 * What a screen says and what the person can do there, below the picture.
 */
export const ScreenPanel = ({ screen }: ScreenPanelProps): ReactElement => {
  const { line } = screen;

  if (ScreenLine.guards.Show(line)) {
    return <ShowPanel screen={screen} transport={line} />;
  }

  return <WorkPanel screen={screen} />;
};
