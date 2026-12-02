import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { startEditServer, type EditServer } from '../../scripts/edit-server';

const file = path.join(mkdtempSync(path.join(tmpdir(), 'edit-')), 'a.short');
writeFileSync(file, '[colour #000000] [circle 0.5,0.5] hi\n');
let edits = 0;
let server: EditServer;

const post = async (body: unknown, origin = 'http://localhost:3000') => {
  server ??= await startEditServer(file, async () => void edits++, 0);
  const res = await fetch(`${server.url}/edit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify(body),
  });
  return {
    status: res.status,
    body: (await res.json()) as Record<string, unknown>,
    cors: res.headers.get('access-control-allow-origin'),
  };
};

afterAll(() => server?.close());

describe('drag-to-place helper', () => {
  it('writes an edit into the script and re-stages', async () => {
    const r = await post({ line: 1, col: 18, set: { at: '0.3,0.7', r: '0.2' } });
    expect(r).toMatchObject({ status: 200, body: { ok: true }, cors: 'http://localhost:3000' });
    expect(readFileSync(file, 'utf8')).toBe('[colour #000000] [circle 0.3,0.7 r=0.2] hi\n');
    expect(edits).toBe(1);
  });
  it('refuses other origins, bad values and stale positions without touching the file', async () => {
    const before = readFileSync(file, 'utf8');
    expect(
      (await post({ line: 1, col: 18, set: { at: '0.1,0.1' } }, 'https://evil.example')).status,
    ).toBe(403);
    expect(await post({ line: 1, col: 18, set: { src: 'x.png' } })).toMatchObject({
      status: 422,
      body: { error: 'src cannot be set by dragging' },
    });
    expect((await post({ line: 1, col: 2, set: { at: '0.1,0.1' } })).status).toBe(422);
    expect((await post({ line: 'one', set: {} })).status).toBe(400);
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect(edits).toBe(1);
  });
});
