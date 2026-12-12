---
'@microeinhundert/docs': patch
---

The shell now owns the generation of a kit's reference pages: a docs app passes `referenceGenerator` its printer, its decoder and its pages, and runs `generatedPagesMain` as its `cli.ts`, instead of copying both.
