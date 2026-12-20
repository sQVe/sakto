---
sakto: patch
---

Implement tries removing or simplifying existing logic before adding code. After review, it fixes
regressions and unmet requirements, removes additions the outcome does not need and leaves other
findings unfixed. It reports a race that only a platform setting closes as a risk, and it stops when
a fix would change a decision the user agreed to. Reviews flag unneeded additions.
