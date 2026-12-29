import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { ghText } from '@microeinhundert/git';

import { REMOTE_TOOL } from '#src/shared/model/tool-deadlines.ts';

/**
 * Runs GitHub's CLI in the checkout's repository and returns what it
 * printed; it authenticates with `GH_TOKEN` or the user's own login.
 */
export const gh = (args: readonly string[]) => {
  return ghText(
    {
      args,
    },
    {
      deadline: REMOTE_TOOL,
      grace: WRITE_GRACE,
      refusal: 'GitHub did not answer as expected',
    },
  );
};
