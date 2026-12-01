// Screenshots a real web page as a phone shows it, scrolled to a sentence, and prints the [screenshot] tag with
// the sentence marked: short grab <url> --find "text" [--out images/name.png]
// The page is read with the installed Chromium (TFORGE_CHROMIUM or Playwright's); nothing else is sent anywhere.
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

export type Grab = { file: string; mark: [number, number, number, number]; found: string };

const VIEW = { width: 430, height: 932 };

// Runs in the page (as plain text: tsx would add helpers the page does not have). Finds the sentence by character
// offsets over each block's text nodes (links and bold split it) and returns its line boxes in page coordinates.
export const FIND = `function (needle) {
  var norm = function (s) { return s.replace(/\\s+/g, ' ').toLowerCase(); };
  var want = norm(needle);
  var blocks = document.querySelectorAll('p, li, h1, h2, h3, td, blockquote');
  for (var b = 0; b < blocks.length; b++) {
    var nodes = [], all = '', w = document.createTreeWalker(blocks[b], NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { nodes.push([n, all.length]); all += n.textContent || ''; }
    var i = norm(all).indexOf(want);
    if (i < 0) continue;
    // Map the offset in the collapsed text back to the original (whitespace runs count once)
    var map = [], prevSpace = false;
    for (var o = 0; o < all.length; o++) {
      var sp = /\\s/.test(all[o]);
      if (sp && prevSpace) continue;
      map.push(o); prevSpace = sp;
    }
    var start = map[i], end = (map[i + want.length - 1] || all.length - 1) + 1;
    var at = function (off) {
      for (var j = nodes.length - 1; j >= 0; j--) if (nodes[j][1] <= off) return [nodes[j][0], off - nodes[j][1]];
      return [nodes[0][0], 0];
    };
    var r = document.createRange(), s0 = at(start), s1 = at(end);
    r.setStart(s0[0], s0[1]); r.setEnd(s1[0], s1[1]);
    var rects = Array.prototype.slice.call(r.getClientRects()).filter(function (x) { return x.width > 2; })
      .map(function (x) { return [x.left, x.top + scrollY, x.right, x.bottom + scrollY]; });
    return { rects: rects, text: r.toString() };
  }
  return null;
}`;

export async function grab(url: string, find: string, out: string): Promise<Grab> {
  const executablePath = [process.env.TFORGE_CHROMIUM, '/opt/pw-browsers/chromium'].find(
    (p) => p && existsSync(p),
  );
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  try {
    const page = await browser.newPage({
      viewport: VIEW,
      deviceScaleFactor: 3,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    });
    // Wikipedia's phone layout from its main address
    const target =
      /wikipedia\.org\/wiki\//.test(url) && !url.includes('useskin=')
        ? `${url}${url.includes('?') ? '&' : '?'}useskin=minerva`
        : url;
    // Sites that rate-limit serve a short error page instead: wait and try once more
    type Hit = { rects: number[][]; text: string };
    let hit = null as Hit | null;
    let status = 0;
    for (let attempt = 0; attempt < 2 && !(hit && hit.rects.length); attempt++) {
      if (attempt) await page.waitForTimeout(8000);
      const res = await page.goto(target, { waitUntil: 'networkidle', timeout: 60_000 });
      status = res?.status() ?? 0;
      // Site notices off (removed, not hidden by CSS: some sites wrap the page in dialog-like elements)
      await page
        .evaluate(
          "document.querySelectorAll('#centralNotice, .mw-notification-area').forEach(function (e) { e.remove(); })",
        )
        .catch(() => {});
      hit = (await page.evaluate(`(${FIND})(${JSON.stringify(find)})`)) as Hit | null;
    }
    if (status >= 400)
      throw new Error(
        `${url} answered ${status}${status === 429 ? ' (too many requests: wait a few minutes)' : ''}`,
      );
    if (!hit || !hit.rects.length)
      throw new Error(
        `"${find}" is not on ${url} (check the wording, or pass a shorter part of it)`,
      );
    const top = Math.min(...hit.rects.map((r) => r[1]!));
    const y0 = Math.max(0, top - VIEW.height * 0.4);
    await page.evaluate((y) => scrollTo(0, y), y0);
    await page.waitForTimeout(400);
    const realY = await page.evaluate(() => scrollY);
    mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out });
    // One box around the whole sentence, as fractions of the screenshot
    const x0 = Math.min(...hit.rects.map((r) => r[0]!));
    const x1 = Math.max(...hit.rects.map((r) => r[2]!));
    const ya = Math.min(...hit.rects.map((r) => r[1]!)) - realY;
    const yb = Math.max(...hit.rects.map((r) => r[3]!)) - realY;
    const f = (v: number) => Math.round(v * 10000) / 10000;
    return {
      file: out,
      mark: [
        f(x0 / VIEW.width),
        f(ya / VIEW.height),
        f((x1 - x0) / VIEW.width),
        f((yb - ya) / VIEW.height),
      ],
      found: hit.text,
    };
  } finally {
    await browser.close();
  }
}
