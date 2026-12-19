# `sakto`

A good coding agent knows when to stop.

_Sakto_ (SAK-toh) means "just right" in Tagalog. These skills help your coding agent take a task as
far as you want it to go.

## How it works

Ask "Why does login fail?" and you get an explanation. Say "Fix login" and you get a pull request
with a fix and proof that it works.

If the agent can't verify the fix, it opens a draft and tells you what's missing. You decide whether
it should monitor CI or merge.

[Investigate](skills/investigate/SKILL.md) explains failures and checks outcomes.
[Implement](skills/implement/SKILL.md) fixes bugs and adds features such as CSV export. Ask to keep
changes local so the agent does not push or open a PR. If the task already has a PR, you get the
local changes and a link to that PR.

The installer, monitoring and merge skills are still in design.

[Write and assess a skill](./docs/development.md#write-and-assess-a-skill)

[Architecture decisions and open questions](./docs/adr/README.md)
