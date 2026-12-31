import { DeskName } from '@microeinhundert/perihelion-remote-control';
import { Schema } from 'effect';

/**
 * The name of a stored position, as a preset has one.
 */
export const PositionName = DeskName.pipe(Schema.brand('PositionName'));

/**
 * The name of a stored position.
 */
export type PositionName = typeof PositionName.Type;

/**
 * The name of a Look, as a preset has one.
 */
export const LookName = DeskName.pipe(Schema.brand('LookName'));

/**
 * The name of a Look.
 */
export type LookName = typeof LookName.Type;
