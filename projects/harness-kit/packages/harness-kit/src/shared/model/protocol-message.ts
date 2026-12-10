// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { type Duration, type Effect, Schema } from 'effect';

/**
 * The version of the executable protocol every message carries in its `protocol` field.
 */
export const PROTOCOL_VERSION = 1;

/**
 * The `protocol` field of every message, request and response alike.
 */
const ProtocolVersionSchema = Schema.Literal(PROTOCOL_VERSION).annotate({
  description: 'The version of the executable protocol the message follows; it is always `1`.',
});

/**
 * The name of an operation, the one argument an external executable runs with: lowercase words joined by `_`, such as
 * `get_issue`. Nothing else goes on its command line, so no secret ever does.
 */
export const OperationNameSchema = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]*$/u)).pipe(
  Schema.annotate({
    description: 'The name of an operation: lowercase words joined by `_`.',
    examples: ['get_issue'],
  }),
  Schema.brand('OperationName'),
);

/**
 * The name of an operation.
 */
export type OperationName = typeof OperationNameSchema.Type;

/**
 * Why a remote refused an operation: `auth` (credentials missing, expired or refused), `not_found` (what the input
 * names does not exist), `invalid` (the input is wrong), `network` (the remote could not be reached) or `unsupported`
 * (the adapter has no such operation).
 */
export const RefusalKindSchema = Schema.Literals(['auth', 'invalid', 'network', 'not_found', 'unsupported']).annotate({
  description:
    'Why the remote refused the operation: `auth` (credentials missing, expired or refused), `not_found` (what the input names does not exist), `invalid` (the input is wrong), `network` (the remote could not be reached) or `unsupported` (the adapter has no such operation).',
});

/**
 * Why a remote refused an operation.
 */
export type RefusalKind = typeof RefusalKindSchema.Type;

/**
 * The response of an executable that exits with 1: the remote refused the operation, for the given reason.
 */
export const RefusalResponseSchema = Schema.Struct({
  error: Schema.Struct({
    kind: RefusalKindSchema,
    message: Schema.String.annotate({
      description: 'What the remote said in words, for the person who reads the refusal.',
      examples: ['Bad credentials: the token has expired.'],
    }),
  }).annotate({
    description: 'Why the operation was refused.',
  }),
  protocol: ProtocolVersionSchema,
});

/**
 * Reads the response of an executable that exits with 1 from its standard output.
 */
export const decodeRefusalResponse = Schema.decodeEffect(Schema.fromJsonString(RefusalResponseSchema));

/**
 * A schema an operation's input or output is written with, as JSON without services.
 */
type MessageCodec<Value, Encoded> = Schema.Codec<Value, Encoded>;

/**
 * One operation of the protocol: its name and the messages it exchanges.
 */
export interface Operation<Input, InputEncoded, Output, OutputEncoded> {
  readonly decodeResponse: (text: string) => Effect.Effect<OperationResponse<Output>, Schema.SchemaError>;
  readonly encodeRequest: (request: OperationRequest<Input>) => Effect.Effect<string, Schema.SchemaError>;
  readonly name: OperationName;
  /**
   * What goes on the executable's standard input, `{"protocol": 1, "input": …}`.
   */
  readonly request: MessageCodec<OperationRequest<Input>, OperationEnvelope<'input', InputEncoded>>;
  /**
   * What an executable that exits with 0 prints on its standard output, `{"protocol": 1, "output": …}`.
   */
  readonly response: MessageCodec<OperationResponse<Output>, OperationEnvelope<'output', OutputEncoded>>;
}

/**
 * A message of the protocol: its version and the given field.
 */
type OperationEnvelope<Field extends string, Value> = {
  readonly [Key in Field]: Value;
} & {
  readonly protocol: typeof PROTOCOL_VERSION;
};

/**
 * The request of an operation with the given input.
 */
export type OperationRequest<Input> = OperationEnvelope<'input', Input>;

/**
 * The response of an operation with the given output.
 */
export type OperationResponse<Output> = OperationEnvelope<'output', Output>;

/**
 * Defines an operation by its name and the schemas of its input and output, which also give it its JSON Schemas
 * (`harness-kit protocol schema`). Call it at module scope: it builds the operation's codecs.
 */
export const defineOperation = <Input, InputEncoded, Output, OutputEncoded>(name: string, input: MessageCodec<Input, InputEncoded>, output: MessageCodec<Output, OutputEncoded>): Operation<Input, InputEncoded, Output, OutputEncoded> => {
  const request = Schema.Struct({
    input: input.pipe(
      Schema.annotateEncoded({
        description: 'What the operation reads, as the operation defines it.',
      }),
    ),
    protocol: ProtocolVersionSchema,
  });

  const response = Schema.Struct({
    output: output.pipe(
      Schema.annotateEncoded({
        description: 'What the operation answers, as the operation defines it.',
      }),
    ),
    protocol: ProtocolVersionSchema,
  });

  return {
    decodeResponse: Schema.decodeEffect(Schema.fromJsonString(response)),
    encodeRequest: Schema.encodeEffect(Schema.fromJsonString(request)),
    name: OperationNameSchema.make(name),
    request,
    response,
  };
};

/**
 * An external executable as a configuration names it: the path it runs at and how long one call may take before it is
 * stopped. It may be written in any language.
 */
export interface ExternalExecutable {
  readonly executable: string;
  readonly timeout: Duration.Duration;
}

/**
 * `capabilities`, the operation every adapter answers: the operations it supports. An adapter kind reads more fields of
 * the same response with its own definition of the operation, such as a tracker's key pattern.
 */
export const CAPABILITIES_OPERATION = defineOperation(
  'capabilities',
  // An empty object; a record of no values, since the JSON Schema of an empty struct reads "anything but null".
  Schema.Record(Schema.String, Schema.Never),
  Schema.Struct({
    operations: Schema.Array(OperationNameSchema).annotate({
      description: 'The names of the operations the adapter supports.',
    }),
  }),
);

/**
 * The response of an executable that exits with 1.
 */
export type RefusalResponse = typeof RefusalResponseSchema.Type;
