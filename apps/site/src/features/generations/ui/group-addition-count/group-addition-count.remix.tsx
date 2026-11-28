import { MinusIcon } from '@studio/icons/minus.tsx';
import { PlusIcon } from '@studio/icons/plus.tsx';
import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import type { Handle } from 'remix/component';

import { ADDITION_COPY, isStepOff } from '#src/features/generations/model/group-addition.ts';

import styles from '#src/features/generations/ui/group-addition-count/group-addition-count.module.css';

/**
 * Props of {@link GroupAdditionCount}: the count as its field reads, whether it can no longer be changed, and the
 * programs that enter a count and step it up or down.
 */
interface GroupAdditionCountProps {
  readonly entry: string;
  readonly isLocked: boolean;
  readonly onEnter: (entry: string) => ComponentProgram;
  readonly onStep: (step: -1 | 1) => ComponentProgram;
}

/**
 * How many images an addition adds: a number field between a step down and a step up, each off where it would leave
 * the request limit.
 */
export const GroupAdditionCount = (handle: Handle<GroupAdditionCountProps>) => {
  const fewer = onEvent(handle, 'click', () => {
    return handle.props.onStep(-1);
  });

  const more = onEvent(handle, 'click', () => {
    return handle.props.onStep(1);
  });

  const enter = onEvent<HTMLInputElement, 'input'>(handle, 'input', (event) => {
    return handle.props.onEnter(event.currentTarget.value);
  });

  return () => {
    const { entry, isLocked } = handle.props;

    return (
      <div class={styles.count}>
        <label class={styles.label} for="addition-count">
          {ADDITION_COPY.countLabel}
        </label>
        <div class={styles.stepper}>
          <button aria-label={ADDITION_COPY.decrease} class={styles.step} disabled={isLocked || isStepOff(entry, -1)} id="addition-fewer" mix={fewer} type="button">
            <MinusIcon />
          </button>
          <input class={styles.input} disabled={isLocked} id="addition-count" inputMode="numeric" max={ADDITION_COPY.max} min={ADDITION_COPY.min} mix={enter} step={1} type="number" value={entry} />
          <button aria-label={ADDITION_COPY.increase} class={styles.step} disabled={isLocked || isStepOff(entry, 1)} id="addition-more" mix={more} type="button">
            <PlusIcon />
          </button>
        </div>
      </div>
    );
  };
};
