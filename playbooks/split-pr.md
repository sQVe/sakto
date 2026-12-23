# Split work into pull requests

Make each PR as easy as possible to review. Give it one idea, and make it work and pass its checks
without the PRs above it.

- **One idea.** Put a refactoring that a feature or fix needs in its own PR below it. Tests, docs
  and small cleanups, such as renaming a local variable, stay with the change they belong to.
- **Size.** Above about 400 source lines, look for a split. Count lines added and deleted against
  the base, without tests, docs, lockfiles, generated files and wholly deleted files. Keep one PR if
  the parts make no sense alone, and tell the user why.
- **Order.** Open parts that do not need each other as separate PRs against the base.
  [Stack](stack-pr.md) only parts that build on each other, lowest first. If a part needs another to
  pass its checks, it builds on that one.

Keep one PR when the user asks for a single PR or for full send. If it is above 400 source lines,
tell the user its size.
