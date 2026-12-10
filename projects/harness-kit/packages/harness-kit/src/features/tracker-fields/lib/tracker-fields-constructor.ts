// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { TrackerFieldsOptionsSchema } from '#src/features/tracker-fields/model/tracker-fields-options.ts';

/**
 * `tracker-fields` (P16): `{ "use": "tracker-fields", "id": "tracker-fields", "options": { "defaults": { "estimate":
 * true }, "projects": { "OPS": { "sprint": false } }, "overrideFile": "~/.config/harness-kit/required-fields.json" }
 * }`, every option optional: after a Bash or MCP call that wrote to the tracker, every issue it wrote that is in
 * progress must have the required fields of its project. It fails open within 30 seconds of tracker reads.
 */
export const TRACKER_FIELDS_CONSTRUCTOR = builtInConstructor({
  decide: ({ trackerFieldsRule }, options) => {
    return trackerFieldsRule(options);
  },
  failMode: 'open',
  hintFacts: ['key'],
  matchers: Function.constant({
    events: ['PostToolUse'],
    tools: ['Bash', 'mcp__*'],
  }),
  name: 'tracker-fields',
  options: TrackerFieldsOptionsSchema,
  rules: () => {
    return import('#src/features/tracker-fields/lib/tracker-fields-rule.ts');
  },
  timeout: Duration.seconds(30),
});
