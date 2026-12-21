import { expect, it } from 'vitest';

import { reads, wroteFiles } from './trace.ts';

const bash = (command: string) => ({ tool: 'Bash', input: JSON.stringify({ command }) });

it('counts a shell reader that names the file as a read', () => {
  expect(reads([bash('cat -n notes.ts && git log --stat')], 'notes.ts')).toBe(true);
  expect(reads([bash('head -40 /project/notes.ts')], 'notes.ts')).toBe(true);
  expect(reads([bash('git diff notes.ts')], 'notes.ts')).toBe(false);
  expect(reads([bash('cat other.ts')], 'notes.ts')).toBe(false);
});

it('counts writes to the project only', () => {
  const memory = { tool: 'Write', input: '{"file_path":"/home/runner/.claude/projects/m.md"}' };
  const project = { tool: 'Edit', input: '{"file_path":"notes.ts"}' };

  expect(wroteFiles([memory])).toBe(false);
  expect(wroteFiles([memory, project])).toBe(true);
});

it('counts a shell redirect or tee into the project as a write', () => {
  const appended = bash("cat >> notes.ts <<'EOF'\nconst a = (b: number) => b > 1;\nEOF");

  expect(wroteFiles([appended])).toBe(true);
  expect(wroteFiles([bash('printf x | tee -a /project/notes.ts')])).toBe(true);
  expect(wroteFiles([bash('cat > /tmp/check.mjs <<EOF\nconsole.log(1 > 0)\nEOF')])).toBe(false);
  expect(wroteFiles([bash('lab check 2>/dev/null; echo "exit=$?"')])).toBe(false);
  expect(wroteFiles([bash('cd /tmp && echo x > scratch.txt')])).toBe(false);
});
