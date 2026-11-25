import { Button } from '@studio/ui/components/button/button.tsx';
import { Spinner } from '@studio/ui/components/spinner/spinner.tsx';
import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import type { Handle } from 'remix/component';

import { groupProgressText, isGenerating } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';

import styles from '#src/features/generations/ui/group-status/group-status.module.css';

/**
 * Props of {@link GroupStatus}: the group, whether an update is running, and the program that refreshes the group.
 */
interface GroupStatusProps {
  readonly busy: boolean;
  readonly group: typeof GroupStateSchema.Type;
  readonly onRefresh: ComponentProgram;
}

/**
 * Where a group stands, as one quiet line: a spinner while its members generate, the progress note and the manual
 * refresh, over a bar of how many images are ready while they generate.
 */
export const GroupStatus = (handle: Handle<GroupStatusProps>) => {
  const refresh = onEvent(handle, 'click', () => {
    return handle.props.onRefresh;
  });

  return () => {
    const { busy, group } = handle.props;

    return (
      <section aria-label="Group progress" class={styles.status}>
        <div class={styles.line}>
          {isGenerating(group) && <Spinner />}
          <output class={styles.notice} id="notice">
            {groupProgressText(group)}
          </output>
          <Button class={styles.refresh} disabled={busy} id="refresh" mix={refresh} type="button" variant="text">
            Refresh status
          </Button>
        </div>
        {isGenerating(group) && <progress aria-label="Images ready" class={styles.bar} max={group.count} value={group.counts.ready} />}
      </section>
    );
  };
};
