/**
 * A pure factory `studio/no-service-constructor-imports` lets a module import: it builds a plain value, no service.
 */
export const makeLexer = (source: string) => {
  return {
    offset: 0,
    source,
  };
};
