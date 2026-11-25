import { Button, ButtonLink } from '@studio/ui/components/button/button.tsx';
import { onEvent } from '@studio/ui/lib/component-programs.ts';
import { isBusy } from '@studio/ui/lib/mutation-progress.ts';
import { Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { REPEAT_COPY, repeatNotice, repeatResultUrl } from '#src/features/results/model/repeat-display.ts';
import { RepeatIcon } from '#src/features/results/ui/repeat-icon.tsx';
import { type ResultRepeatProps, useResultRepeat } from '#src/features/results/ui/use-result-repeat.ts';

import styles from '#src/features/results/ui/result-repeat/result-repeat.module.css';

/**
 * The repeat action of a result page: it submits the generation's saved input again as a new paid image, reports the
 * repeat's progress inline and links to its page once it is ready. The repeat joins the generation's group, or forms
 * one with it.
 */
export const ResultRepeat = (handle: Handle<ResultRepeatProps>) => {
  const repeat = useResultRepeat(handle);

  const press = onEvent(handle, 'click', () => {
    return repeat.repeat;
  });

  return () => {
    const progress = repeat.progress();

    return (
      <section aria-label="Repeat this image" class={styles.repeat}>
        <Button disabled={isBusy(repeat.submission())} id="repeat" mix={press} type="button" variant="secondary">
          <RepeatIcon />
          {REPEAT_COPY.action}
        </Button>
        <output class={styles.notice} id="repeat-notice">
          {repeatNotice(repeat.submission(), progress)}
        </output>
        {Option.match(Option.flatMap(progress, repeatResultUrl), {
          onNone: Function.constNull,
          onSome: (url) => {
            return (
              <ButtonLink href={url} id="repeat-link" variant="primary">
                {REPEAT_COPY.open}
              </ButtonLink>
            );
          },
        })}
      </section>
    );
  };
};
