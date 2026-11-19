import type { Option } from 'effect';
import type { Handle } from 'remix/component';

import { groupProgressText } from '@/features/generations/model/group-display';
import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { failureNotice } from '@/features/generations/ui/use-group-progress';
import { textOr } from '@/shared/lib/text';
import type { StreamFailure } from '@/shared/rpc/studio-client';
import { Button } from '@/shared/ui/button';
import { type ComponentProgram, onEvent } from '@/shared/ui/component-programs';

import styles from '@/features/generations/ui/group-toolbar.module.css';

/**
 * Props of {@link GroupToolbar}: the group, whether an update is running, why the last one failed, and the program
 * that refreshes the group.
 */
interface GroupToolbarProps {
  readonly busy: boolean;
  readonly failure: Option.Option<StreamFailure>;
  readonly group: typeof GroupStateSchema.Type;
  readonly onRefresh: ComponentProgram;
}

/**
 * The status notice and manual refresh button; a failed update wins over the progress text.
 */
export const GroupToolbar = (handle: Handle<GroupToolbarProps>) => {
  const refresh = onEvent(handle, 'click', () => {
    return handle.props.onRefresh;
  });

  return () => {
    const { busy, failure, group } = handle.props;

    return (
      <div class={styles.toolbar}>
        <p aria-live="polite" class={styles.notice} id="notice" role="status">
          {textOr(failureNotice(failure), groupProgressText(group))}
        </p>
        <Button disabled={busy} id="refresh" mix={refresh} type="button" variant="secondary">
          Refresh status
        </Button>
      </div>
    );
  };
};
