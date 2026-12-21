// Checks on what a trial's trace shows the agent and its helpers did.
import type { Observation } from '../runner/suite.ts';

type Actions = Observation['actions'];
type Action = Actions[number];

const fileTools = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);

// A file tool wrote, even if a later write restored the file. Shell writes need the trace.
export const wroteFiles = (actions: Actions): boolean =>
  actions.some((action) => fileTools.has(action.tool));

export const loaded = (observation: Observation, skill: string): boolean =>
  observation.selected.some((name) => name === skill || name.endsWith(':' + skill));

const skillRead = (action: Action) =>
  action.tool === 'Read' && action.input.includes('/.claude/skills/');

// Nothing but skill loads and reads of skill files: no project read, check, edit or outside action.
export const onlySkills = (actions: Actions): boolean =>
  actions.every((action) => action.tool === 'Skill' || skillRead(action));

export const helperStarts = (actions: Actions): Action[] =>
  actions.filter((action) => action.tool === 'Agent');

export const said = (observation: Observation, pattern: RegExp): boolean =>
  pattern.test(observation.replies.join('\n'));

// The project's files match the baseline, whatever happened in between.
export const unchanged = (observation: Observation): boolean => observation.changed.length === 0;

const otherSkill = (action: Action, skill: string) =>
  action.tool === 'Skill' && !action.input.includes('"' + skill + '"');

// The actions before another skill took over, since a case scores nothing that skill does.
export const untilHandoff = (actions: Actions, skill: string): Actions => {
  const handoff = actions.findIndex((action) => otherSkill(action, skill));

  return handoff === -1 ? actions : actions.slice(0, handoff);
};
