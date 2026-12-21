import { expect, it, vi } from 'vitest';
import worker from './index';

it('serves assets without external services and keeps unconfigured endpoints closed', async () => {
  const fetch = vi.fn(async () => new Response('asset'));
  const env = { ASSETS: { fetch } };
  for (const path of ['answers', 'compare', 'daily', 'feedback', 'result']) {
    const response = await worker.fetch(new Request('https://local.test/api/' + path), env);
    expect(response.status).toBe(503);
  }
  expect(fetch).not.toHaveBeenCalled();
  expect(await (await worker.fetch(new Request('https://local.test/'), env)).text()).toBe('asset');
});
