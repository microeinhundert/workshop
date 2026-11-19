import type { Handle } from 'remix/component';

import type { GroupItemSchema } from '@/features/generations/model/group-views';
import { GroupItemActions } from '@/features/generations/ui/group-item-actions';
import { GroupItemPreview } from '@/features/generations/ui/group-item-preview';
import { StatePill } from '@/shared/ui/state-pill';

import styles from '@/features/generations/ui/group-item.module.css';

/**
 * Props of {@link GroupItem}: the member it shows.
 */
interface GroupItemProps {
  readonly item: typeof GroupItemSchema.Type;
}

/**
 * One member card with its status, preview and actions.
 */
export const GroupItem = (handle: Handle<GroupItemProps>) => {
  return () => {
    const { item } = handle.props;

    return (
      <article class={styles.item}>
        <div class={styles.heading}>
          <h2 class={styles.title}>Image {item.index}</h2>
          <StatePill>{item.status}</StatePill>
        </div>
        <GroupItemPreview item={item} />
        <GroupItemActions item={item} />
      </article>
    );
  };
};
