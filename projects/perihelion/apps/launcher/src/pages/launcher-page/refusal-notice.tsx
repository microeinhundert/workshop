import { Option } from 'effect';
import type { ReactElement } from 'react';

import type { LauncherScreen } from '#src/pages/launcher-page/screen-parts.ts';
import type { CommandSender } from '#src/pages/launcher-page/use-command.ts';

/**
 * Props of {@link RefusalNotice}: what to say of a refused command, and the screen it is said on.
 */
interface RefusalNoticeProps extends Pick<CommandSender, 'refusal'> {
  readonly screen: LauncherScreen;
}

/**
 * What became of a refused command, until the next one is sent. It takes the place of the words that explain a screen,
 * so it covers and moves nothing; below the warning, whose words have to stay, it has a line of its own. It is always
 * in the page, outside the panels that come and go, since a screen reader announces only what changes in it.
 */
export const RefusalNotice = ({ refusal, screen }: RefusalNoticeProps): ReactElement => {
  return (
    <div className="panel panel-refusal" data-screen={screen.key} role="status">
      {Option.isSome(refusal) && <p className="panel-text">{refusal.value}</p>}
    </div>
  );
};
