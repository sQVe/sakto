---
sakto: minor
---

Agent PR bodies now describe the change, why it was made and what proves it, instead of how the
agent worked. Blockers stay out of the body: the PR stays a draft and the agent's reply names them.

A PR whose work builds on another open PR now opens against that PR's branch and is linked into a
stack with `gh stack`.
