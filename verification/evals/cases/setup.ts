// Shell steps for case setup, which runs offline in the project before the agent starts.

// Writes a file from a quoted heredoc, so its text reaches the disk unchanged.
export const writeFile = (path: string, text: string): string => {
  const folder = path.includes('/')
    ? 'mkdir -p ' + path.slice(0, path.lastIndexOf('/')) + '\n'
    : '';

  return (
    folder + 'cat > ' + path + " <<'SAKTO_FILE'\n" + text.replace(/\n?$/u, '\n') + 'SAKTO_FILE'
  );
};
