import { type ComponentProgram, onEvent } from '@studio/ui/binding/component-programs.ts';
import { Button } from '@studio/ui/components/button.tsx';
import type { Handle } from 'remix/component';

import { groupProgressText } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';

import styles from '#src/features/generations/ui/group-toolbar.module.css';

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
        <output class={styles.notice} id="notice">
          {groupProgressText(group)}
        </output>
        <Button disabled={busy} id="refresh" mix={refresh} type="button" variant="secondary">
          Refresh status
        </Button>
      </div>
    );
  };
};
