import { PlusIcon } from '@studio/icons/plus.tsx';
import { onEvent } from '@studio/ui/lib/component-programs.ts';
import type { Handle } from 'remix/component';

import { ADDITION_COPY } from '#src/features/generations/model/group-addition.ts';
import { GroupAdditionDialog } from '#src/features/generations/ui/group-addition-dialog/group-addition-dialog.tsx';
import { type GroupAdditionProps, useGroupAddition } from '#src/features/generations/ui/use-group-addition.ts';

import styles from '#src/features/generations/ui/group-addition/group-addition.module.css';

/**
 * The group page's addition: a round glass button with a plus in the head of the page, named for screen readers, and
 * the dialog it opens, which chooses how many paid images to add and states their cost; nothing is submitted before
 * the dialog is confirmed.
 */
export const GroupAddition = (handle: Handle<GroupAdditionProps>) => {
  const addition = useGroupAddition(handle);

  const open = onEvent(handle, 'click', () => {
    return addition.open;
  });

  return () => {
    return (
      <>
        <button aria-label={ADDITION_COPY.action} class={styles.add} id="add-images" mix={open} title={ADDITION_COPY.action} type="button">
          <PlusIcon />
        </button>
        <GroupAdditionDialog onClose={addition.dismiss} onConfirm={addition.confirm} onEnter={addition.enter} onStep={addition.step} prepared={addition.prepared()} progress={addition.progress()} />
      </>
    );
  };
};
