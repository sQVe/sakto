---
sakto: minor
---

`implement` and `pr` remove unnecessary comments that a change adds before opening a pull request.
They keep comments that explain something surprising and leave older comments alone. `pr` removes
them in a separate commit and reruns any check it cites as proof.
