import { PlusIcon } from '@studio/icons/plus.tsx';
import { Button } from '@studio/ui/components/button/button.tsx';
import { onEvent } from '@studio/ui/lib/component-programs.ts';
import type { Handle } from 'remix/component';

import { ADDITION_COPY } from '#src/features/generations/model/group-addition.ts';
import { GroupAdditionDialog } from '#src/features/generations/ui/group-addition-dialog/group-addition-dialog.tsx';
import { type GroupAdditionProps, useGroupAddition } from '#src/features/generations/ui/use-group-addition.ts';

import styles from '#src/features/generations/ui/group-addition/group-addition.module.css';

/**
 * The group page's addition: the action that adds images, with the note beside it that every image is paid, and the
 * dialog it opens, which chooses how many and states how many paid images that submits; nothing is submitted before
 * the dialog is confirmed.
 */
export const GroupAddition = (handle: Handle<GroupAdditionProps>) => {
  const addition = useGroupAddition(handle);

  const open = onEvent(handle, 'click', () => {
    return addition.open;
  });

  return () => {
    return (
      <div class={styles.addition}>
        <Button aria-describedby="add-images-cost" id="add-images" mix={open} type="button" variant="primary">
          <PlusIcon />
          {ADDITION_COPY.action}
        </Button>
        <p class={styles.cost} id="add-images-cost">
          {ADDITION_COPY.cost}
        </p>
        <GroupAdditionDialog onClose={addition.dismiss} onConfirm={addition.confirm} onEnter={addition.enter} onStep={addition.step} prepared={addition.prepared()} progress={addition.progress()} />
      </div>
    );
  };
};
