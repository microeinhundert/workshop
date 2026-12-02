import { Schema } from 'effect';

import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * How a defect of a call travels to the browser: its name and message, without a stack and without the error it
 * wraps. The pages show every defect as the same unexpected-failure notice.
 */
export const RPC_DEFECT = Schema.Defect({
  excludeCause: true,
});

/**
 * How every Studio RPC fails: with a Studio failure, and with its defects sent through `RPC_DEFECT`. Every call spreads
 * these options, and the contract's tests reject a call that fails any other way.
 */
export const STUDIO_FAILURES = {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
};
