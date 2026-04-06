/* eslint-disable no-console */
// Batch itdog HTTP connectivity checker.
//
// Based on the original Windows script, with only mac-focused changes:
// - use local project paths instead of Desktop defaults
// - use system Chrome via playwright-core instead of bundled Windows runtime
// - auto-handle itdog's click verification page
//
// Original behavior preserved:
// - Reads txt in batch
// - Extracts the first URL/domain from each line
// - Replaces '*' with 'a' for test requests
// - Uses itdog HTTP check with lines 1/2/3 only
// - Fail count = itdog UI "访问失败"
// - Rate = max(0, 100 - failCount)
// - Rewrites "连通率XX%" in-place
// - Appends low-rate lines at the bottom

const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const { spawn } = require('child_process');
const { chromium } = require('playwright-core');

const ITDOG_HTTP_URL = 'https://www.itdog.cn/http/';

const RATE_LABEL = '连通率';
const OUTPUT_PREFIX = '域名连通';
const TG_NOTIFY_SUFFIX = '域名联通率检测';

const DEFAULT_INPUT = path.join(__dirname, 'url.txt');
const DEFAULT_OUT_DIR = path.join(__dirname, 'output');

const DEFAULT_CONCURRENCY = 1;
const DEFAULT_THRESHOLD = 85;
const DEFAULT_TIMEOUT_MS = 120000;
const DEFAULT_RETRIES = 2;
const DEFAULT_NOTIFY_TIMEOUT_MS = 30000;
const DEFAULT_OPENCLAW_PATH = process.env.OPENCLAW_PATH || null;
const DEFAULT_TG_TARGET = process.env.TG_NOTIFY_TARGET || '-5226968911';
const DEFAULT_TG_ATTACH_RESULT = process.env.TG_NOTIFY_ATTACH_RESULT !== '0';
const DEFAULT_TG_STAGE_DIR = process.env.TG_STAGE_DIR || path.join(os.homedir(), '.openclaw', 'workspace', 'exports');

const RATE_RE = new RegExp(`${RATE_LABEL}(\\s*)\\d+%`);

function pad2(n) {
  return String(n).padStart(2, '0');
}

function buildStamp(d = new Date()) {
  return `${pad2(d.getMonth() + 1)}${pad2(d.getDate())}${pad2(d.getHours())}${pad2(d.getMinutes())}`;
}

function buildTelegramNotifyMessage(d = new Date()) {
  return `${pad2(d.getHours())}点${pad2(d.getMinutes())}分 ${TG_NOTIFY_SUFFIX}`;
}

function buildTelegramResultText(content, d = new Date()) {
  const body = String(content || '').trim();
  const title = buildTelegramNotifyMessage(d);
  return body ? `${title}\n\n${body}` : title;
}

function buildTelegramSummaryText(lines, rateMap, d = new Date()) {
  const title = buildTelegramNotifyMessage(d);
  const body = [];

  for (const rawLine of lines) {
    const line = String(rawLine || '');
    const trimmed = line.trim();
    if (!trimmed) {
      body.push('');
      continue;
    }

    const target = extractTarget(line);
    if (!target) {
      body.push(trimmed);
      continue;
    }

    const testUrl = makeTestUrl(target);
    const cacheKey = testUrl.toLowerCase();
    const rate = rateMap.get(cacheKey);
    if (typeof rate === 'number') {
      body.push(replaceRate(line, rate).trim());
    } else {
      body.push(trimmed);
    }
  }

  const bodyText = body.join('\n').trim();
  return bodyText ? `${title}\n\n${bodyText}` : title;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function usage() {
  console.log('Usage:');
  console.log('  node url_connectivity_from_txt.js [inputFile] [outputDir] [--concurrency N] [--threshold N] [--retries N]');
  console.log('    [--tg-target CHAT_ID] [--openclaw /path/to/openclaw] [--no-tg] [--tg-no-attach]');
  console.log('');
  console.log('Defaults:');
  console.log(`  inputFile: ${DEFAULT_INPUT}`);
  console.log(`  outputDir: ${DEFAULT_OUT_DIR}`);
  console.log(`  concurrency: ${DEFAULT_CONCURRENCY}`);
  console.log(`  threshold: ${DEFAULT_THRESHOLD}`);
  console.log(`  retries: ${DEFAULT_RETRIES}`);
  console.log(`  tgTarget: ${DEFAULT_TG_TARGET || '(disabled)'}`);
}

function parseArgs(argv) {
  const opts = {
    inputPath: null,
    outDir: null,
    concurrency: DEFAULT_CONCURRENCY,
    threshold: DEFAULT_THRESHOLD,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    retries: DEFAULT_RETRIES,
    headless: true,
    debug: false,
    executablePath: process.env.CHROME_PATH || null,
    tgTarget: DEFAULT_TG_TARGET,
    tgEnabled: Boolean(DEFAULT_TG_TARGET),
    tgAttachResult: DEFAULT_TG_ATTACH_RESULT,
    tgStageDir: DEFAULT_TG_STAGE_DIR,
    openclawPath: DEFAULT_OPENCLAW_PATH,
  };

  const positional = [];

  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];

    if (a === '--help' || a === '-h') {
      opts.help = true;
      continue;
    }

    if (a === '--concurrency' || a === '-c') {
      opts.concurrency = Number.parseInt(argv[++i], 10);
      continue;
    }

    if (a === '--threshold' || a === '-t') {
      opts.threshold = Number.parseInt(argv[++i], 10);
      continue;
    }

    if (a === '--timeout') {
      opts.timeoutMs = Number.parseInt(argv[++i], 10);
      continue;
    }

    if (a === '--retries' || a === '--retry') {
      opts.retries = Number.parseInt(argv[++i], 10);
      continue;
    }

    if (a === '--headed') {
      opts.headless = false;
      continue;
    }

    if (a === '--debug') {
      opts.debug = true;
      continue;
    }

    if (a === '--chrome') {
      opts.executablePath = path.resolve(argv[++i]);
      continue;
    }

    if (a === '--tg-target') {
      opts.tgTarget = String(argv[++i] || '').trim();
      opts.tgEnabled = Boolean(opts.tgTarget);
      continue;
    }

    if (a === '--openclaw') {
      opts.openclawPath = path.resolve(argv[++i]);
      continue;
    }

    if (a === '--tg-stage-dir') {
      opts.tgStageDir = path.resolve(argv[++i]);
      continue;
    }

    if (a === '--no-tg') {
      opts.tgEnabled = false;
      continue;
    }

    if (a === '--tg-no-attach') {
      opts.tgAttachResult = false;
      continue;
    }

    if (a.startsWith('-')) {
      console.warn(`Unknown arg: ${a}`);
      continue;
    }

    positional.push(a);
  }

  if (positional[0]) opts.inputPath = path.resolve(positional[0]);
  if (positional[1]) opts.outDir = path.resolve(positional[1]);

  if (!Number.isFinite(opts.concurrency) || opts.concurrency < 1) opts.concurrency = 1;
  if (opts.concurrency > 8) opts.concurrency = 8;

  if (!Number.isFinite(opts.threshold)) opts.threshold = DEFAULT_THRESHOLD;
  opts.threshold = Math.max(0, Math.min(100, opts.threshold));

  if (!Number.isFinite(opts.timeoutMs) || opts.timeoutMs < 10000) opts.timeoutMs = DEFAULT_TIMEOUT_MS;

  if (!Number.isFinite(opts.retries) || opts.retries < 0) opts.retries = 0;
  if (opts.retries > 5) opts.retries = 5;

  return opts;
}

function extractTarget(line) {
  const urlMatch = line.match(/https?:\/\/[^\s]+/i);
  if (urlMatch) return urlMatch[0];

  const domainMatch = line.match(/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+/i);
  if (domainMatch) return domainMatch[0];

  return null;
}

function makeTestUrl(target) {
  const replaced = String(target).trim().replace(/\*/g, 'a');
  if (/^https?:\/\//i.test(replaced)) return replaced;
  return `https://${replaced}`;
}

function replaceRate(line, rate) {
  if (RATE_RE.test(line)) {
    return line.replace(RATE_RE, (_m, spaces) => `${RATE_LABEL}${spaces}${rate}%`);
  }
  return `${line} ${RATE_LABEL}${rate}%`;
}

function clampRate(rate) {
  if (!Number.isFinite(rate)) return 0;
  return Math.max(0, Math.min(100, rate));
}

async function resolveChromeExecutable(customPath) {
  const candidates = [
    customPath,
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {}
  }

  throw new Error('No supported browser found. Install Google Chrome or pass --chrome /path/to/browser');
}

async function resolveOpenClawExecutable(customPath) {
  const candidates = [
    customPath,
    process.env.OPENCLAW_PATH,
    path.join(os.homedir(), '.local/bin/openclaw'),
    '/opt/homebrew/bin/openclaw',
    '/usr/local/bin/openclaw',
    'openclaw',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (!candidate.includes(path.sep)) return candidate;

    try {
      await fs.access(candidate);
      return candidate;
    } catch {}
  }

  throw new Error('No openclaw executable found. Install OpenClaw or pass --openclaw /path/to/openclaw');
}

function runCommand(executablePath, args, { cwd, timeoutMs = DEFAULT_NOTIFY_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const spawnOptions = {
      stdio: ['ignore', 'pipe', 'pipe'],
    };
    if (cwd) spawnOptions.cwd = cwd;

    const proc = spawn(executablePath, args, spawnOptions);

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      proc.kill('SIGTERM');
      reject(new Error(`Command timeout after ${timeoutMs}ms`));
    }, timeoutMs);

    proc.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });

    proc.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });

    proc.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });

    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : 0;
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (error) {
          reject(error);
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(3000, () => req.destroy(new Error('debug port timeout')));
  });
}

async function waitForChromeDebugPort(port, timeoutMs = 20000) {
  const start = Date.now();
  let lastError = null;

  while (Date.now() - start < timeoutMs) {
    try {
      return await fetchJson(`http://127.0.0.1:${port}/json/version`);
    } catch (error) {
      lastError = error;
      await sleep(300);
    }
  }

  throw new Error(`Chrome debug port not ready: ${lastError ? lastError.message : 'timeout'}`);
}

async function launchChromeForCDP(executablePath, opts) {
  const port = await getFreePort();
  const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), 'itdog-chrome-'));

  const args = [
    `--user-data-dir=${profileDir}`,
    `--remote-debugging-port=${port}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-default-apps',
    '--disable-popup-blocking',
    'about:blank',
  ];

  if (opts.headless) {
    args.unshift('--headless=new');
  }

  const proc = spawn(executablePath, args, {
    stdio: 'ignore',
  });

  proc.unref();
  await waitForChromeDebugPort(port);

  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const defaultContext = browser.contexts()[0];
  if (!defaultContext) {
    throw new Error('Failed to attach to Chrome default context');
  }

  return { browser, defaultContext, proc, profileDir };
}

async function closeChromeForCDP(session) {
  if (!session) return;

  try {
    await session.browser.close().catch(() => {});
  } finally {
    if (session.proc && !session.proc.killed) {
      try {
        session.proc.kill('SIGTERM');
      } catch {}
    }
    if (session.profileDir) {
      await fs.rm(session.profileDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

async function ensureItdogReady(page) {
  for (let attempt = 0; attempt < 6; attempt++) {
    await page.goto(ITDOG_HTTP_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

    if (await page.locator('#host').count()) return;

    if (await page.locator('#access').count()) {
        await page.click('#access', { noWaitAfter: true, timeout: 10000 });
      await page.waitForTimeout(3500);
      if (await page.locator('#host').count()) return;
    }

    await page.waitForTimeout(800);
  }

  throw new Error('itdog access verification did not pass');
}

async function runItdogHttpCheck(context, testUrl, { timeoutMs }) {
  const page = await context.newPage();
  page.setDefaultTimeout(Math.min(30000, timeoutMs));

  const nodeResults = new Map();

  page.on('websocket', (ws) => {
    ws.on('framereceived', (frame) => {
      const payload = frame.payload || '';
      if (!payload || payload[0] !== '{') return;

      let data;
      try {
        data = JSON.parse(payload);
      } catch {
        return;
      }

      if (!data || typeof data !== 'object') return;
      if (String(data.type) !== 'success') return;

      const nodeId = data.node_id ?? data.node ?? data.id;
      const key = nodeId == null ? String(nodeResults.size) : String(nodeId);
      nodeResults.set(key, data);
    });
  });

  try {
    await ensureItdogReady(page);

    await page.evaluate(() => {
      const allowed = new Set(['1', '2', '3']);
      const boxes = Array.from(document.querySelectorAll('input[name="line"]'));
      for (const box of boxes) {
        const should = allowed.has(String(box.value));
        if (box.checked !== should) {
          box.click();
        }
      }
    });

    await page.fill('#host', '');
    await page.fill('#host', testUrl);

    const quickBtn = page.getByRole('button', { name: '快速测试' });
    if (await quickBtn.count()) {
      await quickBtn.click();
    } else {
      await page.locator('button').nth(1).click();
    }

    await page.waitForSelector('#check_node_num', { timeout: Math.min(60000, timeoutMs) });

    const expectedText = (await page.locator('#check_node_num').innerText()).trim();
    const expected = Number.parseInt(expectedText, 10);

    await page.waitForFunction(() => {
      const bar = document.querySelector('#complete_progress .progress-bar');
      if (!bar) return false;
      const now = bar.getAttribute('aria-valuenow') || '';
      const width = (bar.style.width || '').trim();
      return now === '100' || width === '100%';
    }, null, { timeout: timeoutMs });

    await page.waitForFunction(
      (expected) => {
        const nodes = document.querySelector('#check_node_num');
        const totalText = nodes ? String(nodes.textContent || '').trim() : '';
        const total = Number.parseInt(totalText, 10);

        const texts = Array.from(document.querySelectorAll('body *'))
          .map((el) => (el.innerText || '').trim())
          .filter(Boolean);

        const display = texts.find((text) => /^当前显示\s*:/.test(text)) || '';
        const m = display.match(/当前显示\s*:\s*(\d+)\s*\/\s*(\d+)/);
        if (!m) return false;

        const shown = Number.parseInt(m[1], 10);
        const shownTotal = Number.parseInt(m[2], 10);
        if (!Number.isFinite(shown) || !Number.isFinite(shownTotal)) return false;

        if (Number.isFinite(expected) && expected > 0) {
          return shown >= expected && shownTotal >= expected;
        }

        if (Number.isFinite(total) && total > 0) {
          return shown >= total && shownTotal >= total;
        }

        return shown > 0 && shown === shownTotal;
      },
      expected,
      { timeout: Math.min(20000, timeoutMs) },
    ).catch(() => {});

    let lastSize = nodeResults.size;
    let lastChangeAt = Date.now();
    const flushStart = Date.now();
    while (Date.now() - flushStart < 8000) {
      await page.waitForTimeout(400);
      if (nodeResults.size !== lastSize) {
        lastSize = nodeResults.size;
        lastChangeAt = Date.now();
      }
      if (Number.isFinite(expected) && expected > 0 && nodeResults.size >= expected) break;
      if (nodeResults.size > 0 && Date.now() - lastChangeAt > 1200) break;
    }

    const uiStats = await page.evaluate(() => {
      const texts = Array.from(document.querySelectorAll('body *'))
        .map((el) => (el.innerText || '').trim())
        .filter(Boolean);
      const failText = texts.find((text) => /^访问失败\s*\d+/.test(text)) || '';
      const displayText = texts.find((text) => /^当前显示\s*:/.test(text)) || '';

      const mFail = failText.match(/访问失败\s*(\d+)/);
      const mDisplay = displayText.match(/当前显示\s*:\s*(\d+)\s*\/\s*(\d+)/);

      const fail = mFail ? Number.parseInt(mFail[1], 10) : null;
      const shown = mDisplay ? Number.parseInt(mDisplay[1], 10) : null;
      const total = mDisplay ? Number.parseInt(mDisplay[2], 10) : null;

      return {
        fail: Number.isFinite(fail) ? fail : null,
        shown: Number.isFinite(shown) ? shown : null,
        total: Number.isFinite(total) ? total : null,
      };
    });

    const domStats = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('#simpletable tbody tr'));
      const cells = Array.from(document.querySelectorAll('td[id^="http_code_"]'));
      let filled = 0;
      let fails = 0;

      for (const td of cells) {
        const text = (td?.textContent || '').trim();
        if (!text || text === '--') continue;
        filled++;
        const n = Number.parseInt(text, 10);
        if (!Number.isFinite(n) || n <= 0) fails++;
      }

      return { rows: rows.length, nodeCells: cells.length, filled, fails };
    });

    if (uiStats.fail == null && nodeResults.size === 0 && domStats.filled === 0) {
      throw new Error('no results (websocket and dom empty)');
    }

    if (uiStats.fail != null) {
      const finalExpected = Number.isFinite(expected) ? expected : uiStats.total;
      return {
        expected: finalExpected ?? uiStats.total ?? null,
        results: uiStats.total ?? finalExpected ?? domStats.nodeCells ?? domStats.filled ?? nodeResults.size,
        fails: uiStats.fail,
        source: 'ui',
        ui: uiStats,
        dom: domStats,
        wsCount: nodeResults.size,
      };
    }

    let results = nodeResults.size;
    let fails = 0;
    let finalExpected = Number.isFinite(expected) ? expected : null;

    if (nodeResults.size >= Math.max(5, Math.floor((finalExpected || 0) * 0.6))) {
      for (const data of nodeResults.values()) {
        const code = Number(data.http_code);
        if (!Number.isFinite(code) || code <= 0) fails++;
      }
      results = nodeResults.size;
      return { expected: finalExpected, results, fails, source: 'ws', dom: domStats, wsCount: nodeResults.size };
    }

    results = domStats.nodeCells || domStats.filled;
    fails = domStats.fails;
    finalExpected = finalExpected ?? domStats.nodeCells ?? domStats.filled ?? null;
    return { expected: finalExpected, results, fails, source: 'dom', dom: domStats, wsCount: nodeResults.size };
  } finally {
    await page.close().catch(() => {});
  }
}

async function checkWithRetries(context, testUrl, opts) {
  let lastErr;

  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    try {
      return await runItdogHttpCheck(context, testUrl, { timeoutMs: opts.timeoutMs });
    } catch (err) {
      lastErr = err;
      if (attempt >= opts.retries) throw err;

      const msg = String(err && err.message ? err.message : err);
      const waitMs = 1500 * (attempt + 1) + Math.floor(Math.random() * 800);
      console.log(`  retry ${attempt + 1}/${opts.retries} after ${waitMs}ms: ${msg}`);
      await sleep(waitMs);
    }
  }

  throw lastErr;
}

async function checkWithZeroRetest(context, testUrl, opts) {
  const first = await checkWithRetries(context, testUrl, opts);
  const firstRate = clampRate(100 - first.fails);

  if (firstRate !== 0) {
    return { ...first, finalRate: firstRate, retested: false };
  }

  console.log(`  zero-rate retest: ${testUrl}`);
  await sleep(1200 + Math.floor(Math.random() * 800));

  try {
    const retest = await checkWithRetries(context, testUrl, opts);
    const retestRate = clampRate(100 - retest.fails);
    console.log(`  zero-rate retest result: ${testUrl} ${firstRate}% -> ${retestRate}%`);
    return {
      ...retest,
      finalRate: retestRate,
      retested: true,
      firstRate,
      retestRate,
    };
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    console.log(`  zero-rate retest failed: ${testUrl} (${msg})`);
    return {
      ...first,
      finalRate: firstRate,
      retested: true,
      firstRate,
      retestRate: firstRate,
      retestError: msg,
    };
  }
}

async function stageTelegramAttachment(outPath, stageDir) {
  if (!outPath) return null;

  const targetDir = path.resolve(stageDir || DEFAULT_TG_STAGE_DIR);
  await fs.mkdir(targetDir, { recursive: true });

  const stagedPath = path.join(targetDir, path.basename(outPath));
  await fs.copyFile(outPath, stagedPath);
  return stagedPath;
}

async function sendTelegramNotification({
  target,
  openclawPath,
  outPath,
  content,
  attachResult,
  stageDir,
  debug,
  fileCaption,
}) {
  if (!target) {
    return { skipped: true, reason: 'tg target not configured' };
  }

  const executable = await resolveOpenClawExecutable(openclawPath);
  let textResult = { code: 0, stdout: '', stderr: '' };
  let fileResult = null;
  if (attachResult && outPath) {
    const stagedOutPath = await stageTelegramAttachment(outPath, stageDir);
    const messagePath = path.join(stageDir || DEFAULT_TG_STAGE_DIR, `${path.basename(outPath, path.extname(outPath))}.caption.txt`);
    await fs.writeFile(messagePath, String(fileCaption || buildTelegramNotifyMessage()), 'utf8');

    const helperScript = '/Users/a123/.openclaw/workspace/scripts/send_domain_result_via_cli.sh';
    const helperArgs = [target, messagePath, stagedOutPath];

    if (debug) {
      console.log(`Telegram notify file via helper: ${helperScript} ${helperArgs.join(' ')}`);
    }

    fileResult = await runCommand(helperScript, helperArgs, {
      timeoutMs: DEFAULT_NOTIFY_TIMEOUT_MS,
    });

    if (fileResult.code !== 0) {
      throw new Error(fileResult.stderr || fileResult.stdout || `helper exited with code ${fileResult.code}`);
    }
  }

  return {
    skipped: false,
    executable,
    textStdout: textResult.stdout,
    fileStdout: fileResult ? fileResult.stdout : '',
  };
}

async function main() {
  const opts = parseArgs(process.argv);
  if (opts.help) {
    usage();
    process.exit(0);
  }

  const inputPath = opts.inputPath || DEFAULT_INPUT;
  const outDir = opts.outDir || DEFAULT_OUT_DIR;

  const raw = await fs.readFile(inputPath, 'utf8');
  const usesCrlf = raw.includes('\r\n');
  const lines = raw.split(/\r?\n/);

  const targets = [];
  const cacheKeyToUrl = new Map();

  const lineMeta = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return { line, cacheKey: null, hasRate: false };

    const hasRate = RATE_RE.test(line);
    const target = extractTarget(line);
    if (!target) return { line, cacheKey: null, hasRate };

    const testUrl = makeTestUrl(target);
    const cacheKey = testUrl.toLowerCase();

    targets.push(cacheKey);
    if (!cacheKeyToUrl.has(cacheKey)) cacheKeyToUrl.set(cacheKey, testUrl);

    return { line, cacheKey, hasRate };
  });

  const uniqueTargets = Array.from(new Set(targets));
  if (!uniqueTargets.length) {
    console.error('No URL/domain found in:', inputPath);
    process.exit(1);
  }

  console.log(`Input: ${inputPath}`);
  console.log(`Targets: ${uniqueTargets.length} (lines: ${lines.length})`);
  console.log(`Concurrency: ${opts.concurrency}`);
  console.log(`Threshold: ${opts.threshold}% (append list at bottom)`);
  console.log(`Retries: ${opts.retries}`);
  console.log(`Telegram notify: ${opts.tgEnabled && opts.tgTarget ? opts.tgTarget : 'off'}`);

  const executablePath = await resolveChromeExecutable(opts.executablePath);
  const chromeSession = await launchChromeForCDP(executablePath, opts);

  const contexts = [];
  for (let i = 0; i < opts.concurrency; i++) contexts.push(chromeSession.defaultContext);

  const cache = new Map();
  const errors = [];

  const tasks = uniqueTargets.map((cacheKey) => ({
    cacheKey,
    testUrl: cacheKeyToUrl.get(cacheKey) || cacheKey,
  }));

  let nextIndex = 0;
  let done = 0;

  async function worker(workerId) {
    const context = contexts[workerId - 1];
    await sleep(250 * (workerId - 1));

    while (true) {
      const index = nextIndex++;
      if (index >= tasks.length) return;

      const { cacheKey, testUrl } = tasks[index];
      const label = `[${index + 1}/${tasks.length}]`;

      try {
        const { expected, results, fails, source, ui, dom, wsCount, finalRate, retested, firstRate, retestRate } = await checkWithZeroRetest(context, testUrl, opts);
        const rate = typeof finalRate === 'number' ? finalRate : clampRate(100 - fails);
        cache.set(cacheKey, { rate, expected, results, fails, source, retested, firstRate, retestRate });
        done++;
        const retestNote = retested ? ` retest=${firstRate ?? rate}%->${retestRate ?? rate}%` : '';
        console.log(`${label} ${testUrl} -> fails=${fails} rate=${rate}% nodes=${expected ?? results}${retestNote} (done ${done}/${tasks.length})`);
        if (opts.debug) {
          const uiStr = ui ? `ui(fail=${ui.fail}, shown=${ui.shown}, total=${ui.total})` : 'ui(n/a)';
          const domStr = dom ? `dom(cells=${dom.nodeCells}, filled=${dom.filled}, fails=${dom.fails})` : 'dom(n/a)';
          console.log(`       source=${source || 'n/a'} ws=${wsCount ?? 0} ${uiStr} ${domStr}`);
        }
      } catch (err) {
        const msg = String(err && err.message ? err.message : err);
        errors.push({ testUrl, error: msg });
        cache.set(cacheKey, { rate: 0, expected: null, results: 0, fails: 100 });
        done++;
        console.log(`${label} ${testUrl} -> ERROR rate=0% (${msg}) (done ${done}/${tasks.length})`);
      }

      await sleep(350);
    }
  }

  try {
    const workers = Array.from({ length: opts.concurrency }, (_v, i) => worker(i + 1));
    await Promise.all(workers);
  } finally {
    await closeChromeForCDP(chromeSession);
  }

  const lowLines = [];
  const outLines = lineMeta.map((meta) => {
    if (!meta.cacheKey) return meta.line;

    const rate = cache.get(meta.cacheKey)?.rate ?? 0;
    const updated = replaceRate(meta.line, rate);

    if (rate < opts.threshold) lowLines.push(updated);

    return updated;
  });

  if (lowLines.length) {
    outLines.push('');
    outLines.push(`========== 低于${opts.threshold}% (共${lowLines.length}条) ==========`);
    for (const l of lowLines) outLines.push(l);
  }

  const outName = `${OUTPUT_PREFIX}${buildStamp()}.txt`;
  const outPath = path.join(outDir, outName);
  const eol = usesCrlf ? '\r\n' : '\n';

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(outPath, outLines.join(eol), 'utf8');

  console.log(`\nWrote: ${outPath}`);

  if (opts.tgEnabled && opts.tgTarget) {
    try {
      const fileText = await fs.readFile(outPath, 'utf8');
      const summaryText = buildTelegramResultText(fileText);
      await sendTelegramNotification({
        target: opts.tgTarget,
        openclawPath: opts.openclawPath,
        outPath,
        content: summaryText,
        attachResult: opts.tgAttachResult,
        stageDir: opts.tgStageDir,
        debug: opts.debug,
        fileCaption: summaryText,
      });
      console.log(`Telegram notify sent: ${opts.tgTarget}`);
    } catch (error) {
      const msg = String(error && error.message ? error.message : error);
      console.warn(`Telegram notify failed: ${msg}`);
    }
  }

  if (errors.length) {
    console.log(`Errors: ${errors.length}`);
    for (const e of errors.slice(0, 10)) console.log(`- ${e.testUrl}: ${e.error}`);
    if (errors.length > 10) console.log(`(and ${errors.length - 10} more)`);
  }
}

module.exports = {
  buildTelegramNotifyMessage,
  buildTelegramSummaryText,
  parseArgs,
  resolveOpenClawExecutable,
  sendTelegramNotification,
  stageTelegramAttachment,
};

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
