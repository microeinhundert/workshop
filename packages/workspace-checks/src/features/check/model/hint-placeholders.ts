/**
 * The placeholders an entry's `hint` may name, each filled from the Violation whose fix it replaces: `{config}`, the
 * configuration file the run loaded, relative to the repository root; `{entry}`, the entry's id; `{fix}`, the Check's
 * own fix; `{subject}`, the Violation's subject.
 */
export const HINT_PLACEHOLDERS: readonly string[] = ['config', 'entry', 'fix', 'subject'];
