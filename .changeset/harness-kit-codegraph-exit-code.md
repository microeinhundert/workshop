---
'@microeinhundert/harness-kit': patch
---

The codegraph Policy reads the exit code of a background index build only from decimal digits, so an end line that names none (`0x10`, `1.`) no longer counts as a failed build.
