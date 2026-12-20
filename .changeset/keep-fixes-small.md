---
sakto: patch
---

Implement fixes a review finding only when it breaks the requested outcome. It reports a risk that
guidance cannot prevent, and it returns a finding that would change an agreed decision to the user.
It stops to reassess when repairs raise at least as many new findings as they fix. Reviews flag
additions the outcome does not need.
