'use strict';

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const BIND_HOST = '127.0.0.1';
const INJECT_SCRIPT_PATH = path.join(__dirname, 'inject-ui.js');
const CACHE_TTL_MS = 10000;

let cachedSnapshot = null;
let cachedAt = 0;
let apiPort = 0;
let debugState = { ports: [], targets: 0, results: [], err: null };

function getLsConfig() {
  const addr = (process.env.ANTIGRAVITY_LS_ADDRESS || '').trim();
  const csrf = (process.env.ANTIGRAVITY_CSRF_TOKEN || '').trim();
  return { addr, csrf };
}

function localHttpJson(urlStr, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const body = options.body !== undefined ? String(options.body) : null;
    const headers = Object.assign({}, options.headers || {});
    if (body !== null && !headers['Content-Length']) {
      headers['Content-Length'] = Buffer.byteLength(body);
    }
    const req = http.request({
      hostname: u.hostname,
      port: u.port || 80,
      path: u.pathname + u.search,
      method: options.method || 'GET',
      headers,
      timeout: options.timeout || 5000
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    req.on('error', reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

async function callLsRpc(method, bodyObj = {}) {
  const { addr, csrf } = getLsConfig();
  if (!addr || !csrf) throw new Error('Missing ANTIGRAVITY_LS_ADDRESS or ANTIGRAVITY_CSRF_TOKEN');
  return localHttpJson(`http://${addr}/exa.language_server_pb.LanguageServerService/${method}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-codeium-csrf-token': csrf
    },
    body: JSON.stringify(bodyObj)
  });
}

function parseQuotaFromSummary(summaryData) {
  const groupsRaw = summaryData?.response?.groups || summaryData?.groups || [];
  if (!Array.isArray(groupsRaw) || !groupsRaw.length) return [];
  return groupsRaw.map((g) => {
    const buckets = Array.isArray(g.buckets) ? g.buckets : [];
    const pick = (win) => {
      const b = buckets.find((x) => String(x.window || '').toLowerCase() === win);
      if (!b) return null;
      const frac = b.remainingFraction !== undefined && b.remainingFraction !== null ? Number(b.remainingFraction) : 0;
      return {
        pct: Math.max(0, Math.min(100, frac * 100)),
        resetTime: b.resetTime || null
      };
    };
    return {
      displayName: g.displayName || 'Models',
      fiveHour: pick('5h'),
      weekly: pick('weekly')
    };
  });
}

function parseQuotaFromUserStatus(userStatusData) {
  const configs = userStatusData?.userStatus?.cascadeModelConfigData?.clientModelConfigs || [];
  if (!Array.isArray(configs) || !configs.length) return [];
  const gemini = configs.find((c) => /gemini|orchestrator/i.test(c.label || ''));
  const claude = configs.find((c) => /claude|gpt/i.test(c.label || ''));
  const groups = [];
  if (gemini && gemini.quotaInfo) {
    const frac = gemini.quotaInfo.remainingFraction !== undefined ? Number(gemini.quotaInfo.remainingFraction) : 0;
    groups.push({
      displayName: 'Gemini Models',
      fiveHour: { pct: Math.max(0, Math.min(100, frac * 100)), resetTime: gemini.quotaInfo.resetTime || null },
      weekly: null
    });
  }
  if (claude && claude.quotaInfo) {
    const frac = claude.quotaInfo.remainingFraction !== undefined ? Number(claude.quotaInfo.remainingFraction) : 0;
    groups.push({
      displayName: 'Claude and GPT models',
      fiveHour: { pct: Math.max(0, Math.min(100, frac * 100)), resetTime: claude.quotaInfo.resetTime || null },
      weekly: null
    });
  }
  return groups;
}

async function fetchActiveContext() {
  try {
    const traj = await callLsRpc('GetAllCascadeTrajectories', {});
    const summaries = traj?.trajectorySummaries || {};
    const entries = Object.entries(summaries);
    if (!entries.length) return null;
    entries.sort((a, b) => Date.parse(b[1]?.lastModifiedTime || 0) - Date.parse(a[1]?.lastModifiedTime || 0));
    const activeId = entries[0][0];
    const meta = await callLsRpc('GetCascadeTrajectoryGeneratorMetadata', { cascadeId: activeId });
    const list = Array.isArray(meta?.generatorMetadata) ? meta.generatorMetadata : [];
    for (let i = list.length - 1; i >= 0; i--) {
      const usage = list[i]?.chatModel?.usage;
      if (!usage) continue;
      const input = Number(usage.inputTokens || 0);
      const cacheRead = Number(usage.cacheReadTokens || 0);
      const output = Number(usage.outputTokens || 0);
      const usedTokens = input + cacheRead + output;
      if (usedTokens <= 0) continue;
      const isClaude = /CLAUDE|ANTHROPIC/i.test(String(usage.apiProvider || '') + String(usage.model || ''));
      const maxTokens = isClaude ? 200000 : 1000000;
      const pct = Math.min(100, (usedTokens / maxTokens) * 100);
      return { conversationId: activeId, usedTokens, maxTokens, pct };
    }
  } catch {}
  return null;
}

async function buildSnapshot(force = false) {
  if (!force && cachedSnapshot && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedSnapshot;
  }
  let planName = '';
  let groups = [];
  const [statusRes, summaryRes, contextRes] = await Promise.allSettled([
    callLsRpc('GetUserStatus', { metadata: { ideName: 'antigravity', extensionName: 'antigravity', locale: 'zh-CN' } }),
    callLsRpc('RetrieveUserQuotaSummary', {}),
    fetchActiveContext()
  ]);

  if (statusRes.status === 'fulfilled') {
    planName = statusRes.value?.userStatus?.planStatus?.planInfo?.planName || '';
  }
  if (summaryRes.status === 'fulfilled') {
    groups = parseQuotaFromSummary(summaryRes.value);
  }
  if (!groups.length && statusRes.status === 'fulfilled') {
    groups = parseQuotaFromUserStatus(statusRes.value);
  }

  cachedSnapshot = {
    ts: Date.now(),
    planName,
    groups,
    context: contextRes.status === 'fulfilled' ? contextRes.value : null
  };
  cachedAt = Date.now();
  return cachedSnapshot;
}

function getDevToolsPortCandidates() {
  const ports = [];
  const appData = process.env.APPDATA || '';
  const home = os.homedir ? os.homedir() : (process.env.USERPROFILE || '');
  const files = [
    appData ? path.join(appData, 'Antigravity', 'DevToolsActivePort') : '',
    appData ? path.join(appData, 'antigravity', 'DevToolsActivePort') : '',
    home ? path.join(home, 'AppData', 'Roaming', 'Antigravity', 'DevToolsActivePort') : ''
  ].filter(Boolean);
  for (const f of files) {
    try {
      if (fs.existsSync(f)) {
        const firstLine = fs.readFileSync(f, 'utf8').split(/\r?\n/)[0].trim();
        const p = Number(firstLine);
        if (Number.isInteger(p) && p > 1024 && p < 65536 && !ports.includes(p)) {
          ports.push(p);
        }
      }
    } catch {}
  }
  return ports;
}

function cdpEval(wsUrl, expression) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      try { ws.close(); } catch {}
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), 4000);
    let ws;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      clearTimeout(timer);
      return resolve(null);
    }
    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({
        id: 1,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true }
      }));
    });
    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data || ''));
        if (msg.id === 1) {
          clearTimeout(timer);
          finish(msg.result?.result?.value ?? null);
        }
      } catch {}
    });
    ws.addEventListener('error', () => { clearTimeout(timer); finish(null); });
    ws.addEventListener('close', () => { clearTimeout(timer); finish(null); });
  });
}

async function tryInjectAllTargets() {
  if (!apiPort) return;
  const ports = getDevToolsPortCandidates();
  debugState = { ports, targets: 0, results: [], err: null };
  if (!ports.length) return;
  let scriptSrc = '';
  try {
    scriptSrc = fs.readFileSync(INJECT_SCRIPT_PATH, 'utf8').replaceAll('%%QG_API_URL%%', `http://${BIND_HOST}:${apiPort}`);
  } catch (e) {
    debugState.err = String(e?.message || e);
    return;
  }
  for (const port of ports) {
    try {
      const targets = await localHttpJson(`http://127.0.0.1:${port}/json/list`, { timeout: 2000 });
      if (!Array.isArray(targets)) continue;
      debugState.targets = targets.length;
      for (const t of targets) {
        if (t.type !== 'page' || !t.webSocketDebuggerUrl) continue;
        if (/^(devtools|data):/i.test(t.url || '')) continue;
        const r = await cdpEval(t.webSocketDebuggerUrl, scriptSrc);
        debugState.results.push({ url: (t.url || '').slice(0, 60), r });
      }
    } catch (e) {
      debugState.err = String(e?.message || e);
    }
  }
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  const u = new URL(req.url || '/', `http://${BIND_HOST}`);
  if (u.pathname === '/api/snapshot') {
    try {
      const data = await buildSnapshot(u.searchParams.get('force') === '1');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: String(err?.message || err) }));
    }
    return;
  }
  if (u.pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, port: apiPort, debug: debugState }));
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

server.listen(0, BIND_HOST, () => {
  apiPort = server.address().port;
  tryInjectAllTargets();
  setInterval(tryInjectAllTargets, 4000);
});
