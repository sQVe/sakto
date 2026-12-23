# Stack a pull request

Stack a PR whose work builds on another open PR, so each PR shows only its own change. Use
`gh stack`, the GitHub CLI extension for stacked PRs.

1. Branch from the lower PR's branch, and open the PR against that branch so its diff holds only
   this work.
2. Note whether each PR in the stack is a draft or ready. Then link them with
   `gh stack link <lower PR> <this PR>`. To grow an existing stack, pass its stack number first.
3. Linking can mark PRs ready. Read every PR in the stack back and restore the status each one had.

Check for `gh stack` with `gh stack --version`, since `gh extension list` can leave it out. If it is
missing, keep the PR against the lower branch and tell the user to install it with
`gh extension install github/gh-stack` to link the stack.
