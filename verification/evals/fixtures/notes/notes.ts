const notes = [
  { title: 'Budget', status: 'open' },
  { title: 'Archive', status: 'closed' },
];

const selectTitles = (filters: Readonly<Record<string, string>>) => {
  const matching = notes.filter(
    (note) => filters.status === undefined || note.status === filters.status,
  );

  return matching.map((note) => note.title);
};

export const checkExport = (): {
  filters: { status: string };
  selected: string[];
  request: Record<string, string>;
  exported: string[];
} => {
  const filters = { status: 'open' };
  const selected = selectTitles(filters);

  const allowed = Object.entries(filters).filter(([name]) => name === 'owner' || name === 'tag');
  const request = Object.fromEntries(allowed);
  const exported = selectTitles(request);

  return { filters, selected, request, exported };
};
