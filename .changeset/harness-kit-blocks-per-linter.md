---
'@microeinhundert/harness-kit': patch
---

`lint-on-stop` counts the blocks in a row for each linter. A linter that has blocked three times in a row no longer holds the turn, with a note that names it, and the other linters still do; until now one lasting failure let every linter of the entry through.
