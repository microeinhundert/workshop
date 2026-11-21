import { Result, Schema } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Roles an uploaded image can take on a draft.
 */
export const ImageRoleSchema = Schema.Literals(['scene', 'person', 'reference']);

/**
 * Roles an uploaded image can take on a draft.
 */
export type ImageRole = typeof ImageRoleSchema.Type;

/**
 * Type guard for the roles an uploaded image can take.
 */
const isImageRole = Schema.is(ImageRoleSchema);

/**
 * Validates a requested image role.
 */
export const requireImageRole = (role: string): Result.Result<ImageRole, ValidationError> => {
  if (!isImageRole(role)) {
    return Result.fail(
      ValidationError.make({
        message: 'Invalid image role',
      }),
    );
  }

  return Result.succeed(role);
};
