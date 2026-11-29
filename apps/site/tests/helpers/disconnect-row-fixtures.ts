import { DisconnectRow } from '#src/features/connections/ui/disconnect-row/disconnect-row.ts';
import { submissionHost } from '#tests/helpers/submission-host.ts';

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
