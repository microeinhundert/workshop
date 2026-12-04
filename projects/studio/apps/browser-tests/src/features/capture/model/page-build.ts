import { Array, Option, pipe, Result, Schema } from 'effect';
import { Url, UrlParams } from 'effect/http';

/**
 * The addresses of the resources a page loaded, as `readResources` returns them from the page.
 */
const ResourceAddressesSchema = Schema.Array(Schema.String);

/**
 * Reads what `readResources` returned from the page.
 */
export const decodeResourceAddresses = Schema.decodeUnknownEffect(ResourceAddressesSchema);

/**
 * The path of the Site's entry script, whose `v` query parameter pins it to the build.
 */
const ENTRY_SCRIPT = '/assets/hydrate.js';

/**
 * The build hash an address carries when it is the Site's entry script on `origin`: its `v` query parameter.
 */
const entryBuild = (origin: string) => {
  return (address: string) => {
    return pipe(
      Result.getSuccess(Url.fromString(address)),
      Option.filter((url) => {
        return url.origin === origin && url.pathname === ENTRY_SCRIPT;
      }),
      Option.flatMap((url) => {
        return UrlParams.getFirst(Url.urlParams(url), 'v');
      }),
    );
  };
};

/**
 * The build hash of the Site the page loaded: the `v` query parameter of its `hydrate.js` address, a content hash of the
 * whole build; none when the page loaded no `hydrate.js`.
 */
export const buildHash = (addresses: readonly string[], origin: string) => {
  return Array.findFirst(addresses, (address) => {
    return entryBuild(origin)(address);
  });
};
