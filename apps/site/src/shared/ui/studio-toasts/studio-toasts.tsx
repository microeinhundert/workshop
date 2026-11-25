import { AlertIcon } from '@studio/icons/alert.tsx';
import { CloseIcon } from '@studio/icons/close.tsx';
import { Spinner } from '@studio/ui/components/spinner/spinner.tsx';
import { dropIn, reflow, shrinkOut } from '@studio/ui/lib/motion.ts';
import { studioToasts, ToastContext, toastDismiss, toastItem, toastMessage, toastRegion, ToastScope, type ToastTone } from '@studio/ui/lib/toasts.ts';
import { Array, Match } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/shared/ui/studio-toasts/studio-toasts.module.css';

/**
 * The most toasts the stack shows at once; older ones wait behind them.
 */
const VISIBLE_TOASTS = 3;

/**
 * The mark at the start of a toast: a warning for a failure, a turning ring for work under way.
 */
const toneMark = (tone: ToastTone | undefined): RemixNode => {
  return Match.value(tone).pipe(
    Match.when('progress', () => {
      return <Spinner />;
    }),
    Match.orElse(() => {
      return <AlertIcon />;
    }),
  );
};

/**
 * One toast: its mark, its message, and the button that dismisses it.
 */
const StudioToast = (
  handle: Handle<{
    readonly id: string;
    readonly message: RemixNode;
    readonly tone: ToastTone | undefined;
  }>,
) => {
  return () => {
    const { id, message, tone } = handle.props;

    return (
      <ToastScope value={id}>
        <article class={styles.toast} data-tone={tone} key={id} mix={[toastItem(), dropIn(), shrinkOut(), reflow()]}>
          <span class={styles.mark}>{toneMark(tone)}</span>
          <p class={styles.message} mix={toastMessage()}>
            {message}
          </p>
          <button aria-label="Dismiss" class={styles.dismiss} mix={toastDismiss()}>
            <CloseIcon />
          </button>
        </article>
      </ToastScope>
    );
  };
};

/**
 * The page's toasts, stacked at the top of the screen under the status bar, newest first: a named region a keyboard
 * reaches with F6, whose toasts screen readers announce as they arrive.
 */
export const StudioToasts = () => {
  return () => {
    return (
      <ToastContext limit={VISIBLE_TOASTS} manager={studioToasts}>
        {(items) => {
          return (
            <section
              class={styles.stack}
              mix={toastRegion({
                label: 'Notifications',
              })}
            >
              {Array.map(items, (item) => {
                return <StudioToast id={item.id} key={item.id} message={item.title} tone={item.data} />;
              })}
            </section>
          );
        }}
      </ToastContext>
    );
  };
};
