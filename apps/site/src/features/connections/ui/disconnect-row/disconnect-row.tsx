import { type ComponentProgram, onSubmit } from '@studio/ui/binding/component-programs.ts';
import { Button } from '@studio/ui/components/button/button.tsx';
import type { Handle } from 'remix/component';

import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

import styles from '#src/features/connections/ui/disconnect-row/disconnect-row.module.css';

/**
 * Props of {@link DisconnectRow}: whether a change is running and the program that removes the saved key.
 */
interface DisconnectRowProps {
  readonly busy: boolean;
  readonly onDisconnect: ComponentProgram;
}

/**
 * Confirmation that a key is saved, with the form that removes it; it posts to the server without JavaScript.
 */
export const DisconnectRow = (handle: Handle<DisconnectRowProps>) => {
  const submit = onSubmit(handle, () => {
    return handle.props.onDisconnect;
  });

  return () => {
    return (
      <div class={styles.row} id="disconnect-row">
        <span>A key is securely saved.</span>
        <form action={studioRoutes.forms.disconnect.href()} class={styles.form} method="post" mix={submit}>
          <Button disabled={handle.props.busy} id="disconnect" type="submit" variant="text">
            Remove saved key
          </Button>
        </form>
      </div>
    );
  };
};
