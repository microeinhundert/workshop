import { Schema } from 'effect';

import { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * Every failure a tool reports to the model: the Studio's own failures and a missing sign-in.
 */
export const ToolFailureSchema = Schema.Union([StudioFailureSchema, AuthenticationError]);
