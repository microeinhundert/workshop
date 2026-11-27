import { Option } from 'effect';
import { clientEntry, type Handle } from 'remix/component';

import type { ConnectionNotice } from '#src/features/connections/model/connection-view.ts';
import { ConnectionCard } from '#src/features/connections/ui/connection-card/connection-card.remix.tsx';
import { useConnectionChanges } from '#src/features/connections/ui/connection-changes.ts';
import { SetupGuide } from '#src/features/connections/ui/setup-guide/setup-guide.remix.tsx';
import { studioClientEntry } from '#src/shared/ui/client-entry.ts';
import { PageFrameLayout } from '#src/shared/ui/page-frame/page-frame.tsx';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.remix.tsx';
import { PageTopbar } from '#src/shared/ui/page-topbar/page-topbar.tsx';

import styles from '#src/features/connections/ui/connection/connection.module.css';

/**
 * The connection page where the user saves, replaces or removes their BFL key. With JavaScript the forms call the
 * Studio RPCs and update the page in place; without it they post to the server.
 */
const ConnectionPage = (
  handle: Handle<{
    readonly notice: ConnectionNotice;
  }>,
) => {
  const connection = useConnectionChanges(handle, handle.props.notice);

  return () => {
    return (
      <PageFrameLayout heading={<PageTopbar facts="Connect Black Forest Labs. Keep creating in chat." sticky title="Connection" />} notice={Option.none()}>
        <PageInset width="page">
          <div class={styles.layout}>
            <ConnectionCard onConnect={connection.connect} onDisconnect={connection.disconnect} view={connection.view()} />
            <SetupGuide />
          </div>
        </PageInset>
      </PageFrameLayout>
    );
  };
};

/**
 * The connection page, hydrated in the browser from the Studio client bundle.
 */
export const Connection = clientEntry(studioClientEntry('Connection'), ConnectionPage);
