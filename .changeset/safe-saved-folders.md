---
'sakto': patch
---

Save captures in the Git folder of the worktree they belong to, and block Git in the folder that
holds saved designs, so a command run there cannot push the wrong branch. Removing a worktree now
also removes its captures.
