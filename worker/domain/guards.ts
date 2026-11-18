import { Result } from 'effect';
import type {
  Choices,
  Outfit,
  ReferenceSet,
  ParentRef,
  ImageRole,
  ImageReference,
} from './types.ts';
import {
  ValidationError,
  MissingReferenceError,
  GenerationNotReadyError,
} from './errors.ts';
export function requireIdentifier(
  value: unknown,
): Result.Result<string, ValidationError> {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value)
    ? Result.succeed(value)
    : Result.fail(new ValidationError('Invalid identifier'));
}
export function requireImageRole(
  role: unknown,
): Result.Result<ImageRole, ValidationError> {
  return role === 'scene' || role === 'person' || role === 'reference'
    ? Result.succeed(role)
    : Result.fail(new ValidationError('Invalid image role'));
}
export const requireReferencePair = ({
  scene,
  person,
}: ReferenceSet): Result.Result<
  { scene: ImageReference; person: ImageReference },
  MissingReferenceError
> =>
  scene && person
    ? Result.succeed({ scene, person })
    : Result.fail(new MissingReferenceError('Add scene and person images first'));
export const requireRevisedPrompt = (
  pending: boolean | undefined,
): Result.Result<void, ValidationError> =>
  pending
    ? Result.fail(
        new ValidationError(
          'Save the complete revised composition prompt before generating this fresh version',
        ),
      )
    : Result.succeed(undefined);
export const requireGenerationReady = (
  ready: boolean,
  message: string,
): Result.Result<void, GenerationNotReadyError> =>
  ready ? Result.succeed(undefined) : Result.fail(new GenerationNotReadyError(message));
export function requireChoices(choices: Choices) {
  return Result.try({
    try: () => JSON.stringify(choices),
    catch: () => new ValidationError('Invalid choices'),
  }).pipe(
    Result.flatMap((text) =>
      text.length <= 10000
        ? Result.succeed(choices)
        : Result.fail(new ValidationError('Choices too long')),
    ),
  );
}
export const requireOutfits = (
  outfits: Outfit[],
): Result.Result<Outfit[], ValidationError> =>
  Array.isArray(outfits) && outfits.length <= 6
    ? Result.succeed(outfits)
    : Result.fail(new ValidationError('Invalid outfits'));
export const requireEditInstruction = (
  instruction: string,
): Result.Result<string, ValidationError> =>
  typeof instruction === 'string' && !!instruction.trim() && instruction.length <= 20000
    ? Result.succeed(instruction.trim())
    : Result.fail(new ValidationError('Provide the follow-up edit instruction'));
export const requireOriginalRevisionReferences = (
  parent: ParentRef | null | undefined,
  mode: string | null | undefined,
): Result.Result<void, ValidationError> =>
  parent && mode !== 'original'
    ? Result.fail(
        new ValidationError(
          'This older draft uses a generated base. Create a fresh prompt revision with compose_edit from its completed source version.',
        ),
      )
    : Result.succeed(undefined);
