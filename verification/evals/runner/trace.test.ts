import { expect, it } from 'vitest';

import { parseTrace } from './trace.ts';

const lines = (...events: unknown[]) => events.map((event) => JSON.stringify(event)).join('\n');

const init = { type: 'system', subtype: 'init', session_id: 's1', skills: ['huh'], model: 'm1' };
const result = { type: 'result', subtype: 'success', is_error: false, result: 'Done.' };

it('reads the session, catalog, selected skills and final reply', () => {
  const skill = { type: 'tool_use', name: 'Skill', input: { skill: 'huh', args: 'x' } };
  const bash = { type: 'tool_use', name: 'Bash', input: { command: 'ls' } };
  const assistant = { type: 'assistant', message: { content: [skill, bash] } };
  const trace = parseTrace(lines(init, assistant, result));

  expect(trace).toEqual({
    status: 'completed',
    reply: 'Done.',
    session: 's1',
    catalog: ['huh'],
    selected: ['huh'],
    actions: [
      { tool: 'Skill', input: '{"skill":"huh","args":"x"}' },
      { tool: 'Bash', input: '{"command":"ls"}' },
    ],
    denied: null,
    model: 'm1',
  });
});

it('counts each denied tool use once across denial events and the result', () => {
  const event = {
    type: 'system',
    subtype: 'permission_denied',
    tool_use_id: 't1',
    message: 'Denied.',
  };

  const final = { ...result, permission_denials: [{ tool_use_id: 't1' }, { tool_use_id: 't2' }] };

  expect(parseTrace(lines(init, event, final)).denied).toBe(2);
  expect(parseTrace(lines(init, { ...result, permission_denials: [] })).denied).toBe(0);
});

it('treats a missing result, an error result or an unreadable line as an error', () => {
  const failed = { ...result, subtype: 'error_max_turns', is_error: true };

  expect(parseTrace(lines(init)).status).toBe('error');
  expect(parseTrace(lines(init, failed)).status).toBe('error');
  expect(parseTrace(lines(init, result) + '\nnot json').status).toBe('error');
  expect(parseTrace(lines(init, failed, result)).status).toBe('error');
});

it('names the helper each Agent call started', () => {
  const launch = { type: 'tool_use', id: 'u1', name: 'Agent', input: { subagent_type: 'north' } };
  const assistant = { type: 'assistant', message: { content: [launch] } };

  const started = {
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: 'u1' }] },
    tool_use_result: { agentId: 'a1' },
  };

  expect(parseTrace(lines(init, assistant, started, result)).actions).toEqual([
    { tool: 'Agent', input: '{"subagent_type":"north"}', agent: 'a1' },
  ]);
});
