import { Array, Function, Option } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { commandForm, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { type LauncherScreen, ScreenLine } from '#src/pages/launcher-page/screen-parts.ts';
import { ShowTimeline } from '#src/pages/launcher-page/show-timeline.tsx';
import { type CommandSender, useCommand } from '#src/pages/launcher-page/use-command.ts';
import { useShowPosition } from '#src/pages/launcher-page/use-show-position.ts';
import { ActionButton } from '#src/shared/ui/action-button.tsx';
import { PauseIcon, PlayIcon } from '#src/shared/ui/icons.tsx';

/**
 * Props of {@link ScreenPanel}: the screen it shows.
 */
interface ScreenPanelProps {
  readonly screen: LauncherScreen;
}

/**
 * Props of {@link PanelFrame}: the screen, what sends its commands, the line above its words, and what stands before
 * its buttons, where the screen has them.
 */
interface PanelFrameProps extends ScreenPanelProps {
  readonly beforeActions?: ReactNode;
  readonly commands: CommandSender;
  readonly line?: ReactNode;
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
 * The words of a screen, in whose place those of a refused command stand until the next one is sent.
 */
const PanelWords = ({ refusal, text }: { readonly refusal: Option.Option<string>; readonly text: string }) => {
  return (
    <div className="panel-words">
      {Option.isNone(refusal) && <p>{text}</p>}
      <p role="status">{Option.getOrNull(refusal)}</p>
    </div>
  );
};

/**
 * The buttons of a screen that send its commands.
 */
const PanelActions = ({ commands, screen }: PanelFrameProps) => {
  return Array.map(screen.actions, ({ command, isMain, label }) => {
    return (
      <ActionButton
        isBusy={commands.isBusy}
        isMain={isMain}
        key={command}
        onPress={() => {
          commands.send(commandForm(command));
        }}
      >
        {label}
      </ActionButton>
    );
  });
};

/**
 * What every screen shares: its line, its words and its buttons, which stand on the window's lower edge, so the words
 * and the main button keep their places from one screen to the next.
 */
const PanelFrame = ({ beforeActions, commands, line, screen }: PanelFrameProps) => {
  return (
    <div className="panel">
      <div className="panel-line">{line}</div>
      <h1 className="text-xl font-semibold" ref={focusTitle} tabIndex={-1}>
        {screen.title}
      </h1>
      <PanelWords refusal={commands.refusal} text={screen.text} />
      <div className="panel-actions">
        {beforeActions}
        <PanelActions commands={commands} screen={screen} />
      </div>
    </div>
  );
};

/**
 * What the button that plays and pauses the Show says.
 */
const PlayWords = ({ isPlaying }: Pick<Transport, 'isPlaying'>) => {
  if (isPlaying) {
    return (
      <>
        <PauseIcon />
        Pause
      </>
    );
  }

  return (
    <>
      <PlayIcon />
      Play
    </>
  );
};

/**
 * The panel of a Show that can play: its timeline, and the button that plays and pauses it.
 */
const ShowPanel = ({ screen, transport }: ShowPanelProps) => {
  const commands = useCommand();
  const { isPlaying } = transport;

  /**
   * Asks the Stage to play or pause the Show, from the moment given.
   */
  const setTransport = (next: Transport) => {
    commands.send(transportForm(next));
  };

  const { hold, release, seconds } = useShowPosition(transport, (sought) => {
    setTransport({
      isPlaying,
      seconds: sought,
    });
  });

  /**
   * Plays the paused Show, or pauses the playing one, where it is.
   */
  const turn = () => {
    setTransport({
      isPlaying: !isPlaying,
      seconds,
    });
  };

  const playButton = (
    <ActionButton isBusy={false} isMain onPress={turn}>
      <PlayWords isPlaying={isPlaying} />
    </ActionButton>
  );

  return <PanelFrame beforeActions={playButton} commands={commands} line={<ShowTimeline onHold={hold} onRelease={release} seconds={seconds} />} screen={screen} />;
};

/**
 * The line of a screen without a Show.
 */
const WorkLine = ({ screen }: ScreenPanelProps) => {
  return ScreenLine.match(screen.line, {
    Download: ({ amount, part, percent }) => {
      return (
        <div className="w-full">
          <progress aria-label={screen.title} max={1} value={part} />
          <p className="line-words">
            <span>{amount}</span>
            <span>{percent}</span>
          </p>
        </div>
      );
    },
    None: Function.constNull,
    Show: Function.constNull,
    Work: () => {
      return <progress aria-label={screen.title} />;
    },
  });
};

/**
 * The panel of a screen without a Show. Where there is nothing to press, its line stands where the buttons would, so
 * that place is not left empty for as long as a download takes.
 */
const WorkPanel = ({ screen }: ScreenPanelProps) => {
  const commands = useCommand();

  const line = WorkLine({
    screen,
  });

  if (Array.isReadonlyArrayEmpty(screen.actions)) {
    return <PanelFrame beforeActions={line} commands={commands} screen={screen} />;
  }

  return <PanelFrame commands={commands} line={line} screen={screen} />;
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
