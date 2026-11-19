import { SuperHeaders } from 'remix/headers';
import { createRedirectResponse } from 'remix/response/redirect';

/**
 * Redirects a completed form submission so a reload does not submit it again.
 */
export const redirect = (location: string) => {
  return createRedirectResponse(location, { headers: new SuperHeaders({ cacheControl: { noStore: true, private: true } }), status: 303 });
};
