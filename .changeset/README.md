# Changesets

Run `pnpm changeset` for changes to the installer, skills or playbooks. Choose a bump for `sakto`
and describe the effect for users. Commit the generated file. For maintenance in those paths with no
user impact, use `pnpm changeset --empty`. Documentation alone needs no changeset.

Run `pnpm changeset:check` to check against `origin/main`.

To prepare a version, run `pnpm changeset:version` with pending release notes. Review the version in
[package.json](../package.json), the changelog and the removed changesets together. The command
leaves the changes for review. It does not publish the package or create a tag.
