import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { AgentPool } from './agents.js';
import { prepareLetterHeading, paintLetterHeading } from './letterPainter.js';

gsap.registerPlugin(ScrollTrigger);

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isFilmMode = new URLSearchParams(window.location.search).has('film');

const SCRAMBLE_CHARS = '01ABCDEF#▒▓░';

// Interactive "From sketch. To live." slider
function initCompareSlider() {
  const range = document.getElementById('compare-range');
  const sketchLayer = document.getElementById('compare-sketch-layer');
  const divider = document.getElementById('compare-divider');
  if (!range || !sketchLayer || !divider) return;

  const update = (val) => {
    const pct = Math.max(0, Math.min(100, Number(val)));
    sketchLayer.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    divider.style.left = `${pct}%`;
  };
  range.addEventListener('input', (e) => update(e.target.value));
  update(50);
}

initCompareSlider();

if (prefersReducedMotion) {
  document.documentElement.classList.add('reduced-motion');
} else {
  initCodeRain();
  initBuildExperience();
}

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
  let rafId = null;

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

  function draw(now) {
    rafId = requestAnimationFrame(draw);
    if (!heroVisible || !tabVisible) return;
    // Cap strictly at 30 FPS (~33.3ms per frame)
    if (now - lastFrame < 33.3) return;
    lastFrame = now;

    ctx.fillStyle = 'rgba(7, 13, 11, 0.12)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.font = `${fontSize}px "JetBrains Mono", monospace`;
    for (let i = 0; i < cols; i++) {
      const ch = chars[(Math.random() * chars.length) | 0];
      const isGold = i % 5 === 0;
      ctx.fillStyle = isGold ? 'rgba(226, 178, 76, 0.16)' : 'rgba(20, 160, 106, 0.20)';
      ctx.fillText(ch, i * 24 + 8, drops[i] * fontSize);
      if (drops[i] * fontSize > canvas.height && Math.random() > 0.96) {
        drops[i] = 0;
      }
      drops[i] += 0.35;
    }
  }
  rafId = requestAnimationFrame(draw);
  void rafId;
}

function decodeTextElement(el, durationMs = 300) {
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

function initBuildExperience() {
  const lenis = new Lenis({
    duration: 1.15,
    smoothWheel: true,
  });

  lenis.on('scroll', ScrollTrigger.update);
  function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);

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
  let runId = 0;
  const triggers = [];

  const agentPool = new AgentPool(agentStage, (active) => {
    if (hudAgents) {
      hudAgents.textContent = `${active} ${active === 1 ? 'agent' : 'agents'} building`;
    }
    if (hudState) {
      if (doneLayers >= totalLayers && totalLayers > 0) {
        hudState.textContent = 'COMPILED';
      } else if (active > 0) {
        hudState.textContent = 'BUILDING';
      } else {
        hudState.textContent = 'WAITING';
      }
    }
  });

  function flashCompiled() {
    if (!hudState) return;
    const prev = hudState.textContent;
    hudState.textContent = 'compiled ✓';
    hudState.classList.add('is-compiled');
    setTimeout(() => {
      hudState.classList.remove('is-compiled');
      if (doneLayers >= totalLayers && totalLayers > 0) {
        hudState.textContent = 'COMPILED';
      } else {
        hudState.textContent = agentPool.getActiveCount() > 0 ? 'BUILDING' : prev;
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

  async function buildBand(el, agentIdx = null, duration = 0.36) {
    const agent = agentPool.acquire(agentIdx);
    const rect = el.getBoundingClientRect();
    const midY = rect.top + rect.height * 0.55;
    const scanFx = createScanLineFx(agentStage, agent.color);

    await agentPool.flyIn(agent, rect.left, midY, 0.14 / speedMultiplier);

    // Keep element clipped BEFORE making it visible so nothing flashes
    el.style.visibility = 'visible';

    // Decode text lines inside this band while cursor sweeps across
    if (el.matches('.eyebrow, .section-sub, .polaroid-caption')) {
      decodeTextElement(el, 280 / speedMultiplier);
    } else {
      const desc = el.querySelector('.project-desc, .built-live-copy');
      if (desc) decodeTextElement(desc, 320 / speedMultiplier);
    }

    // Animate any stat number inside this band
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
          agentPool.moveBrush(agent, bx, by);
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
    const polaroid = document.getElementById('hero-polaroid');
    const sketch = document.getElementById('portrait-sketch');
    const color = document.getElementById('portrait-color');
    if (!polaroid || !sketch || !color) return;

    await new Promise((resolve) => {
      gsap.to(polaroid, {
        opacity: 1,
        y: 0,
        rotation: -2.5,
        duration: 0.4 / speedMultiplier,
        ease: 'back.out(1.4)',
        onComplete: resolve,
      });
    });
    if (runId !== myRunId) return;

    const a1 = agentPool.acquire(1);
    const fx1 = createScanLineFx(agentStage, a1.color);
    const r1 = sketch.getBoundingClientRect();
    await agentPool.flyIn(a1, r1.left, r1.top + r1.height * 0.45, 0.14 / speedMultiplier);
    sketch.style.visibility = 'visible';

    await new Promise((resolve) => {
      const proxy = { p: 0 };
      gsap.to(proxy, {
        p: 1,
        duration: 0.5 / speedMultiplier,
        ease: 'power1.inOut',
        onUpdate: () => {
          const cur = sketch.getBoundingClientRect();
          sketch.style.clipPath = `inset(0 ${(100 * (1 - proxy.p)).toFixed(2)}% 0 0)`;
          const bx = cur.left + cur.width * proxy.p;
          const by = cur.top + cur.height * (0.35 + 0.25 * Math.sin(proxy.p * Math.PI * 3));
          agentPool.moveBrush(a1, bx, by);
          fx1.update(bx, cur.top, cur.height, proxy.p < 0.98);
        },
        onComplete: () => {
          sketch.style.clipPath = 'inset(0 0% 0 0)';
          fx1.destroy();
          resolve();
        },
      });
    });
    await agentPool.parkOffscreen(a1, 0.14 / speedMultiplier);
    markLayerDone();
    if (runId !== myRunId) return;

    const a2 = agentPool.acquire(2);
    const fx2 = createScanLineFx(agentStage, a2.color);
    const r2 = color.getBoundingClientRect();
    await agentPool.flyIn(a2, r2.left, r2.top + r2.height * 0.5, 0.14 / speedMultiplier);
    color.style.visibility = 'visible';

    await new Promise((resolve) => {
      const proxy = { p: 0 };
      gsap.to(proxy, {
        p: 1,
        duration: 0.58 / speedMultiplier,
        ease: 'power1.inOut',
        onUpdate: () => {
          const cur = color.getBoundingClientRect();
          color.style.clipPath = `inset(0 ${(100 * (1 - proxy.p)).toFixed(2)}% 0 0)`;
          const bx = cur.left + cur.width * proxy.p;
          const by = cur.top + cur.height * (0.45 + 0.22 * Math.cos(proxy.p * Math.PI * 3));
          agentPool.moveBrush(a2, bx, by);
          fx2.update(bx, cur.top, cur.height, proxy.p < 0.98);
        },
        onComplete: () => {
          color.style.clipPath = 'inset(0 0% 0 0)';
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

    while (triggers.length) {
      triggers.pop().kill();
    }
    if (finalDock) finalDock.innerHTML = '';

    await document.fonts.ready;
    if (runId !== myRunId) return;

    const letterHeadings = Array.from(document.querySelectorAll('[data-paint="letters"]'));
    const preparedMap = new Map();
    for (const h of letterHeadings) {
      preparedMap.set(h, prepareLetterHeading(h));
    }

    const allBands = Array.from(document.querySelectorAll('[data-paint="band"]'));
    allBands.forEach(setBandHidden);
    document.querySelectorAll('.build-ok-tag').forEach((t) => t.classList.remove('is-visible'));

    const projectsBg = document.querySelector('.projects-bg');
    if (projectsBg) setBandHidden(projectsBg);

    const polaroid = document.getElementById('hero-polaroid');
    const sketch = document.getElementById('portrait-sketch');
    const color = document.getElementById('portrait-color');
    if (polaroid) gsap.set(polaroid, { opacity: 0, y: -28, rotation: -6 });
    if (sketch) setBandHidden(sketch);
    if (color) setBandHidden(color);

    totalLayers =
      allBands.length +
      (projectsBg ? 1 : 0) +
      (sketch ? 2 : 0) +
      letterHeadings.reduce((acc, h) => acc + preparedMap.get(h).letterItems.length, 0);
    doneLayers = 0;
    updateProgress();

    const heroSection = document.getElementById('hero');
    const navBands = Array.from(document.querySelectorAll('.topbar [data-paint="band"]'));
    const heroHeadings = Array.from(heroSection.querySelectorAll('[data-paint="letters"]'));
    const heroBands = Array.from(heroSection.querySelectorAll('[data-paint="band"]'));

    Promise.all([
      ...navBands.map((b, i) => buildBand(b, i % 5, 0.3)),
      ...heroHeadings.map((h) =>
        paintLetterHeading(preparedMap.get(h), agentPool, {
          brushCount: Number(h.dataset.brushes) || 2,
          speedMultiplier,
          quick: false,
          onLayerDone: markLayerDone,
          onCompiled: flashCompiled,
        })
      ),
      buildPortrait(myRunId),
      (async () => {
        for (let i = 0; i < heroBands.length; i++) {
          if (runId !== myRunId) return;
          await buildBand(heroBands[i], (i + 1) % 5, 0.32);
        }
      })(),
    ]);

    const sections = ['projects', 'sketch', 'journey', 'contact'];
    sections.forEach((secName) => {
      const sec = document.querySelector(`[data-section="${secName}"]`);
      if (!sec) return;
      let started = false;

      const st = ScrollTrigger.create({
        trigger: sec,
        start: 'top 80%',
        onEnter: async () => {
          if (started || runId !== myRunId) return;
          started = true;

          if (secName === 'projects' && projectsBg) {
            await buildBand(projectsBg, 2, 0.48);
            if (runId !== myRunId) return;
          }

          const secHeadings = Array.from(sec.querySelectorAll('[data-paint="letters"]'));
          const secBands = Array.from(sec.querySelectorAll('[data-paint="band"]'));

          await Promise.all([
            ...secHeadings.map((h) =>
              paintLetterHeading(preparedMap.get(h), agentPool, {
                brushCount: Number(h.dataset.brushes) || 3,
                speedMultiplier,
                quick: true,
                onLayerDone: markLayerDone,
                onCompiled: flashCompiled,
              })
            ),
            (async () => {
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

  setupAndRun();
}
