import type { Handle } from 'remix/component';

import { groupProgressText } from '@/features/generations/model/group-display';
import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { Button } from '@/shared/ui/button';
import { type ComponentProgram, onEvent } from '@/shared/ui/component-programs';

import styles from '@/features/generations/ui/group-toolbar.module.css';

/**
 * Props of {@link GroupToolbar}: the group, whether an update is running, and the program that refreshes the group.
 */
interface GroupToolbarProps {
  readonly busy: boolean;
  readonly group: typeof GroupStateSchema.Type;
  readonly onRefresh: ComponentProgram;
}

/**
 * The group's progress and the manual refresh button.
 */
export const GroupToolbar = (handle: Handle<GroupToolbarProps>) => {
  const refresh = onEvent(handle, 'click', () => {
    return handle.props.onRefresh;
  });

  return () => {
    const { busy, group } = handle.props;

    return (
      <div class={styles.toolbar}>
        <p aria-live="polite" class={styles.notice} id="notice" role="status">
          {groupProgressText(group)}
        </p>
        <Button disabled={busy} id="refresh" mix={refresh} type="button" variant="secondary">
          Refresh status
        </Button>
      </div>
    );
  };
};
