import type { WidgetFailureSource } from '#src/shared/model/widget-failure-report.ts';
import { BridgeRequest } from '#tests/helpers/recording-bridge.ts';

/**
 * A failure the widget caught, as V8 writes it: its stack starts with its message, which names what the user typed.
 */
export const CAUGHT_FAILURE = {
  message: 'the person "Jane Secret" is too large',
  name: 'RangeError',
  stack: 'RangeError: the person "Jane Secret" is too large\n    at draw (https://sandbox.example/assets/widget.js:40:9)',
};

/**
 * The tool call that reports {@link CAUGHT_FAILURE} from a source: its type and its stack without its message.
 */
export const reportCallFrom = (source: WidgetFailureSource) => {
  return BridgeRequest.CallTool({
    call: {
      arguments: {
        errorType: 'RangeError',
        source,
        stack: 'RangeError: \n    at draw (https://sandbox.example/assets/widget.js:40:9)',
      },
      name: 'compose_report_widget_failure',
    },
  });
};
