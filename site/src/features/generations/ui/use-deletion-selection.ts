import { Option } from 'effect';
import { Atom } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import { useState } from '@/shared/ui/component-atoms';

/**
 * Gives a page the target its deletion dialog is open for: `read` returns it, `open` is the program that selects a
 * target and `close` the program that clears the selection.
 */
export const useDeletionSelection = <Props>(handle: Handle<Props>) => {
  const selected = useState(handle, Option.none<DeletionTarget>());

  /**
   * Selects the target the dialog asks to delete.
   */
  const open = (target: DeletionTarget) => {
    return Atom.set(selected.atom, Option.some(target));
  };

  return { close: Atom.set(selected.atom, Option.none()), open, read: selected.read };
};
