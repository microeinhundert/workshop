import { submissionHost } from '@microeinhundert/test-kit/features/views/lib/submission-host.ts';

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
