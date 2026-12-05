---
'@microeinhundert/harness-kit': patch
---

The Gate counts a process of another user as alive. Its liveness probe (`kill -s 0`) treated a refused signal (EPERM, as for a process of another user or another namespace sharing the checkout) like a missing process, so a live run or process group was judged gone and its record could be taken over; only a process that is not there counts as gone now.
