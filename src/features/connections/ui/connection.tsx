import { clientEntry, type Handle } from 'remix/component';

import type { ConnectionNotice, ConnectionView } from '@/features/connections/model/connection-display';
import { ConnectionCard } from '@/features/connections/ui/connection-card';
import { connectKey, disconnectKey } from '@/features/connections/ui/connection-changes';
import { SetupGuide } from '@/features/connections/ui/setup-guide';
import { studioClientEntry } from '@/shared/ui/client-entry';
import { useState } from '@/shared/ui/component-atoms';
import { Page } from '@/shared/ui/page';
import { PageFooter } from '@/shared/ui/page-footer';
import { PageHeading } from '@/shared/ui/page-heading';
import { PageTopline } from '@/shared/ui/page-topline';
import { PrivacyDot } from '@/shared/ui/privacy-dot';
import { PrivateLabel } from '@/shared/ui/private-label';
import { Workspace } from '@/shared/ui/workspace';

import styles from '@/features/connections/ui/connection.module.css';

/**
 * The connection page where the user saves, replaces or removes their BFL key. With JavaScript the forms call the
 * Studio RPCs and update the page in place; without it they post to the server.
 */
const ConnectionPage = (handle: Handle<{ readonly notice: ConnectionNotice }>) => {
  const view = useState<{ readonly notice: ConnectionNotice }, ConnectionView>(handle, { ...handle.props.notice, busy: false });

  return () => {
    return (
      <Workspace>
        <Page width="connection">
          <PageTopline>
            <span>Studio / Connection</span>
            <PrivateLabel>
              <PrivacyDot />
              Private setup
            </PrivateLabel>
          </PageTopline>
          <PageHeading eyebrow="THE ENGINE BEHIND YOUR IMAGES" intro="Connect Black Forest Labs. Keep creating in chat." title="A direct connection" />
          <div class={styles.layout}>
            <ConnectionCard
              onConnect={(data) => {
                return connectKey(view.atom, data);
              }}
              onDisconnect={disconnectKey(view.atom)}
              view={view.read()}
            />
            <SetupGuide />
          </div>
          <PageFooter />
        </Page>
      </Workspace>
    );
  };
};

/**
 * The connection page, hydrated in the browser from the Studio client bundle.
 */
export const Connection = clientEntry(studioClientEntry('Connection'), ConnectionPage);
