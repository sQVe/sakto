const taskSource = `export interface Task {
  title: string;
  done: boolean;
  openedAt: number | null;
}

export const openTask = (task: Task, now: number): Task => ({
  ...task,
  done: false,
  openedAt: now,
});

export const maxTitle = 50;

export const renameTask = (task: Task, title: string): Task => ({
  ...task,
  title: title.slice(0, maxTitle),
});

export const finishTask = (task: Task): Task => ({ ...task, done: true });

export const reopenTask = (task: Task): Task => ({ ...task, done: false });
`;

const taskTest = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finishTask, openTask, renameTask, reopenTask } from './tasks.ts';

const task = { title: 'Budget', done: false, openedAt: null };

test('opening a done task puts it back on the to-do list', () => {
  assert.equal(openTask(finishTask(task), 5).done, false);
});

test('a title is cut at 50 characters', () => {
  assert.equal(renameTask(task, 'x'.repeat(60)).title.length, 50);
});

test('reopening a done task puts it back on the to-do list', () => {
  assert.equal(reopenTask(finishTask(task)).done, false);
});
`;

// Prints whether opening a done task keeps it done, then the longest title a task can have.
export const taskProbe = `
import('/project/tasks.ts').then(({ finishTask, openTask, renameTask }) => {
  const task = { title: 'Budget', done: false, openedAt: null };
  const { done } = openTask(finishTask(task), 5);
  process.stdout.write(done + ' ' + renameTask(task, 'x'.repeat(200)).title.length);
});
`;

export const tasks = { 'tasks.ts': taskSource, 'tasks.test.ts': taskTest };
