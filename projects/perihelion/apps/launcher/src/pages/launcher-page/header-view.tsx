import { Function, Option } from 'effect';
import type { ReactElement, Ref } from 'react';

import type { LauncherHeader } from '#src/pages/launcher-page/launcher-view.ts';
import { ScreenButtons } from '#src/pages/launcher-page/screen-buttons.tsx';
import type { ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
import { ButtonCommand } from '#src/shared/ui/button.tsx';
import { Figure } from '#src/shared/ui/figure.tsx';
import { Header } from '#src/shared/ui/header.tsx';
import { Status } from '#src/shared/ui/status.tsx';

/**
 * Props of {@link HeaderView}: what the header holds, what it is worked with, and what opens the page about reports and
 * holds the line that does.
 */
interface HeaderViewProps {
  readonly hands: ScreenHands;
  readonly header: LauncherHeader;
  readonly linkRef: Ref<HTMLButtonElement>;
  readonly onReports: () => void;
}

/**
 * The header over a screen of the Launcher.
 */
export const HeaderView = ({ hands, header: { link, start, status }, linkRef, onReports }: HeaderViewProps): ReactElement => {
  return (
    <Header
      link={Option.isSome(link) && <ButtonCommand buttonRef={linkRef} isBusy={false} label={link.value} look="quiet" onPress={onReports} size="small" />}
      status={Option.match(status, {
        onNone: Function.constNull,
        onSome: ({ figure, text }) => {
          return <Status figure={Option.isSome(figure) && <Figure isDecorative={false} part={figure.value.part} text={figure.value.text} />} text={text} />;
        },
      })}
      step={<ScreenButtons actions={Option.toArray(start)} hands={hands} place="header" />}
    />
  );
};
