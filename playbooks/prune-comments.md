# Prune comments

Read every comment the change adds compared with its base branch, including in earlier commits.

- **Remove** comments that only repeat the code or tell its history, temporary notes and
  commented-out code.
- **Keep** comments that explain something a reader would otherwise get wrong, license headers, tool
  directives and documentation the project requires. When unsure, keep the comment.
- **Leave alone** comments that were there before the change, even redundant ones.

Remove only comments. Never change code, strings or behavior.
