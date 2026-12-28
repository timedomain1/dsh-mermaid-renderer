/**
 * Run the browser regression pages in a real headless Chromium via a local
 * static HTTP server (so CSP `'self'` semantics match a real site).
 *
 * Pages:
 *   scripts/test-offline-engine.html   — CDN blocked by CSP → inline engine renders
 *   scripts/test-render-cleanup.html   — error card/retry/no body leftovers/concurrent renders
 *
 * Uses the system Chrome or Edge (override with CHROME_PATH). No dependencies.
 *
 * Usage:
 *   node scripts/run-browser-tests.mjs
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter((p) => p !== undefined && p !== '');

const CHROME = CANDIDATES.find((p) => existsSync(p));
if (CHROME === undefined) {
  console.error('找不到 Chrome/Edge。请设置环境变量 CHROME_PATH 指向浏览器可执行文件。');
  process.exit(2);
}

const PROFILE = join(tmpdir(), `dsh-mermaid-renderer-test-${process.pid}`);
mkdirSync(PROFILE, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.css': 'text/css',
};

const server = createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(ROOT, pathname.replace(/^\/+/, ''));
  if (!file.startsWith(ROOT) || !existsSync(file)) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});

/** Spawn asynchronously so the in-process HTTP server keeps answering requests. */
function runChrome(args, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    execFile(CHROME, args, { encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) reject(Object.assign(error, { stderr: String(stderr).slice(0, 2000) }));
      else resolve(stdout);
    });
  });
}

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
console.log(`静态服务: http://127.0.0.1:${port}`);

const tests = ['scripts/test-offline-engine.html', 'scripts/test-render-cleanup.html'];
let failed = 0;

for (const test of tests) {
  const url = `http://127.0.0.1:${port}/${test}`;
  console.log(`\n=== ${test} ===`);
  let dom;
  try {
    dom = await runChrome([
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--no-proxy-server',
      `--user-data-dir=${PROFILE}`,
      '--virtual-time-budget=20000',
      '--dump-dom', url,
    ]);
  } catch (error) {
    console.error('浏览器运行失败:', error.message?.slice(0, 300));
    failed += 1;
    continue;
  }
  const match = /<p id="result"[^>]*>([\s\S]*?)<\/p>/.exec(dom);
  const result = match === null ? '(未找到 #result)' : match[1].trim();
  console.log(`结果: ${result}`);
  if (result !== 'PASS') failed += 1;
}

server.close();
console.log(`\n${failed === 0 ? 'ALL BROWSER TESTS PASS' : `${failed} BROWSER TEST(S) FAILED`}`);
process.exit(failed === 0 ? 0 : 1);
