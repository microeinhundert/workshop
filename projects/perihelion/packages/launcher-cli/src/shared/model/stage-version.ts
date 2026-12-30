import { InnerPath, type Product, Version } from '@microeinhundert/updates';
import { Schema, Struct } from 'effect';

/**
 * One Version of the Stage, as the Version list names it.
 */
export const StageVersion = Version.mapFields(
  Struct.assign({
    /**
     * The version of the Remote Control API the Stage speaks.
     */
    apiVersion: Schema.Int,
    /**
     * The program inside the unpacked archive that starts the Stage.
     */
    executable: InnerPath,
  }),
);

/**
 * One Version of the Stage.
 */
export type StageVersion = typeof StageVersion.Type;

/**
 * The Stage, as a product that has Versions.
 */
export const STAGE: Product<StageVersion> = {
  executableOf: ({ executable }) => {
    return executable;
  },
  identifier: 'com.microeinhundert.perihelion.stage',
  version: StageVersion,
};
