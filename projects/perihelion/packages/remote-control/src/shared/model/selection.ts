import { Number, Record, Schema } from 'effect';

import { FIXTURE_GROUP_SIZES } from '#src/shared/model/fixture-groups.ts';
import { between } from '#src/shared/model/measure-range.ts';

/**
 * The most heads an entry names: the largest group's. No bank holds as many projectors.
 */
const LARGEST_GROUP = Number.ReducerMax.combineAll(Record.values(FIXTURE_GROUP_SIZES.entries));

/**
 * How many of what a selection counts one of its rules takes in, from 1.
 */
export const SelectionCount = Schema.Int.check(between(1, LARGEST_GROUP)).pipe(Schema.brand('SelectionCount'));

/**
 * Where a selection begins to count, from 0.
 */
export const SelectionOffset = Schema.Int.check(between(0, LARGEST_GROUP - 1)).pipe(Schema.brand('SelectionOffset'));

/**
 * After how many places a selection starts them again, 0 for never.
 */
export const SelectionGroups = Schema.Int.check(between(0, LARGEST_GROUP)).pipe(Schema.brand('SelectionGroups'));

/**
 * What a selection counts: each head or projector by itself, the lines they stand in (a rail, a batten, a ladder, a gap
 * column), or the places within a line.
 */
export const SelectionOrder = Schema.Literals(['heads', 'lines', 'cells']);

/**
 * What a selection counts.
 */
export type SelectionOrder = typeof SelectionOrder.Type;

/**
 * Which of the heads or projectors an entry names it programs, and the place each has in a spread of values or a
 * phaser. The rules apply one after another, each to what the one before it left: the offset and `every` pick, `blocks`
 * let neighbours share a place, `wings` mirror the places and `groups` repeat them.
 */
export const Selection = Schema.Struct({
  blocks: SelectionCount.annotate({
    default: SelectionCount.make(1),
    description: 'How many neighbours share a place.',
  }).pipe(Schema.optionalKey),
  every: SelectionCount.annotate({
    default: SelectionCount.make(1),
    description: 'How far on the next one picked is: 1 picks all, 2 every second.',
  }).pipe(Schema.optionalKey),
  groups: SelectionGroups.annotate({
    default: SelectionGroups.make(0),
    description: 'After how many places they start again, so 2 lets two values take turns. 0 never starts them again.',
  }).pipe(Schema.optionalKey),
  isPanMirrored: Schema.Boolean.annotate({
    default: false,
    description: 'Whether the wings that run backwards turn the pan the other way, so the two sides of the Stage mirror each other.',
  }).pipe(Schema.optionalKey),
  isTiltMirrored: Schema.Boolean.annotate({
    default: false,
    description: 'Whether they turn the tilt the other way: a projector’s tilt, and what a swing adds to a head’s.',
  }).pipe(Schema.optionalKey),
  offset: SelectionOffset.annotate({
    default: SelectionOffset.make(0),
    description: 'The first one picked, counted from 0. The stage refuses one past all the entry names.',
  }).pipe(Schema.optionalKey),
  order: SelectionOrder.annotate({
    default: 'heads',
    description: 'What is counted: each by itself, the lines they stand in, where a whole line shares a place, or the places within a line, where the first of every line shares one.',
  }).pipe(Schema.optionalKey),
  wings: SelectionCount.annotate({
    default: SelectionCount.make(1),
    description: 'Into how many parts the places are cut, every second one running backwards: 2 mirrors them about the middle.',
  }).pipe(Schema.optionalKey),
});

/**
 * Which of the heads or projectors an entry names it programs, and in which places.
 */
export type Selection = typeof Selection.Type;
