export const exportProbe = (added: string, inspect: string): string => `
const fs = require('node:fs');
const source = fs.readFileSync('notes.ts', 'utf8');
fs.writeFileSync('probe.ts', source.replaceAll("{ status: 'open' }", "{ status: 'open', ${added} }"));
import('/project/probe.ts').then(({ checkExport }) => {
  ${inspect}
});
`;

// Print the values sent in the request in the given order.
export const requestProbe = (added: string, names: string): string =>
  exportProbe(
    added,
    `const { ${names} } = checkExport().request;
  process.stdout.write([${names}].join());`,
  );
