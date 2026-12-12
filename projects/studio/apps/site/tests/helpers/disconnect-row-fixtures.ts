import { submissionHost } from '@microeinhundert/test-kit/views';

import { DisconnectRow } from '#src/features/connections/ui/disconnect-row/disconnect-row.ts';

/**
 * The disconnect row, busy or not.
 */
export const rowFor = (isBusy: boolean) => {
  return submissionHost((h, sent) => {
    return DisconnectRow(h, {
      onSubmit: sent('disconnect'),
      props: {
        isBusy,
      },
    });
  });
};
