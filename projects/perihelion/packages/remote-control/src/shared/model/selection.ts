// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Number, Record, Schema } from 'effect';

import { FIXTURE_GROUP_SIZES } from '#src/shared/model/fixture-groups.ts';
import { between } from '#src/shared/model/measure-range.ts';

/**
 * The most heads an entry names: the largest group's.
 */
const LARGEST_GROUP = Number.ReducerMax.combineAll(Record.values(FIXTURE_GROUP_SIZES.entries));

/**
 * How many of what a selection counts one of its rules takes in, from 1 to the most an entry names.
 */
const countTo = (most: number) => {
  return Schema.Int.check(between(1, most)).pipe(Schema.brand('SelectionCount'));
};

/**
 * Where a selection begins to count, from 0 to the last an entry names.
 */
const offsetWithin = (most: number) => {
  return Schema.Int.check(between(0, most - 1)).pipe(Schema.brand('SelectionOffset'));
};

/**
 * After how many places a selection starts them again, 0 for never.
 */
const groupsTo = (most: number) => {
  return Schema.Int.check(between(0, most)).pipe(Schema.brand('SelectionGroups'));
};

/**
 * How many of what a selection counts one of its rules takes in, from 1. A
 * selection of lasers or of LED panels takes no more than an entry names of them.
 */
export const SelectionCount = countTo(LARGEST_GROUP);

/**
 * Where a selection begins to count, from 0.
 */
export const SelectionOffset = offsetWithin(LARGEST_GROUP);

/**
 * After how many places a selection starts them again, 0 for never.
 */
export const SelectionGroups = groupsTo(LARGEST_GROUP);

/**
 * What a selection counts: each head, projector or panel by itself, the lines they
 * stand in (a rail, a batten, a ladder, a gap column), or the places within a line.
 */
export const SelectionOrder = Schema.Literals(['heads', 'lines', 'cells']);

/**
 * What a selection counts.
 */
export type SelectionOrder = typeof SelectionOrder.Type;

/**
 * A rule of a selection that counts from 1, which changes nothing at 1.
 */
const countingRule = (most: number, description: string) => {
  return countTo(most)
    .annotate({
      default: SelectionCount.make(1),
      description,
    })
    .pipe(Schema.optionalKey);
};

/**
 * The rules of a selection that count nothing.
 */
const UNCOUNTED_RULES = {
  isPanMirrored: Schema.Boolean.annotate({
    default: false,
    description: 'Whether the wings that run backwards turn the pan the other way, so the two sides of the Stage mirror each other.',
  }).pipe(Schema.optionalKey),
  isTiltMirrored: Schema.Boolean.annotate({
    default: false,
    description: 'Whether they turn the tilt the other way: a projector’s tilt, and what a swing adds to a head’s.',
  }).pipe(Schema.optionalKey),
  order: SelectionOrder.annotate({
    default: 'heads',
    description: 'What is counted: each by itself, the lines they stand in, where a whole line shares a place, or the places within a line, where the first of every line shares one.',
  }).pipe(Schema.optionalKey),
};

/**
 * Which of those an entry names it programs, and the place each has in a spread of values or a phaser, where an entry
 * names no more than `most`. The rules apply one after another, each to what the one before it left: the offset and
 * `every` pick, `blocks` let neighbours share a place, `wings` mirror the places and `groups` repeat them.
 */
export const selectionOver = (most: number) => {
  return Schema.Struct({
    ...UNCOUNTED_RULES,
    blocks: countingRule(most, 'How many neighbours share a place.'),
    every: countingRule(most, 'How far on the next one picked is: 1 picks all, 2 every second.'),
    groups: groupsTo(most)
      .annotate({
        default: SelectionGroups.make(0),
        description: 'After how many places they start again, so 2 lets two values take turns. 0 never starts them again.',
      })
      .pipe(Schema.optionalKey),
    offset: offsetWithin(most)
      .annotate({
        default: SelectionOffset.make(0),
        description: 'The first one picked, counted from 0. The Stage refuses one past the last there is to pick.',
      })
      .pipe(Schema.optionalKey),
    wings: countingRule(most, 'Into how many parts the places are cut, every second one running backwards: 2 mirrors them about the middle.'),
  });
};

/**
 * Which of the heads an entry names it programs, and the place each has.
 */
export const Selection = selectionOver(LARGEST_GROUP);

/**
 * Which of the heads or projectors an entry names it programs, and in which places.
 */
export type Selection = typeof Selection.Type;
