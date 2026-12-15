import { it } from '@effect/vitest';
import { Schema } from 'effect';

const show = (label: string, s: Schema.Top) => {
  console.log(label, JSON.stringify(Schema.toJsonSchemaDocument(Schema.Struct({ a: s })).schema.properties));
};
it('prints', () => {
  show('E unknown', Schema.Unknown.annotate({ description: 'D' }));
  show('F optionalKey unknown', Schema.optionalKey(Schema.Unknown.annotate({ description: 'D' })));
  show('G Json', Schema.optionalKey(Schema.Json.annotate({ description: 'D' })));
  show('H Union', Schema.optionalKey(Schema.Union([Schema.String, Schema.Number]).annotate({ description: 'D' })));
  show('I Option', Schema.OptionFromOptionalKey(Schema.Unknown).pipe(Schema.annotateEncoded({ description: 'D' })));
});
