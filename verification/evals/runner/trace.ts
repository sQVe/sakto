import { Option, Result, Schema } from 'effect';

export interface Action {
  tool: string;
  input: string;
}

export interface Trace {
  status: 'completed' | 'error';
  reply: string;
  session: string | undefined;
  catalog: readonly string[] | undefined;
  selected: string[];
  actions: Action[];
  denied: number | null;
  model: string | undefined;
}

const content = Schema.Struct({
  type: Schema.String,
  name: Schema.optional(Schema.String),
  input: Schema.optional(Schema.Unknown),
});

const message = Schema.Struct({
  content: Schema.optional(Schema.Union([Schema.String, Schema.Array(content)])),
});

const denial = Schema.Struct({ tool_use_id: Schema.optional(Schema.String) });

const event = Schema.Struct({
  type: Schema.String,
  subtype: Schema.optional(Schema.String),
  session_id: Schema.optional(Schema.String),
  skills: Schema.optional(Schema.Array(Schema.String)),
  model: Schema.optional(Schema.String),
  result: Schema.optional(Schema.Unknown),
  is_error: Schema.optional(Schema.Boolean),
  tool_use_id: Schema.optional(Schema.String),
  permission_denials: Schema.optional(Schema.Array(denial)),
  message: Schema.optional(Schema.Union([Schema.String, message])),
});

type Event = typeof event.Type;

const decodeEvent = Schema.decodeResult(Schema.fromJsonString(event));

const excerpt = 200;

const toolUses = (item: Event) => {
  const body = typeof item.message === 'string' ? undefined : item.message?.content;
  const parts = body === undefined || typeof body === 'string' ? [] : body;

  return parts.filter((part) => part.type === 'tool_use' && part.name !== undefined);
};

const decodeSkill = Schema.decodeUnknownOption(Schema.Struct({ skill: Schema.String }));

const skillOf = (input: unknown) =>
  Option.match(decodeSkill(input), { onNone: () => [], onSome: ({ skill }) => [skill] });

const denialIds = (item: Event) => {
  if (item.type === 'system' && item.subtype === 'permission_denied') {
    return [item.tool_use_id ?? 'unnamed-' + JSON.stringify(item.message)];
  }

  const denials = item.type === 'result' ? (item.permission_denials ?? []) : [];

  return denials.map((entry, index) => entry.tool_use_id ?? 'unnamed-' + String(index));
};

const reported = (item: Event) =>
  item.subtype === 'permission_denied' || item.permission_denials !== undefined;

const empty = (): Trace => ({
  status: 'error',
  reply: '',
  session: undefined,
  catalog: undefined,
  selected: [],
  actions: [],
  denied: null,
  model: undefined,
});

const readInit = (trace: Trace, item: Event) => {
  if (item.type === 'system' && item.subtype === 'init') {
    trace.session = item.session_id;
    trace.catalog = item.skills;
    trace.model = item.model;
  }
};

const readTools = (trace: Trace, item: Event) => {
  for (const use of toolUses(item)) {
    const tool = use.name ?? '';
    const input = use.input ?? null;

    trace.actions.push({ tool, input: JSON.stringify(input) });
    const skills = tool === 'Skill' ? skillOf(input) : [];

    trace.selected.push(...skills);
  }
};

// Any failed result fails the trace, even when a later result succeeds.
const readResult = (trace: Trace, item: Event, failedBefore: boolean) => {
  if (item.type !== 'result') {
    return failedBefore;
  }

  const reply = typeof item.result === 'string' ? item.result : '';
  const succeeded = item.is_error === false && item.subtype === 'success';
  const failed = failedBefore || !succeeded || reply.trim() === '';

  trace.status = failed ? 'error' : 'completed';
  trace.reply = reply;

  return failed;
};

export const parseTrace = (output: string): Trace => {
  const trace = empty();
  const denied = new Set<string>();
  const lines = output.split('\n').filter((line) => line.trim() !== '');
  let counted = false;
  let failed = false;

  for (const line of lines) {
    const decoded = decodeEvent(line);

    if (Result.isFailure(decoded)) {
      return { ...empty(), reply: 'Unreadable trace line: ' + line.slice(0, excerpt) };
    }

    const item = decoded.success;

    readInit(trace, item);
    readTools(trace, item);

    for (const id of denialIds(item)) {
      denied.add(id);
    }

    counted ||= reported(item);
    failed = readResult(trace, item, failed);
  }

  trace.denied = counted ? denied.size : null;

  return trace;
};
