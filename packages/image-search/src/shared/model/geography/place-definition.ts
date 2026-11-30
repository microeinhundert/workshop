import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import type { GeoBox } from '#src/shared/model/geography/geo-point.ts';

/**
 * A place a search offers as a shortcut, as the table writes it: its name, the box that bounds it (the area its
 * `nearcoord:` circle covers, and the area a camera coordinate must lie in), and its country when it lies in one. Its id
 * is its key in the table.
 */
export interface PlaceDefinition {
  readonly box: GeoBox;
  readonly country?: CountryCode;
  readonly label: string;
}
