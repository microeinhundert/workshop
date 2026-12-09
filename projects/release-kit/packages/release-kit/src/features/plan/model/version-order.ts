import { Option, Order, Result, SemVer } from 'effect';

/**
 * A version string parsed as semver (`SemVer.parse` of `effect`), none where it is malformed.
 */
export const parsedVersion = (version: string) => {
  return Result.getSuccess(SemVer.parse(version));
};

/**
 * Versions in semver's precedence (`SemVer.Order` of `effect`): `major.minor.patch` numerically, then a prerelease
 * before its release, its identifiers compared one by one; build metadata does not count. Every version it is given
 * was checked well-formed first: the plan's by observe, and the intended release `approve` compares by `approve`
 * itself, both failing `VersionMalformed` on any other. So the order of a malformed one, first, never decides
 * anything.
 */
export const VersionOrder: Order.Order<string> = Order.mapInput(Option.makeOrder(SemVer.Order), parsedVersion);
