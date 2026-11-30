import { submissionHost } from '@studio/test-kit/features/views/lib/submission-host.ts';

import type { ConnectionView } from '#src/features/connections/model/connection-view.ts';
import { ConnectionKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';

/**
 * A page without a saved key and nothing in flight.
 */
export const IDLE: ConnectionView = {
  busy: false,
  connected: false,
  failed: false,
  message: '',
};

/**
 * The key form for the given page.
 */
export const formFor = (view: ConnectionView) => {
  return submissionHost((h, sent) => {
    return ConnectionKeyForm(h, {
      onSubmit: () => {
        return sent('connect');
      },
      props: {
        submittedKeys: 0,
        view,
      },
    });
  });
};
