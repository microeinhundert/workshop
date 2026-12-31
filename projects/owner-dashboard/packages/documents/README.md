# @microeinhundert/owner-dashboard-documents

This package holds the fields of every document of the [Dashboard](../../README.md), once for the page that reads them and for the command that checks what a session writes. The package is private.

## Reference

- **Patient for the page.** A schema takes a field that cannot be read for absent, so one bad field never costs more than itself.
- **Exact for a writer.** `problemsOf` reads the same schemas with nothing forgiven: an unknown field, a word the page does not know, a time without its zone and a field that only the owner writes are each named.
- **One file for each collection**, such as [`merge-fields.ts`](src/features/collections/model/merge-fields.ts). [`collection-rules.ts`](src/features/collections/model/collection-rules.ts) says what a new document needs and what is the owner's.
