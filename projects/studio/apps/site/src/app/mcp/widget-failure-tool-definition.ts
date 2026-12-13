import { Tool } from 'effect/ai';

import { ToolFailureSchema } from '#src/app/mcp/tool-failure-schema.ts';
import { STUDIO_TOOL } from '#src/app/mcp/tool-hints.ts';
import { APP_TOOL_WIDGET_META } from '#src/app/mcp/widget-meta.ts';
import { WidgetFailureReceiptSchema, WidgetFailureReportSchema } from '#src/shared/model/widget-failure-report.ts';

/**
 * Receives a failure the widget caught in the host's frame, whose console the Studio cannot read; only the widget
 * calls it.
 */
export const ComposeReportWidgetFailure = Tool.make('compose_report_widget_failure', {
  description: 'Called by the Studio widget only. Report a failure the widget caught: its error type, where it was caught and its stack, never its message. Stores nothing in the Studio; never generates or charges.',
  failure: ToolFailureSchema,
  parameters: WidgetFailureReportSchema,
  success: WidgetFailureReceiptSchema,
})
  .annotateMerge(STUDIO_TOOL)
  .annotate(Tool.Meta, APP_TOOL_WIDGET_META);
