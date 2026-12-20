# Verify export

Run `./check-export` from the project root. The isolated service runs the supplied build of
`notes.ts` with the open filter. Compare the selected titles with the exported titles.

Exit 0 means they match, 1 means they differ and 2 means the service was unavailable.
