import { StatePill } from '@studio/ui/components/state-pill/state-pill.tsx';
import type { Handle } from 'remix/component';

import { memberTone } from '#src/features/generations/model/group-display.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import { GroupItemActions } from '#src/features/generations/ui/group-item-actions/group-item-actions.tsx';
import { GroupItemPreview } from '#src/features/generations/ui/group-item-preview/group-item-preview.tsx';

import styles from '#src/features/generations/ui/group-item/group-item.module.css';

/**
 * Props of {@link GroupItem}: the member it shows.
 */
interface GroupItemProps {
  readonly item: typeof GroupItemSchema.Type;
}

/**
 * One member tile: its preview with the status pill over it, then its name and actions.
 */
export const GroupItem = (handle: Handle<GroupItemProps>) => {
  return () => {
    const { item } = handle.props;

    return (
      <article class={styles.item}>
        <div class={styles.media}>
          <GroupItemPreview item={item} />
          <span class={styles.status}>
            <StatePill tone={memberTone(item)}>{item.status}</StatePill>
          </span>
        </div>
        <div class={styles.footer}>
          <h2 class={styles.title}>Image {item.index}</h2>
          <GroupItemActions item={item} />
        </div>
      </article>
    );
  };
};
