import { Spinner } from '@studio/ui/components/spinner/spinner.tsx';
import { Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { groupNotice, isGenerating } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';

import styles from '#src/features/generations/ui/group-status/group-status.module.css';

/**
 * Props of {@link GroupStatus}: the group.
 */
interface GroupStatusProps {
  readonly group: typeof GroupStateSchema.Type;
}

/**
 * Where a group stands, on one quiet line: a spinner while its members generate and the short note while there is
 * something to say, over a hairline of how many images are ready while they generate. The note is a live region that
 * stays in the page, empty once all images are ready, so screen readers announce each change of it.
 */
export const GroupStatus = (handle: Handle<GroupStatusProps>) => {
  return () => {
    const { group } = handle.props;

    return (
      <section aria-label="Group progress" class={styles.status}>
        <div class={styles.line}>
          {isGenerating(group) && <Spinner />}
          <output class={styles.notice} id="notice">
            {Option.getOrElse(groupNotice(group), Function.constant(''))}
          </output>
        </div>
        {isGenerating(group) && <progress aria-label="Images ready" class={styles.bar} max={group.count} value={group.counts.ready} />}
      </section>
    );
  };
};
