import { CloseIcon } from '@studio/icons/close.tsx';
import { InfoIcon } from '@studio/icons/info.tsx';
import { IconButton } from '@studio/ui/components/icon-button/icon-button.tsx';
import { ProgressiveBlur } from '@studio/ui/components/progressive-blur/progressive-blur.tsx';
import { closeDisclosure, closingMotion } from '@studio/ui/lib/closing-motion.tsx';
import { useState } from '@studio/ui/lib/component-atoms.ts';
import { onEvent } from '@studio/ui/lib/component-programs.ts';
import { dragToClose } from '@studio/ui/lib/drag-to-close.tsx';
import { Effect } from 'effect';
import { Atom, type Hydration } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { ResultDetails } from '#src/features/results/ui/result-details/result-details.remix.tsx';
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
 * The close button of the sheet on wide screens: it closes the details with their closing motion and hands focus
 * back to the details button.
 */
const ViewerDetailsClose = (handle: Handle) => {
  const close = onEvent<HTMLButtonElement, 'click'>(handle, 'click', (event) => {
    const details = event.currentTarget.closest('details');

    return Effect.sync(() => {
      if (details !== null) {
        closeDisclosure(details);
        details.querySelector('summary')?.focus();
      }
    });
  });

  return () => {
    return (
      <IconButton class={styles.close} label="Close details" mix={close} type="button">
        <CloseIcon />
      </IconButton>
    );
  };
};

/**
 * The details button of the action bar and the glass sheet it opens over the image: a drawer that slides up from the
 * bottom on phones and a panel that slides in from the right on wide screens, each sliding back out as it closes. The sheet loads the image's details the first time it opens; on a phone,
 * dragging its handle down closes it, and on wide screens its close button does, handing focus back to the details
 * button, as that button does itself.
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
      <details class={styles.details} mix={[toggle, closingMotion()]}>
        <summary aria-label="Details" class={styles.summary}>
          <InfoIcon />
        </summary>
        <div class={styles.sheet}>
          <ProgressiveBlur class={styles.blur} />
          <span aria-hidden="true" class={styles.handle} mix={dragToClose()} />
          <ViewerDetailsClose />
          <div class={styles.body}>{opened.read() && <ResultDetails address={address} hydration={hydration ?? []} />}</div>
        </div>
      </details>
    );
  };
};
