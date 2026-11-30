import { Context } from 'effect';
import { Tool } from 'effect/ai';

/**
 * Hints shared by every Studio tool: it works on the user's own Studio, never on the open world, adds rather
 * than destroys, and publishes a closed input schema whose extra properties fail decoding.
 */
export const STUDIO_TOOL = Context.make(Tool.Destructive, false).pipe(Context.add(Tool.OpenWorld, false), Context.add(Tool.Strict, true));

/**
 * Hints of a tool that only reads the user's Studio.
 */
export const READING_TOOL = STUDIO_TOOL.pipe(Context.add(Tool.Readonly, true));

/**
 * Hints of a tool that deletes saved data; repeating the call deletes nothing more.
 */
export const DELETING_TOOL = STUDIO_TOOL.pipe(Context.add(Tool.Destructive, true), Context.add(Tool.Idempotent, true));

/**
 * Hints of a tool that reaches outside the Studio: paid work at the external image provider, or an image on the
 * public web.
 */
export const OPEN_WORLD_TOOL = STUDIO_TOOL.pipe(Context.add(Tool.OpenWorld, true));

/**
 * Hints of a tool that reads from the open world without changing anything: a search or a fetch at a photograph
 * provider.
 */
export const READING_OPEN_WORLD_TOOL = OPEN_WORLD_TOOL.pipe(Context.add(Tool.Readonly, true));
