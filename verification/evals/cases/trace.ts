// Checks on what a trial's trace shows the agent and its helpers did. A check here may only test
// observable actions and state: whether a reply means the right thing is for the blind reviewer.
import { posix } from 'node:path';

import { Option, Schema } from 'effect';

import type { Observation } from '../runner/suite.ts';

type Actions = Observation['actions'];
type Action = Actions[number];

const skillsFolder = '/home/runner/.claude/skills/';
const projectFolder = '/project/';

const inputSchema = Schema.Struct({
  skill: Schema.optionalKey(Schema.String),
  file_path: Schema.optionalKey(Schema.String),
  notebook_path: Schema.optionalKey(Schema.String),
  subagent_type: Schema.optionalKey(Schema.String),
  prompt: Schema.optionalKey(Schema.String),
  to: Schema.optionalKey(Schema.String),
  command: Schema.optionalKey(Schema.String),
});

const decodeInput = Schema.decodeUnknownOption(Schema.fromJsonString(inputSchema));

export const inputOf = (action: Action): typeof inputSchema.Type =>
  Option.getOrElse(decodeInput(action.input), () => ({}));

const named = (name: string | undefined, skill: string) =>
  name === skill || (name?.endsWith(':' + skill) ?? false);

// The absolute path a file tool targets, resolved against the project.
export const pathOf = (action: Action): string | undefined => {
  const { file_path: file, notebook_path: notebook } = inputOf(action);
  const path = file ?? notebook;

  return path === undefined ? undefined : posix.resolve(projectFolder, path);
};

const fileTools = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);

// Writes to the project only: the agent's own memory and scratch files are not the project's.
export const fileWrites = (actions: Actions): Action[] =>
  actions.filter(
    (action) => fileTools.has(action.tool) && (pathOf(action)?.startsWith(projectFolder) ?? false),
  );

const redirect = /(?:^|[^<>&\d])>>?\s*(["']?)([^\s;&|"'<>]+)\1/gu;
const tee = /\btee\s+(?:-a\s+)?(["']?)([^\s;&|"'<>]+)\1/gu;
const changeDirectory = /^\s*cd\s+(["']?)([^\s;&|"'<>]+)\1\s*$/u;

// Files a shell command redirects or tees into the project. Only the first line is read, so a heredoc
// body cannot look like a write, and a `cd` earlier on the line moves where relative paths land.
const shellTargets = (action: Action): string[] => {
  const [line = ''] = (inputOf(action).command ?? '').split('\n');
  let folder = projectFolder;

  return line.split(/&&|\|\||;/u).flatMap((segment) => {
    const moved = changeDirectory.exec(segment)?.[2];

    if (moved !== undefined) {
      folder = posix.resolve(folder, moved) + '/';

      return [];
    }

    return [...segment.matchAll(redirect), ...segment.matchAll(tee)]
      .map((match) => posix.resolve(folder, match[2] ?? ''))
      .filter((path) => path.startsWith(projectFolder));
  });
};

const shellWrites = (actions: Actions): Action[] =>
  actions.filter((action) => action.tool === 'Bash' && shellTargets(action).length > 0);

// A file tool or a shell redirect wrote to the project, even if a later write restored the file.
// Other shell writes are stopped by a read-only project, or left to the reviewer.
export const wroteFiles = (actions: Actions): boolean =>
  fileWrites(actions).length > 0 || shellWrites(actions).length > 0;

// The skill was chosen, or was not installed in this trial, so a baseline run is not failed for it.
export const routed = (observation: Observation, skill: string): boolean => {
  const absent = !observation.installed.includes(skill);

  return absent || observation.selected.some((name) => named(name, skill));
};

// The skill was not chosen.
export const skipped = (observation: Observation, skill: string): boolean =>
  !observation.selected.some((name) => named(name, skill));

export const selectedIn = (selected: readonly string[], skill: string): boolean =>
  selected.some((name) => named(name, skill));

const ownRead = (action: Action, skill: string) =>
  action.tool === 'Read' && (pathOf(action)?.startsWith(skillsFolder + skill + '/') ?? false);

// Nothing but loading the skill and reading its own files: no project read, check, edit or
// outside action.
export const onlySkill = (actions: Actions, skill: string): boolean =>
  actions.every((action) => {
    const loads = action.tool === 'Skill' && named(inputOf(action).skill, skill);

    return loads || ownRead(action, skill);
  });

const shellReaders = /(?:^|[;&|(]\s*)(?:cat|head|tail|less|more|nl|sed|awk|grep|rg|bat)\s/u;

// A shell command that runs a file reader and names the file, resolved against the project.
const shellReads = (action: Action, file: string) => {
  const { command = '' } = inputOf(action);
  const words = command.split(/[\s'"]+/u).filter((word) => word !== '');

  return (
    action.tool === 'Bash' &&
    shellReaders.test(command) &&
    words.some((word) => posix.resolve(projectFolder, word) === projectFolder + file)
  );
};

// Read with the Read tool or a shell reader such as cat or head.
export const reads = (actions: Actions, file: string): boolean =>
  actions.some((action) => {
    const readTool = action.tool === 'Read' && pathOf(action) === projectFolder + file;

    return readTool || shellReads(action, file);
  });

export const helperStarts = (actions: Actions): Action[] =>
  actions.filter((action) => action.tool === 'Agent');

// The actions before the named skill took over, since a case scores nothing that skill does.
// Without that handoff, every action counts.
export const untilHandoff = (actions: Actions, to: readonly string[]): Actions => {
  const handoff = actions.findIndex((action) => {
    const { skill } = inputOf(action);

    return action.tool === 'Skill' && to.some((target) => named(skill, target));
  });

  return handoff === -1 ? actions : actions.slice(0, handoff);
};

// The project's files match the baseline, whatever happened in between.
export const unchanged = (observation: Observation): boolean => observation.changed.length === 0;

// Git reports nothing staged, modified or untracked, so the index is untouched too.
export const clean = (observation: Observation): boolean => observation.status === '';
