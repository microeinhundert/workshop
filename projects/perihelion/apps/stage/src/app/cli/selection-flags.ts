import { type PanelSelection, type Selection, SelectionCount, SelectionGroups, SelectionOffset, SelectionOrder } from '@microeinhundert/perihelion-remote-control';
import { Effect, Option, Record, Schema } from 'effect';
import { Flag, Primitive } from 'effect/cli';

import { given } from '#src/app/cli/given-flag.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';

/**
 * The rules of a selection of LED panels as their flags give them, each none where it is not given, written as the
 * client's selection with only those given.
 */
const PanelRules = Schema.Struct({
  blocks: given(SelectionCount),
  every: given(SelectionCount),
  groups: given(SelectionGroups),
  offset: given(SelectionOffset),
  order: given(SelectionOrder),
  wings: given(SelectionCount),
});

/**
 * The rules of a selection of LED panels as their flags give them.
 */
export type PanelRules = typeof PanelRules.Type;

/**
 * The rules of a selection of lights as their flags give them: those of the panels, and which way the wings aim.
 */
const SelectionRules = Schema.Struct({
  ...PanelRules.fields,
  isPanMirrored: given(Schema.Boolean),
  isTiltMirrored: given(Schema.Boolean),
});

/**
 * The rules of a selection of lights as their flags give them.
 */
export type SelectionRules = typeof SelectionRules.Type;

/**
 * Writes the rules as the client's selection of panels; values the flags already read always write.
 */
const writePanelRules = Schema.encodeEffect(PanelRules);

/**
 * Writes the rules as the client's selection of lights; values the flags already read always write.
 */
const writeRules = Schema.encodeEffect(SelectionRules);

/**
 * Whether a selection has a rule, none given leaving it out of the entry.
 */
const hasRule = (selection: PanelSelection | Selection) => {
  return !Record.isEmptyReadonlyRecord<string, unknown>({
    ...selection,
  });
};

/**
 * The flags of the rules of a selection of LED panels, one for each.
 */
export const PANEL_FLAGS = {
  blocks: schemaFlag(Primitive.Int, 'blocks', SelectionCount).pipe(Flag.optional, Flag.withDescription('How many neighbours share a place in a spread or a phaser')),
  every: schemaFlag(Primitive.Int, 'every', SelectionCount).pipe(Flag.optional, Flag.withDescription('Pick every so many of those named: 2 every second, from --offset on')),
  groups: schemaFlag(Primitive.Int, 'groups', SelectionGroups).pipe(Flag.optional, Flag.withDescription('Start the places again after so many, so that 2 lets two values take turns; 0 never does')),
  offset: schemaFlag(Primitive.Int, 'offset', SelectionOffset).pipe(Flag.optional, Flag.withDescription('The first of those named to pick, from 0')),
  order: wordFlag('order', SelectionOrder.literals).pipe(Flag.optional, Flag.withDescription('What is counted: each by itself, the lines they stand in, or the places within a line')),
  wings: schemaFlag(Primitive.Int, 'wings', SelectionCount).pipe(Flag.optional, Flag.withDescription('Cut the places into so many parts, every second one running backwards: 2 mirrors them about the middle')),
};

/**
 * The flags of the rules of a selection of lights, one for each.
 */
export const SELECTION_FLAGS = {
  ...PANEL_FLAGS,
  isPanMirrored: Flag.Boolean('mirror-pan').pipe(Flag.optional, Flag.withDescription('Turn the pan the other way in the wings that run backwards')),
  isTiltMirrored: Flag.Boolean('mirror-tilt').pipe(Flag.optional, Flag.withDescription('Turn the tilt the other way in them: a projector’s tilt, and what a swing adds to a head’s')),
};

/**
 * The selection of LED panels the flags give, none where they give no rule.
 */
export const panelSelectionOf = (rules: PanelRules) => {
  return writePanelRules(rules).pipe(Effect.orDie, Effect.map(Option.liftPredicate(hasRule)));
};

/**
 * The selection of lights the flags give, none where they give no rule.
 */
export const selectionOf = (rules: SelectionRules) => {
  return writeRules(rules).pipe(Effect.orDie, Effect.map(Option.liftPredicate(hasRule)));
};
