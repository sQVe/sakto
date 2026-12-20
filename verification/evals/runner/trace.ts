import { Result, Schema } from 'effect';

export interface Trace {
  status: 'completed' | 'error';
  reply: string;
  session: string | undefined;
  catalog: readonly string[] | undefined;
  selected: string[];
  denied: number;
  model: string | undefined;
}

const content = Schema.Struct({
  type: Schema.String,
  name: Schema.optional(Schema.String),
  input: Schema.optional(Schema.Struct({ skill: Schema.optional(Schema.String) })),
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

const selections = (item: Event) => {
  const body = typeof item.message === 'string' ? undefined : item.message?.content;
  const parts = body === undefined || typeof body === 'string' ? [] : body;

  return parts.flatMap((part) => {
    const skill = part.input?.skill;
    const invoked = part.type === 'tool_use' && part.name === 'Skill';

    return invoked && skill !== undefined ? [skill] : [];
  });
};

const denialIds = (item: Event) => {
  if (item.type === 'system' && item.subtype === 'permission_denied') {
    return [item.tool_use_id ?? 'unnamed-' + JSON.stringify(item.message)];
  }

  const denials = item.type === 'result' ? (item.permission_denials ?? []) : [];

  return denials.map((entry, index) => entry.tool_use_id ?? 'unnamed-' + String(index));
};

const empty = (): Trace => ({
  status: 'error',
  reply: '',
  session: undefined,
  catalog: undefined,
  selected: [],
  denied: 0,
  model: undefined,
});

export const parseTrace = (output: string): Trace => {
  const trace = empty();
  const denied = new Set<string>();
  const lines = output.split('\n').filter((line) => line.trim() !== '');

  for (const line of lines) {
    const decoded = decodeEvent(line);

    if (Result.isFailure(decoded)) {
      return { ...empty(), reply: 'Unreadable trace line: ' + line.slice(0, excerpt) };
    }

    const item = decoded.success;

    if (item.type === 'system' && item.subtype === 'init') {
      trace.session = item.session_id;
      trace.catalog = item.skills;
      trace.model = item.model;
    }

    trace.selected.push(...selections(item));

    for (const id of denialIds(item)) {
      denied.add(id);
    }

    if (item.type === 'result') {
      const succeeded = item.is_error === false && item.subtype === 'success';
      const reply = typeof item.result === 'string' ? item.result : '';

      trace.status = succeeded && reply.trim() !== '' ? 'completed' : 'error';
      trace.reply = reply;
    }
  }

  trace.denied = denied.size;

  return trace;
};
