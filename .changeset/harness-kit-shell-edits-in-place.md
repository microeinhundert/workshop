---
'@microeinhundert/harness-kit': patch
---

`shell-edits` credits a stream editor in place only with the files it is given. After `sed -i s/1/2/ message.txt && npx vp fmt src` the agent was told that it had changed every file the formatter wrote through `sed`; now nothing is named.

Where the line does not tell the files (`sed -i … src/*.ts`, `xargs sed -i …`), every changed file is named as before.
