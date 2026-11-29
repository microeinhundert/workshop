import { Schema } from 'effect';

/**
 * The part of a SessionStart hook's input that the session-start hooks read: the directory the session works in. For an
 * agent started in a git worktree it is that worktree, while `$CLAUDE_PROJECT_DIR` stays the checkout of the session
 * that started it. Claude Code sends further fields (the session, the event name, the source), which decoding ignores.
 */
export const SessionStartInputSchema = Schema.Struct({
  cwd: Schema.String,
});

/**
 * Decodes a SessionStart hook's standard input, a JSON document, into the part the session-start hooks read.
 */
export const decodeSessionStartInput = Schema.decodeEffect(Schema.fromJsonString(SessionStartInputSchema));
