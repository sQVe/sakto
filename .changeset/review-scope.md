---
sakto: patch
---

`implement` now asks its reviewer for the full review, including whether a refactoring made the code
easier to understand. It discards a refactoring that makes anything harder to understand or change,
and adds new checks beside the project's required checks instead of inside them.
