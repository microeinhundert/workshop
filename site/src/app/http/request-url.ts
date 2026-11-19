import { Result } from 'effect';
import { Url } from 'effect/http';

import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Parses the absolute URL of an incoming request; the runtime only hands over valid URLs.
 */
export const requireRequestUrl = (href: string) => {
  return Result.mapError(Url.fromString(href), () => {
    return ValidationError.make({ message: 'Invalid request URL' });
  });
};
