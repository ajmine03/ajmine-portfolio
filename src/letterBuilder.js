import gsap from 'gsap';
import strokesData from './bebas_strokes.json';

const SVG_NS = 'http://www.w3.org/2000/svg';

function measureLetters(el) {
  const textNodes = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    if (n.textContent && n.textContent.trim().length > 0) {
      textNodes.push(n);
    }
  }

  const letters = [];
  const range = document.createRange();
  const hostRect = el.getBoundingClientRect();

  for (const node of textNodes) {
    const str = node.textContent;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (/\s/.test(ch)) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      letters.push({
        ch: ch.toUpperCase(),
        x: r.left - hostRect.left,
        y: r.top - hostRect.top,
        width: r.width,
        height: r.height,
      });
    }
  }
  return letters;
}

function buildPolylinePath(points, scaleX, scaleY, offsetX, offsetY) {
  return points
    .map((pt, idx) => {
      const px = offsetX + pt[0] * scaleX;
      const py = offsetY + pt[1] * scaleY;
      return `${idx === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');
}

export function prepareLetterHeading(el) {
  const oldOverlay = el.querySelector('.letter-svg-overlay');
  if (oldOverlay) oldOverlay.remove();
  el.style.color = '';

  const computed = getComputedStyle(el);
  const isHeroGrad = el.dataset.gradient === 'hero';
  const hasCrimsonDot = el.dataset.crimsonDot === 'true';
  const fill = isHeroGrad ? '#E2B24C' : computed.color;
  const fontSize = parseFloat(computed.fontSize);
  const fontFamily = computed.fontFamily;
  const letterSpacing = computed.letterSpacing;

  if (computed.position === 'static') {
    el.style.position = 'relative';
  }

  const letters = measureLetters(el);
  el.style.color = 'transparent';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'letter-svg-overlay');
  const defs = document.createElementNS(SVG_NS, 'defs');
  svg.appendChild(defs);

  const uid = Math.random().toString(36).slice(2, 8);
  const hostWidth = Math.max(1, el.getBoundingClientRect().width);
  const gradId = `hgrad-${uid}`;
  if (isHeroGrad) {
    const grad = document.createElementNS(SVG_NS, 'linearGradient');
    grad.setAttribute('id', gradId);
    grad.setAttribute('gradientUnits', 'userSpaceOnUse');
    grad.setAttribute('x1', '0');
    grad.setAttribute('y1', '0');
    grad.setAttribute('x2', hostWidth.toFixed(1));
    grad.setAttribute('y2', '0');
    [
      ['0%', '#B3121B'],
      ['50%', '#E2B24C'],
      ['100%', '#14A06A'],
    ].forEach(([offset, color]) => {
      const stop = document.createElementNS(SVG_NS, 'stop');
      stop.setAttribute('offset', offset);
      stop.setAttribute('stop-color', color);
      grad.appendChild(stop);
    });
    defs.appendChild(grad);
  }

  const ascentRatio = strokesData.ascent / strokesData.fontSize;
  const strokeWidthPx = Math.max(12, fontSize * 0.16);
  const wireWidthPx = Math.max(1.4, fontSize * 0.015);

  const letterItems = letters.map((info, idx) => {
    const glyph = strokesData.glyphs[info.ch] || { strokes: [], bbox: [0, 0, 400, 750], advance: 400 };
    const [bx0, by0, bx1] = glyph.bbox;
    const gw = Math.max(1, bx1 - bx0);

    const scale = fontSize / strokesData.fontSize;
    const offsetX = info.x + (info.width - gw * scale) / 2 - bx0 * scale;
    const baselineY = info.y + info.height * 0.78;
    const glyphTopY = baselineY - ascentRatio * fontSize;
    const offsetY = glyphTopY + fontSize * 0.04;

    const maskId = `lmask-${uid}-${idx}`;
    const mask = document.createElementNS(SVG_NS, 'mask');
    mask.setAttribute('id', maskId);

    const maskGroup = document.createElementNS(SVG_NS, 'g');
    mask.appendChild(maskGroup);

    const wireGroup = document.createElementNS(SVG_NS, 'g');
    wireGroup.setAttribute('class', 'letter-wireframe');

    const strokeEls = [];
    for (const pts of glyph.strokes) {
      if (pts.length < 2) continue;
      const d = buildPolylinePath(pts, scale, scale, offsetX, offsetY);

      const wirePath = document.createElementNS(SVG_NS, 'path');
      wirePath.setAttribute('d', d);
      wirePath.setAttribute('fill', 'none');
      wirePath.setAttribute('stroke', '#E2B24C');
      wirePath.setAttribute('stroke-width', wireWidthPx.toFixed(2));
      wirePath.setAttribute('stroke-linecap', 'round');
      wirePath.setAttribute('stroke-linejoin', 'round');
      wireGroup.appendChild(wirePath);

      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', '#ffffff');
      path.setAttribute('stroke-width', strokeWidthPx.toFixed(1));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      maskGroup.appendChild(path);
      strokeEls.push({ path, wirePath });
    }

    if (strokeEls.length === 0) {
      const cx = info.x + info.width / 2;
      const cy = info.y + info.height * 0.72;
      const d = `M${(cx - 4).toFixed(1)},${cy.toFixed(1)} L${(cx + 4).toFixed(1)},${cy.toFixed(1)}`;

      const wirePath = document.createElementNS(SVG_NS, 'path');
      wirePath.setAttribute('d', d);
      wirePath.setAttribute('fill', 'none');
      wirePath.setAttribute('stroke', '#E2B24C');
      wirePath.setAttribute('stroke-width', (wireWidthPx * 1.6).toFixed(2));
      wirePath.setAttribute('stroke-linecap', 'round');
      wireGroup.appendChild(wirePath);

      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', '#ffffff');
      path.setAttribute('stroke-width', (strokeWidthPx * 1.4).toFixed(1));
      path.setAttribute('stroke-linecap', 'round');
      maskGroup.appendChild(path);
      strokeEls.push({ path, wirePath });
    }

    defs.appendChild(mask);

    const letterFill = isHeroGrad
      ? `url(#${gradId})`
      : hasCrimsonDot && info.ch === '.'
        ? '#B3121B'
        : fill;

    const maskedText = document.createElementNS(SVG_NS, 'text');
    maskedText.setAttribute('x', (info.x + info.width / 2).toFixed(1));
    maskedText.setAttribute('y', baselineY.toFixed(1));
    maskedText.setAttribute('text-anchor', 'middle');
    maskedText.setAttribute('font-family', fontFamily);
    maskedText.setAttribute('font-size', `${fontSize}px`);
    maskedText.setAttribute('letter-spacing', letterSpacing);
    maskedText.setAttribute('fill', letterFill);
    maskedText.setAttribute('mask', `url(#${maskId})`);
    maskedText.textContent = info.ch;

    const cleanText = document.createElementNS(SVG_NS, 'text');
    cleanText.setAttribute('x', (info.x + info.width / 2).toFixed(1));
    cleanText.setAttribute('y', baselineY.toFixed(1));
    cleanText.setAttribute('text-anchor', 'middle');
    cleanText.setAttribute('font-family', fontFamily);
    cleanText.setAttribute('font-size', `${fontSize}px`);
    cleanText.setAttribute('letter-spacing', letterSpacing);
    cleanText.setAttribute('fill', letterFill);
    cleanText.setAttribute('opacity', '0');
    cleanText.textContent = info.ch;

    svg.appendChild(maskedText);
    svg.appendChild(cleanText);
    svg.appendChild(wireGroup);

    return { info, strokeEls, wireGroup, cleanText };
  });

  el.appendChild(svg);

  for (const item of letterItems) {
    for (const s of item.strokeEls) {
      const len = s.path.getTotalLength() || 10;
      s.len = len;
      s.path.style.strokeDasharray = `${len}`;
      s.path.style.strokeDashoffset = `${len}`;
      s.wirePath.style.strokeDasharray = `${len}`;
      s.wirePath.style.strokeDashoffset = `${len}`;
    }
  }

  return { el, svg, letterItems, isHeroGrad };
}

export async function buildLetterHeading(prepared, agentPool, {
  agentCount = 2,
  speedMultiplier = 1,
  quick = false,
  onLayerDone,
  onCompiled,
} = {}) {
  const { el, letterItems, isHeroGrad } = prepared;
  if (!letterItems.length) return;

  const agents = [];
  for (let i = 0; i < Math.min(agentCount, letterItems.length); i++) {
    agents.push(agentPool.acquire(i % 5));
  }

  let nextIdx = 0;

  async function worker(agent) {
    while (nextIdx < letterItems.length) {
      const idx = nextIdx++;
      const item = letterItems[idx];
      const rect = el.getBoundingClientRect();

      for (const s of item.strokeEls) {
        const len = s.len;
        const dur = Math.max(0.03, (quick ? 0.04 : 0.065) / speedMultiplier);
        const startPt = s.path.getPointAtLength(0);

        await agentPool.flyIn(
          agent,
          rect.left + startPt.x,
          rect.top + startPt.y,
          (quick ? 0.035 : 0.06) / speedMultiplier
        );

        await new Promise((resolve) => {
          const proxy = { p: 0 };
          gsap.to(proxy, {
            p: 1,
            duration: dur,
            ease: 'none',
            onUpdate: () => {
              const curRect = el.getBoundingClientRect();
              s.wirePath.style.strokeDashoffset = `${len * (1 - proxy.p)}`;
              s.path.style.strokeDashoffset = `${len * (1 - Math.max(0, proxy.p - 0.15) / 0.85)}`;
              const pt = s.path.getPointAtLength(len * proxy.p);
              agentPool.moveAgent(agent, curRect.left + pt.x, curRect.top + pt.y);
            },
            onComplete: () => {
              s.path.style.strokeDashoffset = '0';
              s.wirePath.style.strokeDashoffset = '0';
              resolve();
            },
          });
        });
      }

      gsap.to(item.cleanText, {
        attr: { opacity: 1 },
        duration: 0.2 / speedMultiplier,
        ease: 'power1.out',
      });
      gsap.to(item.wireGroup, {
        opacity: 0,
        duration: 0.28 / speedMultiplier,
        delay: 0.08 / speedMultiplier,
        ease: 'power1.out',
      });

      if (onLayerDone) onLayerDone();
    }
    await agentPool.parkOffscreen(agent, 0.22 / speedMultiplier);
  }

  await Promise.all(agents.map((a) => worker(a)));

  // One-shot 200ms chromatic glitch after PORTFOLIO finishes compiling (never loops)
  if (isHeroGrad) {
    el.classList.add('glitch-once');
    setTimeout(() => el.classList.remove('glitch-once'), 220);
  }

  if (onCompiled) onCompiled();
}
