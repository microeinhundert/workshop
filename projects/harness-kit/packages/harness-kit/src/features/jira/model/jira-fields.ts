import { Function, Option, Record, Struct } from 'effect';

import type { JiraConfig } from '#src/features/jira/model/jira-config.ts';

/**
 * The field ids of a project: the configured ones, with the project's own overrides.
 */
export const projectFieldIds = (config: JiraConfig, project: string) => {
  return Struct.assign(config.fields, Option.getOrElse(Record.get(config.projectFields, project), Function.constant({})));
};
