// The Studio's drag-to-place helper: a tiny HTTP server on this computer only (127.0.0.1) that takes one edit at
// a time from the Studio page and writes it into the script file being previewed. It accepts only settings
// drag-to-place may change, with numbers as values (src/edit/rewrite.ts), and only from a localhost page.
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTagArgs } from '../src/edit/rewrite';

export type EditServer = { url: string; close: () => Promise<void> };

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const MAX_BODY = 4096;

export async function startEditServer(
  file: string,
  afterEdit: () => Promise<void>,
  port = 47901,
): Promise<EditServer> {
  const send = (res: ServerResponse, origin: string | undefined, status: number, body: object) => {
    res.writeHead(status, {
      'content-type': 'application/json',
      ...(origin ? { 'access-control-allow-origin': origin, vary: 'origin' } : {}),
    });
    res.end(JSON.stringify(body));
  };
  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin;
    if (origin !== undefined && !LOCAL_ORIGIN.test(origin))
      return send(res, undefined, 403, { error: 'only the Studio on this computer may edit' });
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-origin': origin ?? '',
        'access-control-allow-methods': 'POST',
        'access-control-allow-headers': 'content-type',
        vary: 'origin',
      });
      return res.end();
    }
    if (req.method !== 'POST' || req.url !== '/edit')
      return send(res, origin, 404, { error: 'POST /edit only' });
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > MAX_BODY) return send(res, origin, 413, { error: 'too large' });
    }
    let body: { line?: unknown; col?: unknown; set?: unknown };
    try {
      body = JSON.parse(raw) as typeof body;
    } catch {
      return send(res, origin, 400, { error: 'not JSON' });
    }
    const { line, col, set } = body;
    if (
      !Number.isInteger(line) ||
      !Number.isInteger(col) ||
      typeof set !== 'object' ||
      set === null ||
      Object.values(set).some((v) => typeof v !== 'string')
    )
      return send(res, origin, 400, { error: 'expected { line, col, set: { name: "value" } }' });
    const out = setTagArgs(
      readFileSync(file, 'utf8'),
      line as number,
      col as number,
      set as Record<string, string>,
    );
    if (typeof out !== 'string') return send(res, origin, 422, out);
    writeFileSync(file, out);
    await afterEdit();
    console.log(
      `placed: line ${String(line)} ${Object.entries(set as Record<string, string>)
        .map(([k, v]) => `${k}=${v}`)
        .join(' ')}`,
    );
    return send(res, origin, 200, { ok: true });
  };
  const server = createServer((req, res) => {
    handle(req, res).catch((e: Error) => send(res, req.headers.origin, 500, { error: e.message }));
  });
  await new Promise<void>((resolve) => {
    server.once('error', () => server.listen(0, '127.0.0.1', resolve));
    server.listen(port, '127.0.0.1', resolve);
  });
  const { port: real } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${real}`,
    close: () => new Promise((r) => server.close(() => r())),
  };
}
