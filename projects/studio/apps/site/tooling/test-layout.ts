/**
 * The constructor call that defines an Effect UI component in a module's source.
 */
const COMPONENT_DEFINITION = /\bHtml\.component\(/u;

/**
 * Whether a module's source defines an Effect UI component, which must have a test at its mirrored path.
 */
export const definesComponent = (source: string): boolean => {
  return COMPONENT_DEFINITION.test(source);
};
