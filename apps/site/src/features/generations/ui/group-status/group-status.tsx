import { RepeatIcon } from '@studio/icons/repeat.tsx';
import { Spinner } from '@studio/ui/components/spinner/spinner.tsx';
import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import { Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { groupNotice, isGenerating } from '#src/features/generations/model/group-display.ts';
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
 * Where a group stands, on one quiet line: a spinner while its members generate, the short note while there is
 * something to say and a small refresh that is always there, over a hairline of how many images are ready while they
 * generate. The note is a live region that stays in the page, empty once all images are ready, so screen readers
 * announce each change of it.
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
            {Option.getOrElse(groupNotice(group), Function.constant(''))}
          </output>
          <button aria-label="Refresh status" class={styles.refresh} disabled={busy} id="refresh" mix={refresh} title="Refresh status" type="button">
            <RepeatIcon />
          </button>
        </div>
        {isGenerating(group) && <progress aria-label="Images ready" class={styles.bar} max={group.count} value={group.counts.ready} />}
      </section>
    );
  };
};
