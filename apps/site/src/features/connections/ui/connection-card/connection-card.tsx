import type { ComponentProgram } from '@studio/ui/binding/component-programs.ts';
import { StatePill } from '@studio/ui/components/state-pill/state-pill.tsx';
import type { Handle } from 'remix/component';

import { connectionLabel, connectionTone, type ConnectionView, noticeTone } from '#src/features/connections/model/connection-view.ts';
import { ConnectionKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.tsx';
import { DisconnectRow } from '#src/features/connections/ui/disconnect-row/disconnect-row.tsx';

import styles from '#src/features/connections/ui/connection-card/connection-card.module.css';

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
        <output class={styles.notice} data-state={noticeTone(view)} id="status">
          {view.message}
        </output>
        {view.connected && <DisconnectRow busy={view.busy} onDisconnect={handle.props.onDisconnect} />}
      </section>
    );
  };
};
