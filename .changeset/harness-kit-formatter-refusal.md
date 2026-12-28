---
'@microeinhundert/harness-kit': patch
---

`format-on-edit` tells the agent when the formatter refuses the edited file. A formatter that exits with a code other than 0, as on a syntax error, was ignored before, so the file stayed unformatted without a word. The agent now reads the file, the exit code and the first lines the formatter wrote with the answer of its edit. The edit still stands, and nothing is said of a formatter that exits with 0.
