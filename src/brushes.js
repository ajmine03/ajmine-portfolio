import gsap from 'gsap';

export const BRUSH_COLORS = [
  '#790B13', // burgundy
  '#C48B86', // dusty rose
  '#C9A27A', // tan
  '#2B1416', // dark ink
  '#8E1B24', // deep crimson
];

function createBrushSvg(paintColor) {
  const wrap = document.createElement('div');
  wrap.className = 'paint-brush';
  // Tip of bristles is at (0, 0) in viewBox so translate(x, y) puts tip right on target
  wrap.innerHTML = `
    <svg viewBox="0 0 64 64" width="56" height="56" overflow="visible" xmlns="http://www.w3.org/2000/svg">
      <g transform="rotate(-12)">
        <!-- Bristles (tip at 0,0) -->
        <path d="M0 0 C5 -8, 12 -14, 17 -15 L23 -9 C21 -3, 12 2, 0 0 Z" fill="#E6D2B5" stroke="#2B1416" stroke-width="1.2" />
        <path d="M0 0 C4 -6, 9 -11, 13 -12 L16 -8 C13 -3, 7 1, 0 0 Z" fill="${paintColor}" />
        <!-- Metal ferrule -->
        <path d="M16 -16 L24 -8 L30 -14 L22 -22 Z" fill="#C9C2BA" stroke="#2B1416" stroke-width="1.2" />
        <!-- Wooden handle -->
        <path d="M22 -22 L30 -14 L56 -40 C58 -42, 58 -45, 56 -47 C54 -49, 51 -49, 49 -47 Z" fill="#8C4A2F" stroke="#2B1416" stroke-width="1.2" />
      </g>
    </svg>
  `;
  return wrap;
}

export class BrushPool {
  constructor(stageEl, onActiveChange) {
    this.stageEl = stageEl;
    this.onActiveChange = onActiveChange;
    this.brushes = BRUSH_COLORS.map((color, idx) => {
      const el = createBrushSvg(color);
      const startX = -120;
      const startY = 120 + idx * 90;
      gsap.set(el, { x: startX, y: startY, opacity: 0, rotation: 0 });
      stageEl.appendChild(el);
      return {
        id: idx,
        color,
        el,
        busy: false,
        x: startX,
        y: startY,
      };
    });
    this.activeCount = 0;
  }

  getActiveCount() {
    return this.brushes.filter((b) => b.busy).length;
  }

  notify() {
    if (this.onActiveChange) {
      this.onActiveChange(this.getActiveCount());
    }
  }

  acquire(preferredColorIdx = null) {
    let b = null;
    if (preferredColorIdx !== null && !this.brushes[preferredColorIdx].busy) {
      b = this.brushes[preferredColorIdx];
    } else {
      b = this.brushes.find((item) => !item.busy) || this.brushes[0];
    }
    b.busy = true;
    this.notify();
    return b;
  }

  release(brush) {
    brush.busy = false;
    this.notify();
  }

  moveBrush(brush, nx, ny) {
    const dx = nx - brush.x;
    const dy = ny - brush.y;
    const lean = Math.max(-22, Math.min(22, dx * 0.35 + dy * 0.12));
    brush.x = nx;
    brush.y = ny;
    gsap.set(brush.el, {
      x: nx,
      y: ny,
      rotation: lean,
    });
  }

  flyIn(brush, tx, ty, duration = 0.25) {
    return new Promise((resolve) => {
      gsap.to(brush.el, {
        x: tx,
        y: ty,
        opacity: 1,
        rotation: 8,
        duration,
        ease: 'power2.out',
        onUpdate: () => {
          brush.x = gsap.getProperty(brush.el, 'x');
          brush.y = gsap.getProperty(brush.el, 'y');
        },
        onComplete: resolve,
      });
    });
  }

  parkOffscreen(brush, duration = 0.35) {
    return new Promise((resolve) => {
      gsap.to(brush.el, {
        opacity: 0,
        y: brush.y - 30,
        duration,
        ease: 'power2.in',
        onComplete: () => {
          this.release(brush);
          resolve();
        },
      });
    });
  }

  convergeToDock(dockEl) {
    if (!dockEl) return;
    const rect = dockEl.getBoundingClientRect();
    const tx = rect.left + rect.width / 2 - 8;
    const ty = rect.top + rect.height / 2 + 12;

    this.brushes.forEach((b, idx) => {
      gsap.killTweensOf(b.el);
      b.busy = false;
      gsap.to(b.el, {
        x: tx,
        y: ty,
        rotation: 0,
        opacity: idx === 0 ? 1 : 0,
        duration: 0.7,
        ease: 'power3.inOut',
      });
    });
    this.notify();
  }
}
