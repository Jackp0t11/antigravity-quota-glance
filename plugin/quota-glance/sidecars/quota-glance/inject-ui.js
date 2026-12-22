(function () {
  'use strict';
  const VERSION = '1.0.24';
  const API_URL = '%%QG_API_URL%%';
  if (window.__QG_INLINE_MOUNTED__ === VERSION && window.__QG_API_URL__ === API_URL) {
    return 'already-mounted';
  }
  if (typeof window.__QG_CLEANUP__ === 'function') {
    try { window.__QG_CLEANUP__(); } catch {}
  }
  ['qg-inline-pill', 'qg-pill-v2', 'qg-popover', 'qg-popover-v2'].forEach((id) => {
    const old = document.getElementById(id);
    if (old) old.remove();
  });
  window.__QG_INLINE_MOUNTED__ = VERSION;
  window.__QG_API_URL__ = API_URL;

  let snapshot = null;
  let activeModelKey = 'gemini';
  let refreshing = false;
  let refreshDone = false;
  let doneTimer = null;
  let spinTimer = null;

  function isLightTheme() {
    try {
      const bg = getComputedStyle(document.body).backgroundColor || '';
      const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return false;
      const lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
      return lum > 0.58;
    } catch {
      return false;
    }
  }

  function injectStyles() {
    let style = document.getElementById('qg-style-v2');
    if (!style) {
      style = document.createElement('style');
      style.id = 'qg-style-v2';
      document.head.appendChild(style);
    }
    const light = isLightTheme();
    const C = light ? {
      pillBg: 'rgba(0, 0, 0, 0.045)', pillBorder: 'rgba(0, 0, 0, 0.09)', pillText: '#1f2328',
      pillMuted: '#656d76', divider: 'rgba(0, 0, 0, 0.10)', trackBg: 'rgba(0, 0, 0, 0.12)',
      btnBg: 'rgba(0, 0, 0, 0.04)', btnHoverBg: 'rgba(0, 0, 0, 0.09)', btnText: '#57606a'
    } : {
      pillBg: 'rgba(255, 255, 255, 0.055)', pillBorder: 'rgba(255, 255, 255, 0.085)', pillText: '#d4d6db',
      pillMuted: '#8a8f98', divider: 'rgba(255, 255, 255, 0.10)', trackBg: 'rgba(255, 255, 255, 0.14)',
      btnBg: 'rgba(255, 255, 255, 0.04)', btnHoverBg: 'rgba(255, 255, 255, 0.11)', btnText: '#9aa0a9'
    };

    style.textContent = `
      #qg-inline-pill, #qg-popover, #qg-popover-v2 { display: none !important; }
      #qg-pill-v2 {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: var(--qg-pill-h, 28px);
        padding: 0 4px 0 10px;
        margin-left: 8px;
        border-radius: 999px;
        background: ${C.pillBg};
        border: 1px solid ${C.pillBorder};
        color: ${C.pillText};
        font-family: var(--qg-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
        font-size: var(--qg-font-size, 13px);
        font-weight: 400;
        line-height: 1.2;
        white-space: nowrap;
        flex: 0 1 auto;
        min-width: 0;
        max-width: 100%;
        overflow: hidden;
        user-select: none;
        font-variant-numeric: tabular-nums;
      }
      #qg-pill-v2 .qg-body {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #qg-pill-v2.qg-compact {
        font-size: calc(var(--qg-font-size, 13px) - 0.5px);
        padding: 0 4px 0 8px;
      }
      #qg-pill-v2.qg-compact .qg-body {
        gap: 5px;
      }
      #qg-pill-v2.qg-compact .qg-grp {
        gap: 3.5px;
      }
      #qg-pill-v2.qg-compact .qg-ico {
        width: calc(var(--qg-icon-size, 15px) - 1px);
        height: calc(var(--qg-icon-size, 15px) - 1px);
      }
      #qg-pill-v2 .qg-grp {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      #qg-pill-v2 .qg-ico {
        width: var(--qg-icon-size, 15px);
        height: var(--qg-icon-size, 15px);
        display: block;
        flex-shrink: 0;
      }
      #qg-pill-v2 .qg-lbl {
        display: inline-flex;
        align-items: center;
        font-size: inherit;
        line-height: 1;
        color: ${C.pillMuted};
        font-weight: 400;
      }
      #qg-pill-v2 .qg-val {
        display: inline-flex;
        align-items: center;
        font-size: inherit;
        line-height: 1;
        color: ${C.pillText};
        font-weight: 600;
      }
      #qg-pill-v2 .qg-val.qg-val-grad {
        -webkit-background-clip: text;
        background-clip: text;
        -webkit-text-fill-color: transparent;
        color: transparent;
      }
      #qg-pill-v2 .qg-sep {
        width: 1px;
        height: calc(var(--qg-font-size, 13px) + 1px);
        background: ${C.divider};
        margin: 0 1px;
      }
      #qg-pill-v2 .qg-ref {
        width: calc(var(--qg-pill-h, 28px) - 6px);
        height: calc(var(--qg-pill-h, 28px) - 6px);
        border-radius: 50%;
        border: none;
        background: ${C.btnBg};
        color: ${C.btnText};
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        font-size: calc(var(--qg-font-size, 13px) - 0.5px);
        padding: 0;
        margin-left: 2px;
        flex-shrink: 0;
        transition: background 0.15s ease, color 0.15s ease, transform 0.12s ease, box-shadow 0.2s ease;
      }
      #qg-pill-v2 .qg-ref:hover {
        background: ${C.btnHoverBg};
      }
      #qg-pill-v2 .qg-ref:active {
        transform: scale(0.86);
      }
      #qg-pill-v2 .qg-ref-ico {
        width: 12px;
        height: 12px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
        transform-origin: center;
      }
      #qg-pill-v2 .qg-ref-ico svg {
        width: 100%;
        height: 100%;
        display: block;
      }
      #qg-pill-v2 .qg-ref.qg-spin {
        background: ${C.btnHoverBg};
      }
      #qg-pill-v2 .qg-ref.qg-spin .qg-ref-ico {
        animation: qgSpin 0.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
      }
      #qg-pill-v2 .qg-ref.qg-done {
        background: rgba(86, 155, 78, 0.18);
        color: #5ca654;
      }
      #qg-pill-v2 .qg-ref.qg-done .qg-ref-ico {
        animation: qgPop 0.26s cubic-bezier(0.22, 1.35, 0.36, 1);
      }
      @keyframes qgSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      @keyframes qgPop { 0% { transform: scale(0.65); opacity: 0.5; } 65% { transform: scale(1.16); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
    `;
  }

  function colorBar(pct) {
    if (pct === null || pct === undefined || Number.isNaN(pct)) return '#6e737c';
    if (pct > 50) return '#569b4e';
    if (pct >= 20) return '#d49b38';
    return '#d9635f';
  }

  function colorText(pct) {
    if (pct === null || pct === undefined || Number.isNaN(pct)) return '';
    if (pct > 50) return '';
    if (pct >= 20) return '#d49b38';
    return '#d9635f';
  }

  function formatCountdownShort(iso) {
    if (!iso) return '';
    const target = Date.parse(iso);
    if (!Number.isFinite(target)) return '';
    const diffMs = target - Date.now();
    if (diffMs <= 0) return '即将刷新';
    const totalMin = Math.ceil(diffMs / 60000);
    const days = Math.floor(totalMin / 1440);
    const hours = Math.floor((totalMin % 1440) / 60);
    const mins = totalMin % 60;
    if (days > 0) return `${days}d${hours}h`;
    if (hours > 0) return `${hours}h${mins > 0 ? String(mins).padStart(2, '0') + 'm' : ''}`;
    return `${mins}m`;
  }

  const ICON_GEMINI = `<svg class="qg-ico" viewBox="0 0 24 24" width="14" height="14" role="img" aria-label="Gemini"><title>Gemini 系列</title><defs><linearGradient id="qg-gem-g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#4E8EFF"/><stop offset="55%" stop-color="#9B72CB"/><stop offset="100%" stop-color="#E56B6F"/></linearGradient></defs><path fill="url(#qg-gem-g)" d="M12 1.5C12.7 7.6 16.4 11.3 22.5 12C16.4 12.7 12.7 16.4 12 22.5C11.3 16.4 7.6 12.7 1.5 12C7.6 11.3 11.3 7.6 12 1.5Z"/></svg>`;
  const ICON_CLAUDE = `<svg class="qg-ico" viewBox="0 0 24 24" width="14" height="14" role="img" aria-label="Claude"><title>Claude / GPT 系列</title><g stroke="#D97757" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="2.5" x2="12" y2="21.5"/><line x1="2.5" y1="12" x2="21.5" y2="12"/><line x1="5.3" y1="5.3" x2="18.7" y2="18.7"/><line x1="18.7" y1="5.3" x2="5.3" y2="18.7"/></g></svg>`;

  const MS_5H = 5 * 60 * 60 * 1000;
  const MS_7D = 7 * 24 * 60 * 60 * 1000;

  function colorGlyphFill(pct) {
    const light = isLightTheme();
    if (pct === null || pct === undefined || Number.isNaN(pct)) return light ? '#1f2328' : '#d4d6db';
    if (pct > 50) return light ? '#3d8b37' : '#6bc462';
    if (pct >= 20) return light ? '#c08018' : '#e0a73e';
    return light ? '#cf4541' : '#e26b67';
  }

  function calcRemainPct(iso, windowMs, quotaPct) {
    if (!iso || quotaPct === null || quotaPct === undefined || quotaPct >= 100) return 0;
    const target = Date.parse(iso);
    if (!Number.isFinite(target)) return 0;
    const diffMs = target - Date.now();
    if (diffMs <= 0) return 0;
    return Math.max(0, Math.min(100, (diffMs / windowMs) * 100));
  }

  function buildGroupTitle(label, group) {
    const p5 = group && group.fiveHour && typeof group.fiveHour.pct === 'number' ? Math.round(group.fiveHour.pct) : null;
    const pw = group && group.weekly && typeof group.weekly.pct === 'number' ? Math.round(group.weekly.pct) : null;
    const cd5 = group && group.fiveHour && group.fiveHour.resetTime && p5 !== null && p5 < 100
      ? formatCountdownShort(group.fiveHour.resetTime)
      : '';
    const cdw = group && group.weekly && group.weekly.resetTime && pw !== null && pw < 100
      ? formatCountdownShort(group.weekly.resetTime)
      : '';
    const s5 = `5h: ${p5 !== null ? p5 + '%' : '--'}${cd5 ? ' (' + cd5 + '后重置)' : ''}`;
    const sw = `7d: ${pw !== null ? pw + '%' : '--'}${cdw ? ' (' + cdw + '后重置)' : ''}`;
    return `${label} | ${s5} | ${sw}`;
  }

  function renderValBadge(pct, resetIso, windowMs) {
    const txt = pct !== null ? pct + '%' : '--';
    const remain = calcRemainPct(resetIso, windowMs, pct);
    if (remain > 0) {
      const p = remain.toFixed(1);
      const fill = colorGlyphFill(pct);
      const base = isLightTheme() ? '#1f2328' : '#d4d6db';
      return `<span class="qg-val qg-val-grad" style="background-image:linear-gradient(90deg,${fill} 0%,${fill} ${p}%,${base} ${p}%,${base} 100%)">${txt}</span>`;
    }
    const tc = colorText(pct);
    return `<span class="qg-val"${tc ? ` style="color:${tc}"` : ''}>${txt}</span>`;
  }

  function renderGroupInline(iconSvg, group, label) {
    const p5 = group && group.fiveHour && typeof group.fiveHour.pct === 'number' ? Math.round(group.fiveHour.pct) : null;
    const pw = group && group.weekly && typeof group.weekly.pct === 'number' ? Math.round(group.weekly.pct) : null;
    const tip = buildGroupTitle(label, group);
    return `<span class="qg-grp" title="${tip}">`
      + iconSvg
      + `<span class="qg-lbl">5h</span>` + renderValBadge(p5, group && group.fiveHour && group.fiveHour.resetTime, MS_5H)
      + `<span class="qg-lbl">7d</span>` + renderValBadge(pw, group && group.weekly && group.weekly.resetTime, MS_7D)
      + `</span>`;
  }

  const MODES = ['full', 'compact', 'single', 'single-compact'];

  const ICON_REFRESH = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 8a5.2 5.2 0 1 1-1.35-3.5"/><path d="M13.2 2.8v2.6h-2.6"/></svg>`;
  const ICON_CHECK = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5 6.6 11.5 12.5 5"/></svg>`;

  function ensurePillStructure(pill) {
    let body = pill.querySelector(':scope > .qg-body');
    let btn = pill.querySelector(':scope > [data-qg-refresh]');
    if (!body || !btn) {
      pill.innerHTML = `<span class="qg-body"></span><button class="qg-ref" data-qg-refresh="1" title="立即刷新额度"><span class="qg-ref-ico" data-ico="ref">${ICON_REFRESH}</span></button>`;
      body = pill.querySelector(':scope > .qg-body');
      btn = pill.querySelector(':scope > [data-qg-refresh]');
      bindRefresh(btn);
    }
    return { body, btn };
  }

  function syncRefreshButton(btn) {
    if (!btn) return;
    btn.classList.toggle('qg-spin', refreshing);
    btn.classList.toggle('qg-done', !refreshing && refreshDone);
    const ico = btn.querySelector('.qg-ref-ico');
    if (ico) {
      const targetKey = !refreshing && refreshDone ? 'ok' : 'ref';
      if (ico.getAttribute('data-ico') !== targetKey) {
        ico.setAttribute('data-ico', targetKey);
        ico.innerHTML = targetKey === 'ok' ? ICON_CHECK : ICON_REFRESH;
      }
    }
    btn.title = refreshing ? '正在刷新额度...' : (refreshDone ? '额度已刷新' : '立即刷新额度');
  }

  function renderContent(pill, mode) {
    const isCompact = mode === 'compact' || mode === 'single-compact';
    const isSingle = mode === 'single' || mode === 'single-compact';
    pill.classList.toggle('qg-compact', isCompact);
    const { body, btn } = ensurePillStructure(pill);
    syncRefreshButton(btn);
    if (!snapshot || !Array.isArray(snapshot.groups) || !snapshot.groups.length) {
      body.innerHTML = `<span class="qg-lbl">额度读取中...</span>`;
      return;
    }
    const gem = snapshot.groups.find((x) => /gemini/i.test(x.displayName)) || snapshot.groups[0];
    const claude = snapshot.groups.find((x) => /claude|gpt/i.test(x.displayName)) || snapshot.groups[1];

    const parts = [];
    if (isSingle) {
      const useClaude = activeModelKey === 'claude' && claude;
      const targetGroup = useClaude ? claude : (gem || claude);
      const targetIcon = useClaude ? ICON_CLAUDE : ICON_GEMINI;
      const targetLabel = useClaude ? 'Claude / GPT 系列' : 'Gemini 系列';
      if (targetGroup) {
        parts.push(renderGroupInline(targetIcon, targetGroup, targetLabel));
      }
    } else {
      if (gem) parts.push(renderGroupInline(ICON_GEMINI, gem, 'Gemini 系列'));
      if (claude) parts.push(renderGroupInline(ICON_CLAUDE, claude, 'Claude / GPT 系列'));
    }

    body.innerHTML = parts.join('<span class="qg-sep"></span>');
  }

  function isOverflowing(pill) {
    if (pill.offsetParent === null) return false;
    const body = pill.querySelector('.qg-body');
    if (body && body.scrollWidth > body.clientWidth + 1) return true;
    if (pill.scrollWidth > pill.clientWidth + 1) return true;
    const parent = pill.parentElement;
    if (parent) {
      const pr = pill.getBoundingClientRect();
      const par = parent.getBoundingClientRect();
      if (par.width > 0 && pr.right > par.right + 1.5) return true;
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 2) return true;
    return false;
  }

  function renderPill() {
    const pill = document.getElementById('qg-pill-v2');
    if (!pill) return;
    for (let i = 0; i < MODES.length; i++) {
      renderContent(pill, MODES[i]);
      if (!isOverflowing(pill)) break;
    }
  }

  function bindRefresh(btn) {
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        fetchSnapshot(true, true);
      });
    }
  }

  function findModelSelectorButton() {
    const candidates = document.querySelectorAll('button, [role="button"]');
    let best = null;
    let bestBottom = -1;
    const minTop = window.innerHeight * 0.45;
    for (const el of candidates) {
      if (el.id === 'qg-pill-v2' || el.id === 'qg-inline-pill' || el.closest('#qg-pill-v2')) continue;
      const txt = (el.innerText || '').trim();
      if (!txt || txt.length > 48) continue;
      if (!/\b(Gemini|Claude|Orchestrator|GPT)\b/i.test(txt)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.width > 340 || r.height < 18 || r.height > 56) continue;
      if (r.top < minTop || r.bottom > window.innerHeight + 4) continue;
      if (r.bottom > bestBottom) {
        bestBottom = r.bottom;
        best = el;
      }
    }
    return best;
  }

  let resizeObserver = null;
  let observedParent = null;
  let resizeRaf = 0;

  function scheduleRender() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (window.__QG_INLINE_MOUNTED__ !== VERSION) return;
      renderPill();
    });
  }

  function observeParent(el) {
    if (typeof ResizeObserver !== 'function' || !el || observedParent === el) return;
    if (resizeObserver) resizeObserver.disconnect();
    observedParent = el;
    resizeObserver = new ResizeObserver(() => {
      scheduleRender();
    });
    resizeObserver.observe(el);
  }

  function readModelBtnMetrics(modelBtn) {
    const fallback = { fontSize: 13, fontFamily: '', iconSize: 15, pillHeight: 28 };
    if (!modelBtn) return fallback;
    try {
      let textEl = modelBtn;
      const walker = document.createTreeWalker(modelBtn, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if ((node.nodeValue || '').trim().length > 1 && node.parentElement) {
          textEl = node.parentElement;
          break;
        }
      }
      const tcs = getComputedStyle(textEl);
      const fs = parseFloat(tcs.fontSize);
      const fontSize = Number.isFinite(fs) && fs >= 10 && fs <= 20 ? fs : fallback.fontSize;
      const fontFamily = tcs.fontFamily || '';

      const iconEl = modelBtn.querySelector('svg, img');
      let iconSize = Math.round(fontSize * 1.15);
      if (iconEl) {
        const ir = iconEl.getBoundingClientRect();
        const measured = Math.max(ir.width, ir.height);
        if (measured >= 10 && measured <= 24) {
          iconSize = Math.round(measured * 10) / 10;
        }
      }

      const br = modelBtn.getBoundingClientRect();
      const pillHeight = br.height >= 22 && br.height <= 36 ? Math.round(br.height) : fallback.pillHeight;
      return { fontSize, fontFamily, iconSize, pillHeight };
    } catch {
      return fallback;
    }
  }

  function applyMetrics(pill, modelBtn) {
    const m = readModelBtnMetrics(modelBtn);
    pill.style.setProperty('--qg-font-size', `${m.fontSize}px`);
    pill.style.setProperty('--qg-icon-size', `${m.iconSize}px`);
    pill.style.setProperty('--qg-pill-h', `${m.pillHeight}px`);
    if (m.fontFamily) {
      pill.style.setProperty('--qg-font-family', m.fontFamily);
    }
  }

  function mountPill() {
    const modelBtn = findModelSelectorButton();
    if (!modelBtn || !modelBtn.parentElement) return;
    const modelTxt = (modelBtn.innerText || '').trim();
    activeModelKey = /\b(Claude|GPT)\b/i.test(modelTxt) ? 'claude' : 'gemini';
    let anchor = modelBtn;
    for (let i = 0; i < 4 && anchor.parentElement && anchor.parentElement !== document.body; i++) {
      const disp = getComputedStyle(anchor.parentElement).display || '';
      if (disp.includes('flex')) break;
      anchor = anchor.parentElement;
    }
    let pill = document.getElementById('qg-pill-v2');
    if (!pill) {
      pill = document.createElement('span');
      pill.id = 'qg-pill-v2';
    }
    applyMetrics(pill, modelBtn);
    if (pill.previousElementSibling !== anchor) {
      anchor.insertAdjacentElement('afterend', pill);
    }
    observeParent(pill.parentElement);
    renderPill();
  }

  async function fetchSnapshot(force, manual = false) {
    if (refreshing && !force) return;
    if (doneTimer) { clearTimeout(doneTimer); doneTimer = null; }
    if (spinTimer) { clearTimeout(spinTimer); spinTimer = null; }
    refreshDone = false;
    refreshing = true;
    const minSpinEnd = manual ? Date.now() + 600 : 0;
    const pillNow = document.getElementById('qg-pill-v2');
    if (pillNow) syncRefreshButton(pillNow.querySelector(':scope > [data-qg-refresh]'));
    let ok = false;
    try {
      const res = await fetch(`${API_URL}/api/snapshot${force ? '?force=1' : ''}`, { cache: 'no-store' });
      if (res.ok) {
        snapshot = await res.json();
        ok = true;
      }
    } catch {}
    const finish = () => {
      if (window.__QG_INLINE_MOUNTED__ !== VERSION) return;
      refreshing = false;
      if (manual && ok) {
        refreshDone = true;
        doneTimer = setTimeout(() => {
          doneTimer = null;
          if (window.__QG_INLINE_MOUNTED__ !== VERSION) return;
          refreshDone = false;
          const p = document.getElementById('qg-pill-v2');
          if (p) syncRefreshButton(p.querySelector(':scope > [data-qg-refresh]'));
        }, 750);
      }
      renderPill();
    };
    const remain = minSpinEnd - Date.now();
    if (remain > 0) {
      renderPill();
      spinTimer = setTimeout(() => {
        spinTimer = null;
        finish();
      }, remain);
    } else {
      finish();
    }
  }

  injectStyles();
  mountPill();
  fetchSnapshot(true);

  let moTimer = null;
  const observer = new MutationObserver(() => {
    if (window.__QG_INLINE_MOUNTED__ !== VERSION) return;
    if (moTimer) return;
    moTimer = setTimeout(() => {
      moTimer = null;
      mountPill();
    }, 350);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  const t1 = setInterval(() => {
    if (window.__QG_INLINE_MOUNTED__ !== VERSION) return;
    injectStyles();
    mountPill();
  }, 4000);
  const t2 = setInterval(() => {
    if (window.__QG_INLINE_MOUNTED__ !== VERSION) return;
    fetchSnapshot(false);
  }, 30000);
  const t3 = setInterval(() => {
    if (window.__QG_INLINE_MOUNTED__ !== VERSION) return;
    renderPill();
  }, 15000);

  const onResize = () => { scheduleRender(); };
  window.addEventListener('resize', onResize);

  window.__QG_CLEANUP__ = () => {
    observer.disconnect();
    if (resizeObserver) resizeObserver.disconnect();
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    clearInterval(t1);
    clearInterval(t2);
    clearInterval(t3);
    clearTimeout(moTimer);
    clearTimeout(doneTimer);
    clearTimeout(spinTimer);
    window.removeEventListener('resize', onResize);
  };

  return 'mounted';
})();
