import { type ComponentProgram, onEvent } from '@studio/ui/binding/component-programs.ts';
import { Button } from '@studio/ui/components/button/button.tsx';
import type { Handle } from 'remix/component';

import { acceptsAdditions, groupProgressText } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupAddition } from '#src/features/generations/ui/group-addition/group-addition.tsx';

import styles from '#src/features/generations/ui/group-toolbar/group-toolbar.module.css';

/**
 * Props of {@link GroupToolbar}: the group, whether an update is running, and the program that refreshes the group.
 */
interface GroupToolbarProps {
  readonly busy: boolean;
  readonly group: typeof GroupStateSchema.Type;
  readonly onRefresh: ComponentProgram;
}

/**
 * The group's progress panel: how many images are ready, as a count and a bar, the progress note, the manual
 * refresh button and, unless the group was deleted, the form that adds more images to it.
 */
export const GroupToolbar = (handle: Handle<GroupToolbarProps>) => {
  const refresh = onEvent(handle, 'click', () => {
    return handle.props.onRefresh;
  });

  return () => {
    const { busy, group } = handle.props;

    return (
      <section aria-label="Group progress" class={styles.toolbar}>
        <div class={styles.progress}>
          <p class={styles.count}>
            <strong>{group.counts.ready}</strong> of {group.count} ready
          </p>
          <progress aria-label="Images ready" class={styles.bar} max={group.count} value={group.counts.ready} />
          <output class={styles.notice} id="notice">
            {groupProgressText(group)}
          </output>
        </div>
        <div class={styles.actions}>
          {acceptsAdditions(group) && <GroupAddition group={group} onAdded={handle.props.onRefresh} />}
          <Button disabled={busy} id="refresh" mix={refresh} type="button" variant="secondary">
            Refresh status
          </Button>
        </div>
      </section>
    );
  };
};
