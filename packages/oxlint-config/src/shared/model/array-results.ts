/**
 * The functions of `Array` whose result is no array of unknown length: a tuple, which a read by index types without an
 * `undefined`, or the caller's own type (`reduce`, `reduceRight`, the `match` family), an element, which may be a
 * string (`headNonEmpty`, `max`), a record (`groupBy`) or a string (`join`).
 */
export const NON_ARRAY_RESULTS = [
  'Array.getUnsafe',
  'Array.groupBy',
  'Array.headNonEmpty',
  'Array.lastNonEmpty',
  'Array.max',
  'Array.min',
  'Array.join',
  'Array.match',
  'Array.matchLeft',
  'Array.matchRight',
  'Array.reduce',
  'Array.reduceRight',
  'Array.mapAccum',
  'Array.partition',
  'Array.separate',
  'Array.span',
  'Array.splitAt',
  'Array.splitAtNonEmpty',
  'Array.splitWhere',
  'Array.unappend',
  'Array.unprepend',
  'Array.unzip',
];
