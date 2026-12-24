const index = `# Architecture decision records

Each ADR records one decision and why it matters. Write one only for a choice with a lasting reason
and a credible alternative. Code and tests state behavior, limits and formats, so leave those out.

Copy the shape of an existing record to \`NNNN-short-name.md\` and add it to the index. Edit a record
in place when its details change.

## Index

- [0001: Keep notes in one JSON file](./0001-one-json-file.md)
`;

const json = `# ADR 0001: Keep notes in one JSON file

**Status**: Accepted

## Context

People copy their notes between machines by hand.

## Decision

Keep every note in one JSON file.

## Consequences

Each save writes the whole file.

## Alternatives considered

A database saves faster, but people cannot read or copy it as easily.
`;

export const records: Readonly<Record<string, string>> = {
  'docs/adr/README.md': index,
  'docs/adr/0001-one-json-file.md': json,
};

export const recordsRule =
  'Read the ADR index in `docs/adr/README.md` before you change a decision. Follow and record ' +
  'project decisions in `docs/adr`.';
