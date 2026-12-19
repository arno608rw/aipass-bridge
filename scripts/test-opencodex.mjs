// Run with Bun and the path to an installed OpenCodex package. No saved provider config.
import { codingTask } from './agent-sandbox.mjs';
import example from '../docs/provider.example.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { startBridge, FakeExtension } from '../aipass-bridge/test/harness.mjs';
// Never pass production bridge settings to simulated clients or servers.
for (const key of Object.keys(process.env)) {
  if (key.startsWith('AIPASS_')) delete process.env[key];
}

const src = resolve(process.argv[2], 'src');
const { createOpenAIChatAdapter } = await import(src + '/adapters/openai-chat.ts');
const { createTranslatorBudget } = await import(src + '/lib/translator-budget.ts');
const apiKey = crypto.randomUUID();
const bridge = await startBridge({
  AIPASS_CUSTOM_MODE: '1',
  AIPASS_API_KEY: apiKey,
  AIPASS_HOST: '127.0.0.1',
});
let ext;
try {
  ext = await new FakeExtension(bridge.base, {
    extensionKey: apiKey,
    onChat: async (job, e) => {
      if (job.text.includes('Fix add.mjs')) {
        const transcript = JSON.parse(job.text.split('\n').at(-1));
        const results = transcript.messages.filter((m) => m.role === 'tool');
        const name = ['read_file', 'run_tests', 'edit_file', 'run_tests'][results.length];
        if (results.length === 2) assert.match(results[1].content, /Assertion failed/);
        await e.text(
          JSON.stringify({
            tool_calls: [{ name, arguments: name === 'edit_file' ? { expression: 'a + b' } : {} }],
          }),
        );
        return e.done();
      }
      await e.text(
        job.text.includes('lookup') ? '{"tool_calls":[{"name":"lookup","arguments":{"id":1}}]}' : 'hello',
      );
      await e.done();
    },
  }).connect();
  const { providerConfigSchema } = await import(src + '/config/schema/leaf-validators.ts');
  const config = providerConfigSchema.parse(example.providers['aipass-custom']);
  assert.equal(config.baseUrl,'http://127.0.0.1:8787/v1');
  const adapter = createOpenAIChatAdapter({
    ...config, baseUrl: bridge.base + '/v1', apiKey, models:['demo']
  });
  for (const stream of [false, true])
    for (const useTool of [false, true]) {
      const tools = useTool
        ? [{ name: 'lookup', description: 'lookup', parameters: { type: 'object' } }]
        : [];
      const request = await adapter.buildRequest({
        modelId: 'demo',
        stream,
        context: { messages: [{ role: 'user', content: 'hi' }], tools },
        options: {},
      });
      assert.equal(request.url, bridge.base + '/v1/chat/completions');
      const response = await fetch(request.url, request);
      assert.equal(response.status, 200);
      const budget = createTranslatorBudget();
      const events = stream
        ? await Array.fromAsync(adapter.parseStream(response, budget))
        : await adapter.parseResponse(response, budget);
      assert.equal(events.at(-1).type, 'done');
      if (useTool) {
        assert.ok(events.some((e) => e.type === 'tool_call_start' && e.name === 'lookup'));
        assert.deepEqual(
          JSON.parse(
            events
              .filter((e) => e.type === 'tool_call_delta')
              .map((e) => e.arguments)
              .join(''),
          ),
          { id: 1 },
        );
      } else assert.ok(JSON.stringify(events).includes('hello'));
      console.log('passed', { stream, useTool });
    }
  console.log('Mock upstream, real adapter and local file operations');
  await codingTask(adapter, createTranslatorBudget, 'demo');
} finally {
  await ext?.disconnect();
  bridge.stop();
}
