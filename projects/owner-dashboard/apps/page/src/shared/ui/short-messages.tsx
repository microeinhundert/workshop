import { Duration, Option } from 'effect';
import type { ReactElement } from 'react';
import { Button } from 'react-aria-components/Button';
import { Text } from 'react-aria-components/Text';
import { UNSTABLE_Toast, UNSTABLE_ToastContent, UNSTABLE_ToastQueue, UNSTABLE_ToastRegion } from 'react-aria-components/Toast';

import '#src/shared/ui/short-messages.css';

/**
 * Long enough to read a message and to take the change back.
 */
const SHOWN_FOR = Duration.seconds(9);

/**
 * A short message: what it says, and what its undo does, where it offers one.
 */
export interface ShortMessage {
  readonly onUndo: Option.Option<() => void>;
  readonly text: string;
}

/**
 * The messages of a page.
 */
type ShortMessageQueue = UNSTABLE_ToastQueue<ShortMessage>;

/**
 * Props of {@link ShortMessages}.
 */
interface ShortMessagesProps {
  readonly messages: ShortMessageQueue;
}

/**
 * Makes the place where a page keeps its messages.
 */
export const makeShortMessages = (): ShortMessageQueue => {
  return new UNSTABLE_ToastQueue({
    maxVisibleToasts: 1,
  });
};

/**
 * Says something in the place of what was said before. It stays while the owner points at it or is in it.
 */
export const sayShortly = (messages: ShortMessageQueue, message: ShortMessage): void => {
  messages.clear();
  messages.add(message, {
    timeout: Duration.toMillis(SHOWN_FOR),
  });
};

/**
 * Shows the messages over the lower edge of the window, one at a time, and has each of them read out.
 */
export const ShortMessages = ({ messages }: ShortMessagesProps): ReactElement => {
  return (
    <UNSTABLE_ToastRegion aria-label="Messages" className="short-messages" queue={messages}>
      {({ toast }) => {
        const { onUndo, text } = toast.content;

        return (
          <UNSTABLE_Toast className="short-message" toast={toast}>
            <UNSTABLE_ToastContent>
              <Text slot="title">{text}</Text>
            </UNSTABLE_ToastContent>
            {Option.isSome(onUndo) && (
              <Button
                className="short-message-undo"
                onPress={() => {
                  messages.close(toast.key);
                  onUndo.value();
                }}
              >
                Undo
              </Button>
            )}
          </UNSTABLE_Toast>
        );
      }}
    </UNSTABLE_ToastRegion>
  );
};
