import type { WireRef } from '@microeinhundert/studio-site/tests/helpers/addresses.ts';
import type { ToolName } from '@microeinhundert/studio-site/tests/helpers/tool-success.ts';
import type { WireArguments } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import type { Effect, Schema } from 'effect';

import type { SelectBflBehaviour } from '#src/features/seeding/lib/bfl-behaviour-selection.ts';

/**
 * A generation a builder brought the Site to, by the reference its tools take.
 */
interface BuiltGeneration {
  readonly ref: WireRef;
}

/**
 * What the scenario builders use of the seeded Site (`SeededStudio`): its key connection, the stand-in's
 * behaviour switch, the Site's own scenario builders up to a completed generation and its tools.
 */
export interface ScenarioStudio {
  readonly completed: Effect.Effect<unknown, Schema.SchemaError>;
  readonly connect: Effect.Effect<void>;
  readonly prepared: Effect.Effect<BuiltGeneration, Schema.SchemaError>;
  readonly selectBflBehaviour: SelectBflBehaviour;
  readonly submitted: Effect.Effect<BuiltGeneration, Schema.SchemaError>;
  readonly tool: (name: ToolName, args?: WireArguments) => Effect.Effect<unknown, Schema.SchemaError>;
}
