# ADR 0086: Keep Git in saved folders off the wrong branch

**Date**: 2026-12-27\
**Status**: Accepted

## Context

Skills save captures and designs inside Git's own folders, so they stay out of commits. All
worktrees share the common folder, and Git run from inside it uses the main checkout's branch, or
the default branch of a bare repository. An agent that went there to attach pictures pushed the
wrong commit to a PR branch.

## Decision

Save captures in the Git folder of the worktree they belong to. Git run beside them uses that
worktree's branch, with nothing for an agent to remember.

Keep designs in the common folder, because every worktree must find them and they must outlive it.
Block Git there with an empty file named `.git`, which stops Git's search for a repository.

## Consequences

Removing a worktree deletes its captures. Uploaded pictures remain on the PR, but one whose upload
failed is lost. A capture made in a temporary copy must be saved to the original worktree's folder.

The block works only once an agent has created it, and a command that names the repository
explicitly, such as through `GIT_DIR`, passes it.

In a main checkout both folders are the same, so the block also stops Git beside its captures. That
is safe, because no skill runs Git there.

## Alternatives considered

- **Both in the common folder behind the block.** This is one location, but captures, which agents
  handle while publishing, would be unprotected until the block exists.
- **Outside the repository.** This needs a unique name for each repository and access that a sandbox
  may deny. It also fails when the home folder is itself a repository.
- **An ignored folder in each worktree.** Designs would be lost with the worktree.
- **Only telling agents not to run Git there.** One miss repeats the accident.
