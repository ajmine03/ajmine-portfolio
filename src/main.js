import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { AgentPool } from './agents.js';
import { prepareLetterHeading, buildLetterHeading } from './letterBuilder.js';
import githubStats from './github.json';

gsap.registerPlugin(ScrollTrigger);

// Hydrate hero stats from build-time GitHub JSON with safe fallbacks
function hydrateGithubStats() {
  const publicRepos = Number(githubStats?.publicRepos) > 0 ? Number(githubStats.publicRepos) : 30;
  const mergedPrs = Number(githubStats?.mergedPrs) >= 0 ? Number(githubStats.mergedPrs) : 14;
  const reposEl = document.getElementById('stat-public-repos');
  const prsEl = document.getElementById('stat-merged-prs');
  if (reposEl) {
    reposEl.setAttribute('data-count-to', String(publicRepos));
    reposEl.textContent = String(publicRepos);
  }
  if (prsEl) {
    prsEl.setAttribute('data-count-to', String(mergedPrs));
    prsEl.textContent = String(mergedPrs);
  }
}
hydrateGithubStats();

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isPhone = window.innerWidth <= 600 || window.matchMedia('(pointer: coarse)').matches;
const isFilmMode = new URLSearchParams(window.location.search).has('film');
const SCRAMBLE_CHARS = '01ABCDEF#▒▓░';

// Mobile dropdown navigation menu
function initMobileMenu() {
  const btn = document.getElementById('mobile-menu-btn');
  const menu = document.getElementById('mobile-menu');
  if (!btn || !menu) return;

  const setOpen = (open) => {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  };

  btn.addEventListener('click', () => setOpen(menu.hidden));
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) setOpen(false);
  });
}

// Live UTC+6 clock in top status bar
function initClock() {
  const el = document.getElementById('status-clock');
  if (!el) return;
  const update = () => {
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const dhaka = new Date(utcMs + 6 * 3600000);
    const pad = (n) => String(n).padStart(2, '0');
    el.textContent = `UTC+6 ${pad(dhaka.getHours())}:${pad(dhaka.getMinutes())}:${pad(dhaka.getSeconds())}`;
  };
  update();
  setInterval(update, 1000);
}

// Interactive "From prompt. To live." slider
function initCompareSlider() {
  const range = document.getElementById('compare-range');
  const scanLayer = document.getElementById('compare-scan-layer');
  const divider = document.getElementById('compare-divider');
  if (!range || !scanLayer || !divider) return;

  const update = (val) => {
    const pct = Math.max(0, Math.min(100, Number(val)));
    scanLayer.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    divider.style.left = `${pct}%`;
  };
  range.addEventListener('input', (e) => update(e.target.value));
  update(50);
}

// Typing cycle under Hero role label
function initTypingLine() {
  const el = document.getElementById('typing-text');
  if (!el || prefersReducedMotion) return;
  const roles = ['CTF player', 'AI agent builder', 'embedded & IoT', 'open-source tools'];
  let idx = 0;
  let pos = roles[0].length;
  let deleting = true;

  setInterval(() => {
    const word = roles[idx];
    if (deleting) {
      pos--;
      if (pos <= 0) {
        deleting = false;
        idx = (idx + 1) % roles.length;
      }
    } else {
      pos++;
      if (pos >= word.length) {
        deleting = true;
      }
    }
    el.textContent = roles[idx].slice(0, Math.max(0, pos));
  }, 115);
}

// Boot sequence overlay (1.5s max, skippable, once per session)
function runBootSequence() {
  const overlay = document.getElementById('boot-overlay');
  const linesEl = document.getElementById('boot-lines');
  if (!overlay || !linesEl || prefersReducedMotion) {
    if (overlay) overlay.remove();
    return Promise.resolve();
  }

  let alreadyBooted = false;
  try {
    alreadyBooted = sessionStorage.getItem('ajmine_booted') === '1';
  } catch {
    alreadyBooted = false;
  }

  if (alreadyBooted) {
    overlay.remove();
    return Promise.resolve();
  }

  try {
    sessionStorage.setItem('ajmine_booted', '1');
  } catch {
    // ignore storage errors
  }

  const lines = [
    '> init agents ... <span class="boot-line-ok">ok</span>',
    '> loading portfolio.tsx ... <span class="boot-line-ok">ok</span>',
    '> auth: ajmine03 ... <span class="boot-line-ok">granted</span>',
    '> status: bcs_ctf_2026 rank #87 ... <span class="boot-line-ok">verified</span>',
    '> starting build stream ...',
  ];

  return new Promise((resolve) => {
    let finished = false;
    const timers = [];

    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach((t) => clearTimeout(t));
      window.removeEventListener('keydown', finish);
      overlay.removeEventListener('click', finish);
      overlay.classList.add('is-hidden');
      setTimeout(() => {
        overlay.remove();
        resolve();
      }, 280);
    };

    window.addEventListener('keydown', finish, { once: true });
    overlay.addEventListener('click', finish, { once: true });

    lines.forEach((html, i) => {
      timers.push(
        setTimeout(() => {
          const row = document.createElement('div');
          row.innerHTML = html;
          linesEl.appendChild(row);
        }, i * 210)
      );
    });

    timers.push(setTimeout(finish, isPhone ? 980 : 1450));
  });
}

// Show short toast message
function showToast(text, duration = 2600) {
  const el = document.getElementById('toast-msg');
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    el.hidden = true;
  }, duration);
}

// Command Palette (Ctrl/Cmd + K)
function initCommandPalette(scrollToTarget, replayFn) {
  const palette = document.getElementById('cmd-palette');
  const input = document.getElementById('cmd-input');
  const list = document.getElementById('cmd-list');
  const trigger = document.getElementById('palette-trigger');
  if (!palette || !input || !list) return;

  const commands = [
    { label: 'go projects', hint: '#projects', run: () => scrollToTarget('#projects') },
    { label: 'go pipeline', hint: '#pipeline', run: () => scrollToTarget('#pipeline') },
    { label: 'go journey', hint: '#journey', run: () => scrollToTarget('#journey') },
    { label: 'go contact', hint: '#contact', run: () => scrollToTarget('#contact') },
    { label: 'replay build', hint: '↻', run: () => replayFn && replayFn() },
    { label: 'open github', hint: '↗', run: () => window.open('https://github.com/ajmine03', '_blank', 'noreferrer') },
    { label: 'open tryhackme', hint: '↗', run: () => window.open('https://tryhackme.com/p/ajmin3', '_blank', 'noreferrer') },
  ];

  let activeIdx = 0;
  let filtered = [...commands];

  const render = () => {
    const q = input.value.trim().toLowerCase();
    filtered = commands.filter((c) => c.label.includes(q));
    activeIdx = Math.min(activeIdx, Math.max(0, filtered.length - 1));
    list.innerHTML = '';
    filtered.forEach((cmd, i) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cmd-item${i === activeIdx ? ' is-active' : ''}`;
      btn.innerHTML = `<span>${cmd.label}</span><span>${cmd.hint}</span>`;
      btn.addEventListener('click', () => {
        close();
        cmd.run();
      });
      li.appendChild(btn);
      list.appendChild(li);
    });
  };

  const open = () => {
    palette.hidden = false;
    input.value = '';
    activeIdx = 0;
    render();
    setTimeout(() => input.focus(), 10);
  };

  const close = () => {
    palette.hidden = true;
  };

  if (trigger) trigger.addEventListener('click', open);
  palette.querySelectorAll('[data-close-palette]').forEach((el) => el.addEventListener('click', close));

  input.addEventListener('input', () => {
    activeIdx = 0;
    render();
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % Math.max(1, filtered.length);
      render();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length);
      render();
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      const run = filtered[activeIdx].run;
      close();
      run();
    } else if (e.key === 'Escape') {
      close();
    }
  });

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (palette.hidden) open();
      else close();
    } else if (e.key === 'Escape' && !palette.hidden) {
      close();
    }
  });
}

// Easter egg: typing "sudo hire ajmine" anywhere outside an input
function initEasterEgg(scrollToTarget) {
  const phrase = 'sudo hire ajmine';
  let buffer = '';
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key.length === 1) {
      buffer = (buffer + e.key.toLowerCase()).slice(-phrase.length);
      if (buffer === phrase) {
        buffer = '';
        showToast('permission granted ✓ → contact');
        scrollToTarget('#contact');
      }
    }
  });
}

// Hero background code rain (capped at 30 FPS, pauses when hidden/offscreen)
function initCodeRain() {
  const canvas = document.getElementById('code-rain');
  const hero = document.getElementById('hero');
  if (!canvas || !hero) return;

  const ctx = canvas.getContext('2d');
  const chars = '0123456789ABCDEF';
  const fontSize = 13;
  let cols = 0;
  let drops = [];
  let heroVisible = true;
  let tabVisible = !document.hidden;
  let lastFrame = 0;

  function resize() {
    const r = hero.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width));
    const h = Math.max(1, Math.floor(r.height));
    canvas.width = w;
    canvas.height = h;
    cols = Math.max(1, Math.floor(w / 24));
    drops = Array.from({ length: cols }, () => Math.random() * (h / fontSize));
  }

  resize();
  window.addEventListener('resize', resize);

  const io = new IntersectionObserver(
    (entries) => {
      heroVisible = entries.some((e) => e.isIntersecting);
    },
    { threshold: 0.05 }
  );
  io.observe(hero);

  document.addEventListener('visibilitychange', () => {
    tabVisible = !document.hidden;
  });

  function step(now) {
    requestAnimationFrame(step);
    if (!heroVisible || !tabVisible) return;
    if (now - lastFrame < 33.3) return;
    lastFrame = now;

    ctx.fillStyle = 'rgba(7, 13, 11, 0.12)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.font = `${fontSize}px "JetBrains Mono", monospace`;
    for (let i = 0; i < cols; i++) {
      const ch = chars[(Math.random() * chars.length) | 0];
      ctx.fillStyle = i % 5 === 0 ? 'rgba(226, 178, 76, 0.16)' : 'rgba(20, 160, 106, 0.20)';
      ctx.fillText(ch, i * 24 + 8, drops[i] * fontSize);
      if (drops[i] * fontSize > canvas.height && Math.random() > 0.96) {
        drops[i] = 0;
      }
      drops[i] += 0.35;
    }
  }
  requestAnimationFrame(step);
}

function decodeTextElement(el, durationMs = 280) {
  if (!el || el.children.length > 0) return;
  const realText = el.dataset.realText || el.textContent;
  el.dataset.realText = realText;
  if (!realText || realText.trim().length < 2) return;

  el.setAttribute('aria-label', realText);
  const start = performance.now();
  const len = realText.length;

  function tick(now) {
    const progress = Math.min(1, (now - start) / durationMs);
    const settled = Math.floor(progress * len);
    let out = '';
    for (let i = 0; i < len; i++) {
      const ch = realText[i];
      if (i < settled || ch === ' ' || ch === '\n') {
        out += ch;
      } else if (i < settled + 6) {
        out += SCRAMBLE_CHARS[(Math.random() * SCRAMBLE_CHARS.length) | 0];
      } else {
        out += ch;
      }
    }
    el.textContent = out;
    if (progress < 1) {
      requestAnimationFrame(tick);
    } else {
      el.textContent = realText;
      el.removeAttribute('aria-label');
    }
  }
  requestAnimationFrame(tick);
}

function createScanLineFx(stageEl, color) {
  const line = document.createElement('span');
  line.className = 'scan-line-fx';
  line.style.background = `linear-gradient(180deg, #E2B24C, ${color})`;
  line.style.opacity = '0';
  stageEl.appendChild(line);

  const pixels = Array.from({ length: 3 }, () => {
    const px = document.createElement('span');
    px.className = 'scan-glitch-px';
    px.style.background = Math.random() > 0.45 ? color : '#E2B24C';
    px.style.opacity = '0';
    stageEl.appendChild(px);
    return px;
  });

  return {
    update(x, top, height, active) {
      line.style.height = `${Math.max(10, Math.min(height, 260))}px`;
      gsap.set(line, { x, y: top, opacity: active ? 0.9 : 0 });
      pixels.forEach((px, i) => {
        const ox = x - 8 - i * 9 - Math.random() * 6;
        const oy = top + height * (0.2 + ((i * 0.31 + Math.random() * 0.2) % 0.65));
        gsap.set(px, {
          x: ox,
          y: oy,
          opacity: active && Math.random() > 0.25 ? 0.85 : 0,
        });
      });
    },
    destroy() {
      line.remove();
      pixels.forEach((px) => px.remove());
    },
  };
}

// Phone-only project accordion (one row open at a time; desktop unchanged)
function initPhoneProjectAccordion() {
  const cards = Array.from(document.querySelectorAll('.project-card'));
  if (!cards.length) return;

  cards.forEach((card) => {
    const toggleOrOpen = (e) => {
      if (window.innerWidth > 600) return;
      const rect = card.getBoundingClientRect();
      const clickX = e.clientX || 0;
      const isArrowTap = !card.classList.contains('is-open') && e.type === 'click' && clickX > rect.right - 46;
      const isOpenBtn = e.target && e.target.closest && e.target.closest('.mobile-open-repo');

      if (isArrowTap || isOpenBtn) {
        return; // allow normal anchor navigation to GitHub repo
      }
      e.preventDefault();
      const willOpen = !card.classList.contains('is-open');
      cards.forEach((c) => {
        c.classList.remove('is-open');
        c.setAttribute('aria-expanded', 'false');
      });
      if (willOpen) {
        card.classList.add('is-open');
        card.setAttribute('aria-expanded', 'true');
      }
    };

    card.addEventListener('click', toggleOrOpen);
    card.addEventListener('keydown', (e) => {
      if (window.innerWidth > 600) return;
      if (e.key === 'Enter' || e.key === ' ') {
        toggleOrOpen(e);
      }
    });
  });

  // Add phone-only "Open repo ↗" CTA inside each card (hidden on desktop)
  cards.forEach((card) => {
    if (!card.querySelector('.mobile-open-repo')) {
      const btn = document.createElement('span');
      btn.className = 'mobile-open-repo';
      btn.textContent = 'Open repo ↗';
      card.appendChild(btn);
    }
    if (window.innerWidth <= 600) {
      card.setAttribute('aria-expanded', 'false');
    }
  });
}

initClock();
initCompareSlider();
initTypingLine();
initMobileMenu();
initPhoneProjectAccordion();

if (prefersReducedMotion) {
  document.documentElement.classList.add('reduced-motion');
  const overlay = document.getElementById('boot-overlay');
  if (overlay) overlay.remove();
  const scrollInstant = (sel) => {
    const t = document.querySelector(sel);
    if (t) t.scrollIntoView();
  };
  initCommandPalette(scrollInstant, null);
  initEasterEgg(scrollInstant);
} else {
  if (!isPhone) initCodeRain();
  initBuildExperience();
}

function initBuildExperience() {
  const lenis = new Lenis({
    duration: 1.15,
    smoothWheel: true,
    syncTouch: false,
  });

  lenis.on('scroll', ScrollTrigger.update);
  function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);

  const scrollToTarget = (sel) => {
    const target = document.querySelector(sel);
    if (target) lenis.scrollTo(target);
  };

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const targetId = anchor.getAttribute('href');
      if (!targetId || targetId === '#') return;
      const target = document.querySelector(targetId);
      if (target) {
        e.preventDefault();
        lenis.scrollTo(target);
      }
    });
  });

  const hudAgents = document.getElementById('hud-agents');
  const hudLayers = document.getElementById('hud-layers');
  const hudBarFill = document.getElementById('hud-bar-fill');
  const hudState = document.getElementById('hud-state');
  const hudSpeedBtn = document.getElementById('hud-speed');
  const hudReplayBtn = document.getElementById('hud-replay');
  const replayCardBtn = document.getElementById('replay-card-btn');
  const agentStage = document.getElementById('agent-stage');
  const finalDock = document.getElementById('final-agent-dock');

  let speedMultiplier = 1;
  let totalLayers = 0;
  let doneLayers = 0;
  let firstAgentMoved = false;
  let runId = 0;
  const triggers = [];

  const agentPool = new AgentPool(agentStage, (active) => {
    if (active > 0) firstAgentMoved = true;
    if (hudAgents) {
      hudAgents.textContent = `${active} ${active === 1 ? 'agent' : 'agents'} building`;
    }
    if (hudState) {
      if (doneLayers >= totalLayers && totalLayers > 0) {
        hudState.textContent = 'COMPILED';
      } else if (!firstAgentMoved) {
        hudState.textContent = 'BOOTING';
      } else if (active > 0) {
        hudState.textContent = 'BUILDING';
      } else {
        hudState.textContent = 'WAITING';
      }
    }
  });

  function flashCompiled() {
    if (!hudState) return;
    hudState.textContent = 'compiled ✓';
    hudState.classList.add('is-compiled');
    setTimeout(() => {
      hudState.classList.remove('is-compiled');
      if (doneLayers >= totalLayers && totalLayers > 0) {
        hudState.textContent = 'COMPILED';
      } else {
        hudState.textContent = agentPool.getActiveCount() > 0 ? 'BUILDING' : 'WAITING';
      }
    }, 650);
  }

  function updateProgress() {
    if (hudLayers) {
      hudLayers.textContent = `${doneLayers} / ${totalLayers} layers`;
    }
    if (hudBarFill && totalLayers > 0) {
      const pct = Math.min(100, Math.round((doneLayers / totalLayers) * 100));
      hudBarFill.style.width = `${pct}%`;
    }
    if (hudState && doneLayers >= totalLayers && totalLayers > 0) {
      hudState.textContent = 'COMPILED';
    }
  }

  function markLayerDone() {
    doneLayers++;
    updateProgress();
  }

  function setBandHidden(el) {
    gsap.set(el, {
      clipPath: 'inset(0 100% 0 0)',
      visibility: 'hidden',
    });
  }

  async function quickRevealBand(el, duration = 0.42) {
    el.style.visibility = 'visible';
    const countEl = el.querySelector('[data-count-to]');
    if (countEl) {
      const targetVal = Number(countEl.getAttribute('data-count-to')) || 0;
      const counter = { v: 0 };
      gsap.to(counter, {
        v: targetVal,
        duration: duration / speedMultiplier,
        ease: 'power1.out',
        onUpdate: () => {
          countEl.textContent = String(Math.round(counter.v));
        },
      });
    }
    await new Promise((resolve) => {
      gsap.to(el, {
        clipPath: 'inset(0 0% 0 0)',
        duration: duration / speedMultiplier,
        ease: 'power2.out',
        onComplete: resolve,
      });
    });
    const buildOk = el.querySelector('.build-ok-tag');
    if (buildOk) buildOk.classList.add('is-visible');
    markLayerDone();
  }

  function revealHeadingInstant(prepared) {
    prepared.letterItems.forEach((item) => {
      item.strokeEls.forEach((s) => {
        s.path.style.strokeDashoffset = '0';
        s.wirePath.style.strokeDashoffset = '0';
      });
      gsap.to(item.cleanText, { attr: { opacity: 1 }, duration: 0.3, ease: 'power1.out' });
      gsap.to(item.wireGroup, { opacity: 0, duration: 0.2 });
      markLayerDone();
    });
  }

  function armSafetyNet(rootEl, myRunId) {
    setTimeout(() => {
      if (runId !== myRunId || !rootEl) return;
      rootEl.querySelectorAll('[data-build="band"], .projects-bg, #portrait-scan, #portrait-color').forEach((el) => {
        el.style.visibility = 'visible';
        el.style.clipPath = 'inset(0 0% 0 0)';
      });
      rootEl.querySelectorAll('.build-ok-tag').forEach((t) => t.classList.add('is-visible'));
      rootEl.querySelectorAll('.letter-svg-overlay text[opacity="0"]').forEach((t) => t.setAttribute('opacity', '1'));
      rootEl.querySelectorAll('.letter-wireframe').forEach((g) => (g.style.opacity = '0'));
      const card = rootEl.querySelector('#hero-portrait-card');
      if (card) gsap.set(card, { opacity: 1, y: 0 });
      if (doneLayers < totalLayers && rootEl.dataset?.section === 'contact') {
        doneLayers = totalLayers;
        updateProgress();
      }
    }, 4000);
  }

  async function buildBand(el, agentIdx = null, duration = 0.36) {
    if (isPhone) {
      await quickRevealBand(el, 0.44);
      return;
    }
    const agent = agentPool.acquire(agentIdx);
    const rect = el.getBoundingClientRect();
    const midY = rect.top + rect.height * 0.55;
    const scanFx = createScanLineFx(agentStage, agent.color);

    await agentPool.flyIn(agent, rect.left, midY, 0.14 / speedMultiplier);

    el.style.visibility = 'visible';

    if (el.matches('.eyebrow, .section-sub, .portrait-caption')) {
      decodeTextElement(el, 280 / speedMultiplier);
    } else {
      const desc = el.querySelector('.project-desc, .built-live-copy');
      if (desc) decodeTextElement(desc, 300 / speedMultiplier);
    }

    const countEl = el.querySelector('[data-count-to]');
    if (countEl) {
      const targetVal = Number(countEl.getAttribute('data-count-to')) || 0;
      const counter = { v: 0 };
      gsap.to(counter, {
        v: targetVal,
        duration: duration / speedMultiplier,
        ease: 'power1.out',
        onUpdate: () => {
          countEl.textContent = String(Math.round(counter.v));
        },
      });
    }

    await new Promise((resolve) => {
      const proxy = { p: 0 };
      gsap.to(proxy, {
        p: 1,
        duration: duration / speedMultiplier,
        ease: 'power1.inOut',
        onUpdate: () => {
          const cur = el.getBoundingClientRect();
          const rightClip = Math.max(0, 100 * (1 - proxy.p));
          el.style.clipPath = `inset(0 ${rightClip.toFixed(2)}% 0 0)`;
          const bx = cur.left + cur.width * proxy.p;
          const by = cur.top + cur.height * 0.55 + Math.sin(proxy.p * Math.PI * 2) * 5;
          agentPool.moveAgent(agent, bx, by);
          scanFx.update(bx, cur.top, cur.height, proxy.p < 0.98);
        },
        onComplete: () => {
          el.style.clipPath = 'inset(0 0% 0 0)';
          scanFx.destroy();
          resolve();
        },
      });
    });

    await agentPool.parkOffscreen(agent, 0.16 / speedMultiplier);
    const buildOk = el.querySelector('.build-ok-tag');
    if (buildOk) buildOk.classList.add('is-visible');
    markLayerDone();
  }

  async function buildPortrait(myRunId) {
    const card = document.getElementById('hero-portrait-card');
    const scanImg = document.getElementById('portrait-scan');
    const colorWrap = document.getElementById('portrait-color');
    if (!card || !scanImg || !colorWrap) return;

    await new Promise((resolve) => {
      gsap.to(card, {
        opacity: 1,
        y: 0,
        rotation: -2.5,
        duration: 0.4 / speedMultiplier,
        ease: 'back.out(1.4)',
        onComplete: resolve,
      });
    });
    if (runId !== myRunId) return;

    // 1. Reveal terminal scan portrait
    if (isPhone) {
      scanImg.style.visibility = 'visible';
      await new Promise((resolve) => {
        gsap.to(scanImg, { clipPath: 'inset(0 0% 0 0)', duration: 0.4, ease: 'power2.out', onComplete: resolve });
      });
      markLayerDone();
      if (runId !== myRunId) return;
      colorWrap.style.visibility = 'visible';
      await new Promise((resolve) => {
        gsap.to(colorWrap, { clipPath: 'inset(0 0% 0 0)', duration: 0.45, ease: 'power2.out', onComplete: resolve });
      });
      markLayerDone();
      return;
    }

    const a1 = agentPool.acquire(1);
    const fx1 = createScanLineFx(agentStage, a1.color);
    const r1 = scanImg.getBoundingClientRect();
    await agentPool.flyIn(a1, r1.left, r1.top + r1.height * 0.45, 0.14 / speedMultiplier);
    scanImg.style.visibility = 'visible';

    await new Promise((resolve) => {
      const proxy = { p: 0 };
      gsap.to(proxy, {
        p: 1,
        duration: 0.5 / speedMultiplier,
        ease: 'power1.inOut',
        onUpdate: () => {
          const cur = scanImg.getBoundingClientRect();
          scanImg.style.clipPath = `inset(0 ${(100 * (1 - proxy.p)).toFixed(2)}% 0 0)`;
          const bx = cur.left + cur.width * proxy.p;
          const by = cur.top + cur.height * (0.35 + 0.25 * Math.sin(proxy.p * Math.PI * 3));
          agentPool.moveAgent(a1, bx, by);
          fx1.update(bx, cur.top, cur.height, proxy.p < 0.98);
        },
        onComplete: () => {
          scanImg.style.clipPath = 'inset(0 0% 0 0)';
          fx1.destroy();
          resolve();
        },
      });
    });
    await agentPool.parkOffscreen(a1, 0.14 / speedMultiplier);
    markLayerDone();
    if (runId !== myRunId) return;

    // 2. Resolve rendered colour portrait over scan with glitch sweep
    const a2 = agentPool.acquire(2);
    const fx2 = createScanLineFx(agentStage, a2.color);
    const r2 = colorWrap.getBoundingClientRect();
    await agentPool.flyIn(a2, r2.left, r2.top + r2.height * 0.5, 0.14 / speedMultiplier);
    colorWrap.style.visibility = 'visible';

    await new Promise((resolve) => {
      const proxy = { p: 0 };
      gsap.to(proxy, {
        p: 1,
        duration: 0.58 / speedMultiplier,
        ease: 'power1.inOut',
        onUpdate: () => {
          const cur = colorWrap.getBoundingClientRect();
          colorWrap.style.clipPath = `inset(0 ${(100 * (1 - proxy.p)).toFixed(2)}% 0 0)`;
          const bx = cur.left + cur.width * proxy.p;
          const by = cur.top + cur.height * (0.45 + 0.22 * Math.cos(proxy.p * Math.PI * 3));
          agentPool.moveAgent(a2, bx, by);
          fx2.update(bx, cur.top, cur.height, proxy.p < 0.98);
        },
        onComplete: () => {
          colorWrap.style.clipPath = 'inset(0 0% 0 0)';
          fx2.destroy();
          resolve();
        },
      });
    });
    await agentPool.parkOffscreen(a2, 0.16 / speedMultiplier);
    markLayerDone();
  }

  async function setupAndRun() {
    runId++;
    const myRunId = runId;
    firstAgentMoved = false;

    while (triggers.length) {
      triggers.pop().kill();
    }
    if (finalDock) finalDock.innerHTML = '';

    await document.fonts.ready;
    if (runId !== myRunId) return;

    const letterHeadings = Array.from(document.querySelectorAll('[data-build="letters"]'));
    const preparedMap = new Map();
    for (const h of letterHeadings) {
      preparedMap.set(h, prepareLetterHeading(h));
    }

    const allBands = Array.from(document.querySelectorAll('[data-build="band"]'));
    allBands.forEach(setBandHidden);
    document.querySelectorAll('.build-ok-tag').forEach((t) => t.classList.remove('is-visible'));

    const projectsBg = document.querySelector('.projects-bg');
    if (projectsBg) setBandHidden(projectsBg);

    const card = document.getElementById('hero-portrait-card');
    const scanImg = document.getElementById('portrait-scan');
    const colorWrap = document.getElementById('portrait-color');
    if (card) gsap.set(card, { opacity: 0, y: -28, rotation: -6 });
    if (scanImg) setBandHidden(scanImg);
    if (colorWrap) setBandHidden(colorWrap);

    totalLayers =
      allBands.length +
      (projectsBg ? 1 : 0) +
      (scanImg ? 2 : 0) +
      letterHeadings.reduce((acc, h) => acc + preparedMap.get(h).letterItems.length, 0);
    doneLayers = 0;
    updateProgress();

    const heroSection = document.getElementById('hero');
    const navBands = Array.from(document.querySelectorAll('.topbar [data-build="band"]'));
    const heroHeadings = Array.from(heroSection.querySelectorAll('[data-build="letters"]'));
    const heroBands = Array.from(heroSection.querySelectorAll('[data-build="band"]'));

    armSafetyNet(document.querySelector('.topbar'), myRunId);
    armSafetyNet(heroSection, myRunId);

    Promise.all([
      ...navBands.map((b, i) => buildBand(b, i % 5, 0.3)),
      ...heroHeadings.map((h) => {
        if (isPhone && h.dataset.gradient !== 'hero') {
          revealHeadingInstant(preparedMap.get(h));
          return Promise.resolve();
        }
        return buildLetterHeading(preparedMap.get(h), agentPool, {
          agentCount: isPhone ? 2 : Number(h.dataset.agents) || 2,
          speedMultiplier,
          quick: isPhone,
          onLayerDone: markLayerDone,
          onCompiled: flashCompiled,
        });
      }),
      buildPortrait(myRunId),
      (async () => {
        for (let i = 0; i < heroBands.length; i++) {
          if (runId !== myRunId) return;
          await buildBand(heroBands[i], (i + 1) % 5, 0.32);
        }
      })(),
    ]);

    const sections = ['projects', 'pipeline', 'journey', 'contact'];
    sections.forEach((secName) => {
      const sec = document.querySelector(`[data-section="${secName}"]`);
      if (!sec) return;
      let started = false;

      const st = ScrollTrigger.create({
        trigger: sec,
        start: isPhone ? 'top 92%' : 'top 80%',
        onEnter: async () => {
          if (started || runId !== myRunId) return;
          started = true;
          armSafetyNet(sec, myRunId);

          if (secName === 'projects' && projectsBg) {
            await buildBand(projectsBg, 2, 0.48);
            if (runId !== myRunId) return;
          }

          const secHeadings = Array.from(sec.querySelectorAll('[data-build="letters"]'));
          const secBands = Array.from(sec.querySelectorAll('[data-build="band"]'));

          await Promise.all([
            ...secHeadings.map((h) => {
              if (isPhone && secName !== 'projects') {
                revealHeadingInstant(preparedMap.get(h));
                return Promise.resolve();
              }
              return buildLetterHeading(preparedMap.get(h), agentPool, {
                agentCount: isPhone ? 2 : Number(h.dataset.agents) || 3,
                speedMultiplier,
                quick: true,
                onLayerDone: markLayerDone,
                onCompiled: flashCompiled,
              });
            }),
            isPhone
              ? Promise.all(secBands.map((b) => quickRevealBand(b, 0.42)))
              : (async () => {
                  for (let i = 0; i < secBands.length; i++) {
                    if (runId !== myRunId) return;
                    await buildBand(secBands[i], i % 5, 0.32);
                  }
                })(),
          ]);

          if (secName === 'contact' && runId === myRunId) {
            agentPool.convergeToDock(finalDock);
          }
        },
      });
      triggers.push(st);
    });

    ScrollTrigger.refresh();

    if (isFilmMode) {
      setTimeout(() => {
        if (runId !== myRunId) return;
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        lenis.scrollTo(maxScroll, {
          duration: 14 / speedMultiplier,
          easing: (t) => t,
        });
      }, 1600 / speedMultiplier);
    }
  }

  if (hudSpeedBtn) {
    hudSpeedBtn.addEventListener('click', () => {
      speedMultiplier = speedMultiplier === 1 ? 2 : 1;
      hudSpeedBtn.textContent = `${speedMultiplier}x`;
    });
  }

  function replayAll() {
    lenis.scrollTo(0, { immediate: true });
    setupAndRun();
  }

  if (hudReplayBtn) hudReplayBtn.addEventListener('click', replayAll);
  if (replayCardBtn) replayCardBtn.addEventListener('click', replayAll);

  initCommandPalette(scrollToTarget, replayAll);
  initEasterEgg(scrollToTarget);

  runBootSequence().then(() => setupAndRun());
}
