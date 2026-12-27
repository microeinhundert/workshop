import { Function, Option } from 'effect';
import type { ReactElement, Ref } from 'react';

import type { LauncherHeader } from '#src/pages/launcher-page/launcher-view.ts';
import { ScreenButtons } from '#src/pages/launcher-page/screen-buttons.tsx';
import type { ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
import type { StageNotice } from '#src/pages/launcher-page/stage-notice.ts';
import { Button } from '#src/shared/ui/button.tsx';
import { Figure } from '#src/shared/ui/figure.tsx';
import { Header } from '#src/shared/ui/header.tsx';
import { Notice } from '#src/shared/ui/notice.tsx';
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
 * Props of {@link StageNoticeView}: what is said of the installed Stage and of a newer one.
 */
interface StageNoticeViewProps {
  readonly notice: StageNotice;
}

/**
 * What the header says of the installed Stage and of a newer one.
 */
const StageNoticeView = ({ notice: { value, ...said } }: StageNoticeViewProps): ReactElement => {
  if (value.kind !== 'figure') {
    return <Notice {...said} light={value.light} value={value.text} />;
  }

  return <Notice {...said} light="none" value={<Figure isDecorative={false} part={value.part} text={value.text} />} />;
};

/**
 * The header over a screen of the Launcher.
 */
export const HeaderView = ({ hands, header: { link, notice, start, status }, linkRef, onReports }: HeaderViewProps): ReactElement => {
  return (
    <Header
      link={Option.isSome(link) && <Button buttonRef={linkRef} isBusy={false} label={link.value} look="quiet" onPress={onReports} size="small" />}
      notice={Option.isSome(notice) && <StageNoticeView notice={notice.value} />}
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
