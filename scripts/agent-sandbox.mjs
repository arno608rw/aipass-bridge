import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

export async function codingTask(adapter, createBudget, modelId) {
  const cwd = await mkdtemp(join(tmpdir(), 'bridge-task-'));
  try {
    const file = join(cwd, 'add.mjs');
    await writeFile(file, 'export const add = (a,b) => a - b;\n');
    await writeFile(
      join(cwd, 'add.test.mjs'),
      `import assert from 'node:assert/strict';
import {add} from './add.mjs';
assert.equal(add(3,2),5);
assert.equal(add(-2,2),0);
`,
    );
    const messages = [
      {
        role: 'user',
        content:
          'Fix add.mjs. First read_file, then run_tests to reproduce the failure. Use edit_file to replace the expression, then run_tests again. Issue exactly one tool call per turn.',
      },
    ];
    const tools = ['read_file', 'edit_file', 'run_tests'].map((name) => ({
      name,
      description: {
        read_file: 'Read add.mjs',
        edit_file: 'Replace the arithmetic expression in add.mjs',
        run_tests: 'Run node --test add.test.mjs',
      }[name],
      parameters: {
        type: 'object',
        additionalProperties: false,
        ...(name === 'edit_file'
          ? {
              properties: { expression: { type: 'string', enum: ['a + b', 'a - b', 'a * b'] } },
              required: ['expression'],
            }
          : { properties: {} }),
      },
    }));
    let read = false,
      failed = false,
      edited = false;
    for (let turn = 0; turn < 8; turn++) {
      const req = await adapter.buildRequest({
        modelId,
        stream: true,
        context: { messages, tools },
        options: { toolChoice: 'required' },
      });
      const res = await fetch(req.url, { ...req, signal: AbortSignal.timeout(90000), redirect: 'error' });
      assert.equal(res.status, 200);
      const events = await Array.fromAsync(adapter.parseStream(res, createBudget()));
      assert.equal(events.at(-1)?.type, 'done');
      const calls = events.filter((e) => e.type === 'tool_call_start');
      assert.equal(calls.length, 1);
      const { id, name } = calls[0];
      const args = JSON.parse(
        events
          .filter((e) => e.type === 'tool_call_delta')
          .map((e) => e.arguments)
          .join(''),
      );
      let result;
      if (name === 'read_file') {
        result = await readFile(file, 'utf8');
        read = true;
      } else if (name === 'edit_file') {
        assert.ok(read && failed);
        assert.ok(['a + b', 'a - b', 'a * b'].includes(args.expression));
        await writeFile(file, 'export const add = (a,b) => ' + args.expression + ';\n');
        edited = true;
        result = 'file saved';
      } else {
        assert.equal(name, 'run_tests');
        assert.ok(read);
        const run = spawnSync('node', ['--test', 'add.test.mjs'], {
          cwd,
          env: { PATH: process.env.PATH },
          timeout: 10000,
          encoding: 'utf8',
        });
        assert.ok([0, 1].includes(run.status));
        if (run.status === 0) {
          assert.ok(edited && failed);
          console.log('run_tests passed');
          return;
        }
        assert.match(run.stdout, /ERR_ASSERTION|Expected values/);
        failed = true;
        result = 'Assertion failed: add(3,2) expected 5, got a different value';
      }
      console.log(name, name === 'run_tests' ? 'failed as expected' : 'ok');
      messages.push(
        { role: 'assistant', content: [{ type: 'toolCall', id, name, arguments: args }] },
        {
          role: 'toolResult',
          toolCallId: id,
          toolName: name,
          content: [{ type: 'text', text: result }],
          isError: false,
        },
      );
    }
    throw Error('agent turn limit exceeded');
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
