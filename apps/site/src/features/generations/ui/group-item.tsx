import { StatePill } from '@studio/ui/components/state-pill.tsx';
import type { Handle } from 'remix/component';

import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import { GroupItemActions } from '#src/features/generations/ui/group-item-actions.tsx';
import { GroupItemPreview } from '#src/features/generations/ui/group-item-preview.tsx';

import styles from '#src/features/generations/ui/group-item.module.css';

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
