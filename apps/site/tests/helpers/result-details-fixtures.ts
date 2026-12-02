import { IDLE, type MutationProgress } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Option } from 'effect';

import { CITING_ADDRESS } from '#tests/helpers/citing-result.ts';

/**
 * The props of the details of {@link CITING_ADDRESS} while a repeat of it is in `submission`, before any repeat was
 * submitted.
 */
export const detailsProps = (submission: MutationProgress) => {
  return {
    address: CITING_ADDRESS,
    repeat: {
      repeated: Option.none(),
      submission,
    },
  };
};

/**
 * The details of {@link CITING_ADDRESS} with nothing submitted.
 */
export const IDLE_PROPS = detailsProps(IDLE);
