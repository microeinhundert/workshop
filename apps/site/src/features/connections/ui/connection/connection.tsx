import { PageHeading } from '@studio/ui/components/page-heading/page-heading.tsx';
import { Option } from 'effect';
import { clientEntry, type Handle } from 'remix/component';

import type { ConnectionNotice } from '#src/features/connections/model/connection-view.ts';
import { ConnectionCard } from '#src/features/connections/ui/connection-card/connection-card.tsx';
import { useConnectionChanges } from '#src/features/connections/ui/connection-changes.ts';
import { SetupGuide } from '#src/features/connections/ui/setup-guide/setup-guide.tsx';
import { studioClientEntry } from '#src/shared/ui/client-entry.ts';
import { PAGE_TOPLINE, PageFrameLayout } from '#src/shared/ui/page-frame/page-frame.tsx';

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
      <PageFrameLayout
        heading={<PageHeading eyebrow="THE ENGINE BEHIND YOUR IMAGES" intro="Connect Black Forest Labs. Keep creating in chat." title="A direct connection" />}
        notice={Option.none()}
        topline={PAGE_TOPLINE.Section({
          privacy: 'Private setup',
          section: 'Connection',
        })}
        width="connection"
      >
        <div class={styles.layout}>
          <ConnectionCard onConnect={connection.connect} onDisconnect={connection.disconnect} view={connection.view()} />
          <SetupGuide />
        </div>
      </PageFrameLayout>
    );
  };
};

/**
 * The connection page, hydrated in the browser from the Studio client bundle.
 */
export const Connection = clientEntry(studioClientEntry('Connection'), ConnectionPage);
