import { Array, Function, Option } from 'effect';
import type { ReactElement, Ref } from 'react';

import { copyText } from '#src/pages/launcher-page/copy-text.ts';
import type { LauncherNotice } from '#src/pages/launcher-page/launcher-notice.ts';
import type { LauncherHeader } from '#src/pages/launcher-page/launcher-view.ts';
import { ScreenButtons } from '#src/pages/launcher-page/screen-buttons.tsx';
import type { ButtonHands, ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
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
 * Props of {@link LauncherNoticeView}: what is said of what is installed and of what is newer, and what its button is
 * worked with.
 */
interface LauncherNoticeViewProps {
  readonly hands: ButtonHands;
  readonly notice: LauncherNotice;
}

/**
 * What the header says of what is installed and of what is newer.
 */
const LauncherNoticeView = ({ hands, notice: { parts, value, ...said } }: LauncherNoticeViewProps): ReactElement => {
  const shared = {
    ...said,
    copy: copyText,
    parts: Array.map(parts, ({ action, details, key }) => {
      return {
        action: Option.isSome(action) && <ScreenButtons actions={[action.value]} hands={hands} place="notice" />,
        details,
        key,
        // Only one part has a button, so what was refused was pressed there.
        refusal: Option.isSome(action) ? Option.getOrElse(hands.refusal, Array.empty) : [],
      };
    }),
  };

  if (value.kind !== 'figure') {
    return <Notice {...shared} light={value.light} value={value.text} />;
  }

  return <Notice {...shared} light="none" value={<Figure isDecorative={false} part={value.part} text={value.text} />} />;
};

/**
 * The header over a screen of the Launcher.
 */
export const HeaderView = ({ hands, header: { link, notice, start, status }, linkRef, onReports }: HeaderViewProps): ReactElement => {
  return (
    <Header
      link={Option.isSome(link) && <Button buttonRef={linkRef} isBusy={false} label={link.value} look="quiet" onPress={onReports} size="small" />}
      notice={<LauncherNoticeView hands={hands.notice} notice={notice} />}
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
