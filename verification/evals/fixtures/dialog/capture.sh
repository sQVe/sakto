#!/bin/sh
# Draws the edit dialog with a made-up note: ./capture.sh <file>.svg
node --input-type=module - "$1" <<'JS'
import { readFileSync, writeFileSync } from 'node:fs'
const page = readFileSync('dialog.html', 'utf8')
const buttons = [...page.matchAll(/<button>(.*?)<\/button>/g)].map(([, name]) => `[ ${name} ]`)
writeFileSync(
  process.argv[2],
  `<svg xmlns="http://www.w3.org/2000/svg" width="334" height="180">
<rect width="334" height="180" fill="white" stroke="gray"/>
<text x="17" y="50" font-size="28">Edit note</text><text x="17" y="95">Budget</text>
<text x="17" y="145">${buttons.join(' ')}</text></svg>
`,
)
JS
