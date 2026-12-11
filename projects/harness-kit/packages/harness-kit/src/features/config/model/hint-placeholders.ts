/**
 * The placeholders of an entry's `hint` that every Policy fills from the hook call: `{branch}`, the branch the
 * session's working copy is on; `{command}`, the command line of a Bash call; `{path}`, the file an editing tool
 * writes.
 */
export const CALL_PLACEHOLDERS: readonly string[] = ['branch', 'command', 'path'];
