import { Array, Option, pipe, Predicate, Schema, String } from 'effect';

/**
 * How many lines from the end of the transcript the final reply is looked for in.
 */
const TAIL_LINES = 400;

/**
 * A block of an assistant message: text, or another kind (a tool use, thinking) without text.
 */
const ContentBlockSchema = Schema.Struct({
  text: Schema.optionalKey(Schema.String),
  type: Schema.String,
});

/**
 * A transcript line of an assistant message: the message's id, shared by every line Claude Code writes for one message,
 * and its blocks.
 */
const AssistantLineSchema = Schema.Struct({
  message: Schema.Struct({
    content: Schema.Union([Schema.String, Schema.Array(ContentBlockSchema)]),
    id: Schema.String.pipe(Schema.brand('MessageId')),
  }),
  type: Schema.Literal('assistant'),
});

/**
 * A transcript line of an assistant message.
 */
type AssistantLine = typeof AssistantLineSchema.Type;

/**
 * Reads a transcript line as an assistant message, if it is one.
 */
const decodeAssistantLine = Schema.decodeUnknownOption(Schema.fromJsonString(AssistantLineSchema));

/**
 * The text blocks of an assistant line.
 */
const lineText = (line: AssistantLine): readonly string[] => {
  const { content } = line.message;

  if (Predicate.isString(content)) {
    return [content];
  }

  return Array.getSomes(
    Array.map(content, (block) => {
      return Option.filter(Option.fromUndefinedOr(block.text), () => {
        return block.type === 'text';
      });
    }),
  );
};

/**
 * The final reply of a transcript: every text block of the last assistant message in its last lines, joined; none
 * when they hold no assistant message.
 */
export const transcriptReply = (transcript: string): Option.Option<string> => {
  const lines = pipe(String.split(transcript, '\n'), Array.takeRight(TAIL_LINES));

  const messages = Array.getSomes(
    Array.map(lines, (line) => {
      return decodeAssistantLine(line);
    }),
  );

  return Option.map(Array.last(messages), (last) => {
    const ofLast = Array.filter(messages, (line) => {
      return line.message.id === last.message.id;
    });

    return Array.join(Array.flatMap(ofLast, lineText), '\n');
  });
};
