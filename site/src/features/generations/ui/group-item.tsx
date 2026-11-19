import type { Handle } from 'remix/component';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import type { GroupItemSchema } from '@/features/generations/model/group-views';
import { GroupItemActions } from '@/features/generations/ui/group-item-actions';
import { GroupItemPreview } from '@/features/generations/ui/group-item-preview';
import type { ComponentProgram } from '@/shared/ui/component-programs';
import { StatePill } from '@/shared/ui/state-pill';

import styles from '@/features/generations/ui/group-item.module.css';

/**
 * Props of {@link GroupItem}: the member and the program that asks to delete it.
 */
interface GroupItemProps {
  readonly item: typeof GroupItemSchema.Type;
  readonly onDelete: (target: DeletionTarget) => ComponentProgram;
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
        <GroupItemActions item={item} onDelete={handle.props.onDelete} />
      </article>
    );
  };
};
