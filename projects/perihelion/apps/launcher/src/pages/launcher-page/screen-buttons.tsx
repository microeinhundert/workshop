import { LookupTable } from '@microeinhundert/effect-kit';
import { Array } from 'effect';
import type { ReactElement } from 'react';

import type { ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
import type { LauncherScreen, ScreenAction } from '#src/pages/launcher-page/screen-parts.ts';
import { Button, type ButtonLook, type ButtonSize } from '#src/shared/ui/button.tsx';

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
  readonly hands: ScreenHands;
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
 * What a person can do in a place, in the order of the screen.
 */
export const ScreenButtons = ({ actions, hands: { busyCommands, onCommand }, place }: ScreenButtonsProps): ReactElement => {
  return (
    <>
      {Array.map(actions, ({ command, label, rank }) => {
        return (
          <Button
            buttonRef={null}
            isBusy={Array.contains(busyCommands, command)}
            key={command}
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
