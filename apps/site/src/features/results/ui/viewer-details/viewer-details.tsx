import { InfoIcon } from '@studio/icons/info.tsx';
import { useState } from '@studio/ui/lib/component-atoms.ts';
import { onEvent } from '@studio/ui/lib/component-programs.ts';
import { dragToClose } from '@studio/ui/lib/drag-to-close.tsx';
import { Atom, type Hydration } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { ResultDetails } from '#src/features/results/ui/result-details/result-details.tsx';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

import styles from '#src/features/results/ui/viewer-details/viewer-details.module.css';

/**
 * Props of {@link ViewerDetails}: the generation whose details it shows, and the query results the server loaded for
 * it, if any.
 */
interface ViewerDetailsProps {
  readonly address: GenerationRef;
  readonly hydration?: readonly Hydration.DehydratedAtom[];
}

/**
 * The details button of the action bar and the glass sheet it opens: rising from the bottom on phones and docked to
 * the right on wide screens, over the image. The sheet loads the image's details the first time it opens; on a phone,
 * dragging its handle down closes it, as the details button does.
 */
export const ViewerDetails = (handle: Handle<ViewerDetailsProps>) => {
  const opened = useState(handle, false);

  const toggle = onEvent<HTMLDetailsElement, 'toggle'>(handle, 'toggle', (event) => {
    return Atom.update(opened.atom, (wasOpened) => {
      return wasOpened || event.currentTarget.open;
    });
  });

  return () => {
    const { address, hydration } = handle.props;

    return (
      <details class={styles.details} mix={toggle}>
        <summary aria-label="Details" class={styles.summary}>
          <InfoIcon />
        </summary>
        <div class={styles.sheet}>
          <span aria-hidden="true" class={styles.handle} mix={dragToClose()} />
          <div class={styles.body}>{opened.read() && <ResultDetails address={address} hydration={hydration ?? []} />}</div>
        </div>
      </details>
    );
  };
};
