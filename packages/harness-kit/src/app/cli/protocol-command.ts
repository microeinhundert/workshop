import { Command } from 'effect/cli';

import { DECIDE_OPERATION } from '#src/features/hook/model/decide-operation.ts';
import { RESOLVE_PROJECT_OPERATION } from '#src/features/project/model/project-operations.ts';
import { COUNT_OPERATION, SEARCH_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import { printProtocolSchemas } from '#src/shared/lib/protocol-schema-print.ts';
import { CAPABILITIES_OPERATION } from '#src/shared/model/protocol-message.ts';

/**
 * Every operation the kit calls an external executable with: the `capabilities` every adapter answers, an external
 * Policy's `decide`, the tracker operations, and a project source command's `resolve_project`.
 */
const PROTOCOL_OPERATIONS = [CAPABILITIES_OPERATION, DECIDE_OPERATION, COUNT_OPERATION, SEARCH_OPERATION, RESOLVE_PROJECT_OPERATION];

/**
 * `protocol schema`: prints the JSON Schemas of the executable protocol, for an external Policy or adapter written in
 * another language.
 */
const schemaCommand = Command.make('schema', {}, () => {
  return printProtocolSchemas(PROTOCOL_OPERATIONS);
}).pipe(Command.withDescription('Print the JSON Schemas of the messages external Policies and adapters exchange with the kit'));

/**
 * `protocol`: the executable protocol of external Policies and adapters.
 */
export const protocolCommand = Command.make('protocol').pipe(Command.withDescription('The protocol of external Policies and adapters: `<executable> <operation>`, one JSON object in and one out'), Command.withSubcommands([schemaCommand]));
