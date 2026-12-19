import gsap from 'gsap';

// Swappable inline SVG logo glyphs (single constant per agent)
export const LOGO_CLAUDE = `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="8" y1="2" x2="8" y2="14"/><line x1="2" y1="8" x2="14" y2="8"/><line x1="3.8" y1="3.8" x2="12.2" y2="12.2"/><line x1="12.2" y1="3.8" x2="3.8" y2="12.2"/></svg>`;
export const LOGO_GEMINI = `<svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor"><path d="M8 1C8.8 5.2 10.8 7.2 15 8C10.8 8.8 8.8 10.8 8 15C7.2 10.8 5.2 8.8 1 8C5.2 7.2 7.2 5.2 8 1Z"/></svg>`;
export const LOGO_ANTIGRAVITY = `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><polygon points="8,2 14,13 8,10 2,13"/><circle cx="8" cy="7" r="1.2" fill="currentColor" stroke="none"/></svg>`;
export const LOGO_CODEX = `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="5,4 1.5,8 5,12"/><polyline points="11,4 14.5,8 11,12"/><line x1="9" y1="3" x2="7" y2="13"/></svg>`;
export const LOGO_COPILOT = `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="5" width="12" height="7" rx="3.5"/><circle cx="6" cy="8.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="10" cy="8.5" r="1.1" fill="currentColor" stroke="none"/></svg>`;

export const AGENTS = [
  { name: 'Claude', color: '#E2B24C', glyph: LOGO_CLAUDE },       // gold
  { name: 'Gemini', color: '#3DDC97', glyph: LOGO_GEMINI },       // light emerald
  { name: 'Antigravity', color: '#14A06A', glyph: LOGO_ANTIGRAVITY }, // emerald
  { name: 'Codex', color: '#B3121B', glyph: LOGO_CODEX },         // crimson
  { name: 'Copilot', color: '#F2D48A', glyph: LOGO_COPILOT },     // pale gold
];

const TRAIL_LEN = 6;

function createAgentCursor(agent) {
  const wrap = document.createElement('div');
  wrap.className = 'agent-cursor';
  wrap.dataset.agent = agent.name.toLowerCase();
  wrap.style.setProperty('--agent-color', agent.color);
  // Arrow tip is strictly at (0, 0) so existing coordinate math matches exactly
  wrap.innerHTML = `
    <svg class="agent-pointer" viewBox="0 0 20 20" width="20" height="20" overflow="visible" xmlns="http://www.w3.org/2000/svg">
      <path d="M0 0 L15 6 L8.5 8.5 L6 15 Z" fill="${agent.color}" stroke="#070D0B" stroke-width="1.2" stroke-linejoin="round"/>
    </svg>
    <div class="agent-pill">
      <span class="agent-glyph">${agent.glyph}</span>
      <span class="agent-name">${agent.name}</span>
    </div>
  `;
  return wrap;
}

function createTrailDots(color) {
  const dots = [];
  for (let i = 0; i < TRAIL_LEN; i++) {
    const dot = document.createElement('span');
    dot.className = 'agent-trail-dot';
    dot.style.background = color;
    gsap.set(dot, { x: -40, y: -40, opacity: 0, scale: 1 - i * 0.12 });
    dots.push(dot);
  }
  return dots;
}

export class AgentPool {
  constructor(stageEl, onActiveChange) {
    this.stageEl = stageEl;
    this.onActiveChange = onActiveChange;
    this.maxActive = window.innerWidth < 900 ? 2 : AGENTS.length;

    window.addEventListener('resize', () => {
      this.maxActive = window.innerWidth < 900 ? 2 : AGENTS.length;
    });

    this.agents = AGENTS.map((cfg, idx) => {
      const el = createAgentCursor(cfg);
      const trailDots = createTrailDots(cfg.color);
      trailDots.forEach((d) => stageEl.appendChild(d));
      stageEl.appendChild(el);

      const parkPos = this.getParkPos(idx);
      gsap.set(el, { x: parkPos.x, y: parkPos.y, opacity: 0.42, rotation: 0 });
      el.classList.add('is-idle');

      return {
        id: idx,
        ...cfg,
        el,
        trailDots,
        trailHistory: Array.from({ length: TRAIL_LEN }, () => ({ x: parkPos.x, y: parkPos.y })),
        busy: false,
        x: parkPos.x,
        y: parkPos.y,
      };
    });
  }

  getParkPos(idx) {
    const vw = window.innerWidth || 1440;
    return {
      x: Math.max(20, vw - 116),
      y: 110 + idx * 34,
    };
  }

  getActiveCount() {
    return this.agents.filter((a) => a.busy).length;
  }

  notify() {
    if (this.onActiveChange) {
      this.onActiveChange(this.getActiveCount());
    }
  }

  acquire(preferredIdx = null) {
    const pool = this.agents.slice(0, this.maxActive);
    let agent = null;
    if (preferredIdx !== null) {
      const mapped = preferredIdx % pool.length;
      if (!pool[mapped].busy) {
        agent = pool[mapped];
      }
    }
    if (!agent) {
      agent = pool.find((item) => !item.busy) || pool[0];
    }
    agent.busy = true;
    agent.el.classList.remove('is-idle');
    this.notify();
    return agent;
  }

  release(agent) {
    agent.busy = false;
    agent.el.classList.add('is-idle');
    this.notify();
  }

  updateTrail(agent, nx, ny, show = true) {
    agent.trailHistory.unshift({ x: nx, y: ny });
    agent.trailHistory.length = TRAIL_LEN;
    agent.trailDots.forEach((dot, i) => {
      const pt = agent.trailHistory[i];
      const op = show ? (1 - i / TRAIL_LEN) * 0.48 : 0;
      gsap.set(dot, { x: pt.x - 2, y: pt.y - 2, opacity: op });
    });
  }

  clearTrail(agent) {
    agent.trailDots.forEach((dot) => {
      gsap.to(dot, { opacity: 0, duration: 0.22 });
    });
  }

  moveBrush(agent, nx, ny) {
    const dx = nx - agent.x;
    const dy = ny - agent.y;
    const lean = Math.max(-18, Math.min(18, dx * 0.3 + dy * 0.1));
    agent.x = nx;
    agent.y = ny;
    gsap.set(agent.el, {
      x: nx,
      y: ny,
      rotation: lean,
    });
    this.updateTrail(agent, nx, ny, true);
  }

  flyIn(agent, tx, ty, duration = 0.2) {
    return new Promise((resolve) => {
      gsap.to(agent.el, {
        x: tx,
        y: ty,
        opacity: 1,
        rotation: 6,
        duration,
        ease: 'power2.out',
        onUpdate: () => {
          agent.x = gsap.getProperty(agent.el, 'x');
          agent.y = gsap.getProperty(agent.el, 'y');
          this.updateTrail(agent, agent.x, agent.y, true);
        },
        onComplete: resolve,
      });
    });
  }

  parkOffscreen(agent, duration = 0.28) {
    const park = this.getParkPos(agent.id);
    this.clearTrail(agent);
    return new Promise((resolve) => {
      gsap.to(agent.el, {
        x: park.x,
        y: park.y,
        rotation: 0,
        opacity: 0.38,
        duration,
        ease: 'power2.inOut',
        onComplete: () => {
          agent.x = park.x;
          agent.y = park.y;
          this.release(agent);
          resolve();
        },
      });
    });
  }

  convergeToDock(dockEl) {
    if (!dockEl) return;
    // Build a clean stacked chip inside dock showing all 5 logos side by side
    dockEl.innerHTML = `
      <div class="agent-dock-chip">
        ${this.agents
          .map(
            (a) =>
              `<span class="agent-dock-logo" title="${a.name}" style="color:${a.color};border-color:${a.color}66">${a.glyph}</span>`
          )
          .join('')}
      </div>
    `;
    const rect = dockEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    this.agents.forEach((a, idx) => {
      gsap.killTweensOf(a.el);
      a.busy = false;
      this.clearTrail(a);
      gsap.to(a.el, {
        x: cx + (idx - 2) * 18,
        y: cy,
        rotation: 0,
        opacity: 0,
        duration: 0.55,
        ease: 'power3.inOut',
      });
    });
    gsap.fromTo(
      dockEl.querySelector('.agent-dock-chip'),
      { opacity: 0, scale: 0.85 },
      { opacity: 1, scale: 1, duration: 0.45, delay: 0.3, ease: 'back.out(1.4)' }
    );
    this.notify();
  }
}
