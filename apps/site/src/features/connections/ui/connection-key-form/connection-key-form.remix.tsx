import { Button } from '@studio/ui/components/button/button.tsx';
import { type ComponentProgram, onSubmit } from '@studio/ui/lib/component-programs.ts';
import type { Handle } from 'remix/component';

import { type ConnectionView, submitLabel } from '#src/features/connections/model/connection-view.ts';
import { ConnectionKeyField } from '#src/features/connections/ui/connection-key-field/connection-key-field.remix.tsx';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

import styles from '#src/features/connections/ui/connection-key-form/connection-key-form.module.css';

/**
 * Props of {@link ConnectionKeyForm}: what the page shows and the program that connects the submitted key.
 */
interface ConnectionKeyFormProps {
  readonly onConnect: (data: FormData) => ComponentProgram;
  readonly view: ConnectionView;
}

/**
 * The form that submits a new BFL API key for verification and storage; it posts to the server without JavaScript.
 */
export const ConnectionKeyForm = (handle: Handle<ConnectionKeyFormProps>) => {
  const submit = onSubmit(handle, (data) => {
    return handle.props.onConnect(data);
  });

  return () => {
    const { view } = handle.props;

    return (
      <form action={studioRoutes.forms.connect.href()} class={styles.form} id="connection-form" method="post" mix={submit}>
        <ConnectionKeyField disabled={view.busy} />
        <Button class={styles.submit} disabled={view.busy} id="connect" type="submit" variant="primary" wide>
          {submitLabel(view)}
        </Button>
      </form>
    );
  };
};
