import { LookupTable } from '@microeinhundert/effect-kit';
import { Array } from 'effect';
import type { ReactElement } from 'react';

import type { ButtonHands } from '#src/pages/launcher-page/screen-hands.ts';
import type { LauncherScreen, ScreenAction, ScreenCommand } from '#src/pages/launcher-page/screen-parts.ts';
import { useButtonFocus } from '#src/pages/launcher-page/use-screen-focus.ts';
import { ButtonCommand, type ButtonLook, type ButtonSize } from '#src/shared/ui/button.tsx';

/**
 * Where buttons stand: on a poster, on a page, in the header, or in the details of its notice.
 */
type ButtonPlace = 'header' | 'notice' | LauncherScreen['kind'];

/**
 * How the buttons of a place look, by how much they ask to be pressed.
 */
type LooksByRank = { readonly [Rank in ScreenAction['rank']]: ButtonLook };

/**
 * Props of {@link ScreenButtons}: the buttons, where they stand, and what they are worked with.
 */
interface ScreenButtonsProps {
  readonly actions: readonly ScreenAction[];
  readonly hands: ButtonHands;
  readonly place: ButtonPlace;
}

/**
 * How buttons look in each place. A poster has room for one, which is as large as its title, and the header stays below
 * the page it stands over. The details of the notice are shown to whoever asks for them, and then say what to do.
 */
const LOOKS = LookupTable.make<ButtonPlace, LooksByRank>({
  header: {
    main: 'other',
    other: 'other',
    quiet: 'quiet',
  },
  notice: {
    main: 'main',
    other: 'other',
    quiet: 'quiet',
  },
  page: {
    main: 'main',
    other: 'other',
    quiet: 'quiet',
  },
  poster: {
    main: 'slab',
    other: 'quiet',
    quiet: 'quiet',
  },
});

/**
 * How large the buttons of a place are.
 */
const SIZES = LookupTable.make<ButtonPlace, ButtonSize>({
  header: 'small',
  notice: 'small',
  page: 'normal',
  poster: 'normal',
});

/**
 * The buttons of a place in the order they are read, and so reached: that of the
 * screen, or the other way round on a poster, whose slab stands at its right edge.
 */
const inOrder = (actions: readonly ScreenAction[], place: ButtonPlace): readonly ScreenAction[] => {
  if (place !== 'poster') {
    return actions;
  }

  return Array.reverse(actions);
};

/**
 * The commands that take turns on one button, which keeps the focus as it says the other.
 */
const TURNS: readonly ScreenCommand[] = ['pause', 'play'];

/**
 * What React knows the button of a command by.
 */
const keyOf = (command: ScreenCommand): string => {
  if (Array.contains(TURNS, command)) {
    return 'turn';
  }

  return command;
};

/**
 * What a person can do in a place.
 */
export const ScreenButtons = ({ actions, hands: { busyCommands, onCommand }, place }: ScreenButtonsProps): ReactElement => {
  const refOf = useButtonFocus();

  return (
    <>
      {Array.map(inOrder(actions, place), ({ command, label, rank }) => {
        return (
          <ButtonCommand
            buttonRef={refOf(rank)}
            isBusy={Array.contains(busyCommands, command)}
            key={keyOf(command)}
            label={label}
            look={LOOKS.get(place)[rank]}
            onPress={() => {
              onCommand(command);
            }}
            size={SIZES.get(place)}
          />
        );
      })}
    </>
  );
};
