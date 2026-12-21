---
sakto: patch
---

`implement` fixes a review finding only when its likely harm outweighs the smallest fix and the
complexity that fix leaves behind. It decides to fix or leave each finding for good, tells you about
each defect left in and why, and can still open a ready pull request. Explicit requirements are
always met, and a security hole or permanent data loss is fixed or returned to you. Reviews note
when a trigger is rare and never drop a finding because its fix looks costly.
