import type { Handle } from 'remix/component';

import { connectionLabel, connectionTone, type ConnectionView, noticeTone } from '@/features/connections/model/connection-display';
import { ConnectionKeyForm } from '@/features/connections/ui/connection-key-form';
import { DisconnectRow } from '@/features/connections/ui/disconnect-row';
import type { ComponentProgram } from '@/shared/ui/component-programs';
import { StatePill } from '@/shared/ui/state-pill';

import styles from '@/features/connections/ui/connection-card.module.css';

/**
 * Props of {@link ConnectionCard}: what the page shows and the programs that change the connection.
 */
interface ConnectionCardProps {
  readonly onConnect: (data: FormData) => ComponentProgram;
  readonly onDisconnect: ComponentProgram;
  readonly view: ConnectionView;
}

/**
 * The card showing the BFL connection state, the key form, the latest notice and, once connected, the option to
 * remove the saved key.
 */
export const ConnectionCard = (handle: Handle<ConnectionCardProps>) => {
  return () => {
    const { view } = handle.props;

    return (
      <section aria-labelledby="connection-title" class={styles.card}>
        <div class={styles.top}>
          <span aria-hidden="true" class={styles.monogram}>
            BFL
          </span>
          <StatePill id="connection-state" tone={connectionTone(view)}>
            {connectionLabel(view)}
          </StatePill>
        </div>
        <h2 class={styles.title} id="connection-title">
          Black Forest Labs
        </h2>
        <p class={styles.description}>Your API key connects Studio to FLUX 3 Image.</p>
        <ConnectionKeyForm onConnect={handle.props.onConnect} view={view} />
        <p aria-live="polite" class={styles.notice} data-state={noticeTone(view)} id="status" role="status">
          {view.message}
        </p>
        {view.connected && <DisconnectRow busy={view.busy} onDisconnect={handle.props.onDisconnect} />}
      </section>
    );
  };
};
