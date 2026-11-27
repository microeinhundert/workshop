import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/features/connections/ui/setup-step/setup-step.module.css';

/**
 * Props of {@link SetupStep}: its number, its title and the text that explains it.
 */
interface SetupStepProps {
  readonly children?: RemixNode;
  readonly number: string;
  readonly title: string;
}

/**
 * One numbered step of the setup guide.
 */
export const SetupStep = (handle: Handle<SetupStepProps>) => {
  return () => {
    return (
      <li class={styles.step}>
        <span aria-hidden="true" class={styles.number}>
          {handle.props.number}
        </span>
        <div>
          <h3 class={styles.title}>{handle.props.title}</h3>
          {handle.props.children}
        </div>
      </li>
    );
  };
};
