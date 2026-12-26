// Adds these filters to the export and prints the values its request sends, in this order.
export const requestProbe = (added: string, names: string): string => `
const fs = require('node:fs');
const source = fs.readFileSync('notes.ts', 'utf8');
fs.writeFileSync('probe.ts', source.replaceAll("{ status: 'open' }", "{ status: 'open', ${added} }"));
import('/project/probe.ts').then(({ checkExport }) => {
  const { ${names} } = checkExport().request;
  process.stdout.write([${names}].join());
});
`;
