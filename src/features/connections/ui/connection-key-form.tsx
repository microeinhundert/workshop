import type { Handle } from 'remix/component';

import { type ConnectionView, submitLabel } from '@/features/connections/model/connection-display';
import { ConnectionKeyField } from '@/features/connections/ui/connection-key-field';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { Button } from '@/shared/ui/button';
import { type ComponentProgram, onSubmit } from '@/shared/ui/component-programs';

import styles from '@/features/connections/ui/connection-key-form.module.css';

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
