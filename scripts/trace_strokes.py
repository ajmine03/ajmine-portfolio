"""Trace Bebas Neue glyphs to clean centre-line strokes for SVG brush painting."""

import json
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FONT_PATH = Path(__file__).parent / "BebasNeue-Regular.ttf"
OUT_PATH = Path(__file__).resolve().parent.parent / "src" / "bebas_strokes.json"
CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-/&"


def zhang_suen_thin(img: np.ndarray) -> np.ndarray:
    """Thin binary image (0/1 uint8) to a 1-pixel skeleton using Zhang-Suen."""
    skel = img.copy().astype(np.uint8)
    # Pad with 1px zero border
    skel = np.pad(skel, 1, mode="constant", constant_values=0)

    def neighbors(p):
        p2 = p[:-2, 1:-1]
        p3 = p[:-2, 2:]
        p4 = p[1:-1, 2:]
        p5 = p[2:, 2:]
        p6 = p[2:, 1:-1]
        p7 = p[2:, :-2]
        p8 = p[1:-1, :-2]
        p9 = p[:-2, :-2]
        return p2, p3, p4, p5, p6, p7, p8, p9

    changed = True
    while changed:
        changed = False
        for step in (0, 1):
            p2, p3, p4, p5, p6, p7, p8, p9 = neighbors(skel)
            center = skel[1:-1, 1:-1] == 1
            n_sum = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9
            # 0->1 transitions in circular order
            seq = [p2, p3, p4, p5, p6, p7, p8, p9, p2]
            trans = np.zeros_like(p2, dtype=np.uint8)
            for i in range(8):
                trans += ((seq[i] == 0) & (seq[i + 1] == 1)).astype(np.uint8)

            if step == 0:
                cond3 = (p2 * p4 * p6) == 0
                cond4 = (p4 * p6 * p8) == 0
            else:
                cond3 = (p2 * p4 * p8) == 0
                cond4 = (p2 * p6 * p8) == 0

            mask = center & (n_sum >= 2) & (n_sum <= 6) & (trans == 1) & cond3 & cond4
            if np.any(mask):
                skel[1:-1, 1:-1][mask] = 0
                changed = True

    return skel[1:-1, 1:-1]


def rdp(points: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    if len(points) < 3:
        return points
    x1, y1 = points[0]
    x2, y2 = points[-1]
    dx, dy = x2 - x1, y2 - y1
    denom = math.hypot(dx, dy)
    max_d = -1.0
    idx = 0
    for i in range(1, len(points) - 1):
        px, py = points[i]
        if denom == 0:
            d = math.hypot(px - x1, py - y1)
        else:
            d = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / denom
        if d > max_d:
            max_d = d
            idx = i
    if max_d > eps:
        left = rdp(points[: idx + 1], eps)
        right = rdp(points[idx:], eps)
        return left[:-1] + right
    return [points[0], points[-1]]


def extract_strokes(skel: np.ndarray, spur_len: int = 24) -> list[list[tuple[float, float]]]:
    ys, xs = np.where(skel > 0)
    if len(xs) == 0:
        return []
    pts = set(zip(xs.tolist(), ys.tolist()))

    def nbrs(p):
        x, y = p
        out = []
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                q = (x + dx, y + dy)
                if q in pts:
                    out.append(q)
        return out

    adj = {p: nbrs(p) for p in pts}
    # Prune tiny degree-1 spurs iteratively
    for _ in range(3):
        junctions = {p for p, n in adj.items() if len(n) >= 3}
        endpoints = {p for p, n in adj.items() if len(n) == 1}
        to_remove = set()
        for ep in endpoints:
            chain = [ep]
            cur = ep
            prev = None
            while len(chain) <= spur_len:
                ns = [q for q in adj[cur] if q != prev]
                if not ns:
                    break
                nxt = ns[0]
                chain.append(nxt)
                if nxt in junctions or len(adj[nxt]) != 2:
                    if nxt in junctions and len(chain) < spur_len:
                        to_remove.update(chain[:-1])
                    break
                prev, cur = cur, nxt
        if not to_remove:
            break
        for p in to_remove:
            pts.discard(p)
        adj = {p: [q for q in adj[p] if q in pts] for p in pts}

    # Trace edges between non-degree-2 nodes (and closed loops)
    visited_edges = set()
    raw_paths = []
    special = [p for p, n in adj.items() if len(n) != 2]

    def edge_key(a, b):
        return (a, b) if a < b else (b, a)

    for start in sorted(special):
        for nxt in adj[start]:
            ek = edge_key(start, nxt)
            if ek in visited_edges:
                continue
            path = [start, nxt]
            visited_edges.add(ek)
            prev, cur = start, nxt
            while len(adj[cur]) == 2:
                ns = [q for q in adj[cur] if q != prev]
                if not ns:
                    break
                nn = ns[0]
                ek2 = edge_key(cur, nn)
                if ek2 in visited_edges:
                    break
                visited_edges.add(ek2)
                path.append(nn)
                prev, cur = cur, nn
            raw_paths.append(path)

    # Closed loops (all degree 2, e.g. 'O', '0')
    for p in sorted(pts):
        if len(adj[p]) == 2:
            for nxt in adj[p]:
                ek = edge_key(p, nxt)
                if ek in visited_edges:
                    continue
                path = [p, nxt]
                visited_edges.add(ek)
                prev, cur = p, nxt
                while True:
                    ns = [q for q in adj[cur] if q != prev]
                    if not ns:
                        break
                    nn = ns[0]
                    ek2 = edge_key(cur, nn)
                    if ek2 in visited_edges:
                        if nn == p:
                            path.append(p)
                        break
                    visited_edges.add(ek2)
                    path.append(nn)
                    prev, cur = cur, nn
                raw_paths.append(path)

    # Drop tiny isolated fragments
    raw_paths = [p for p in raw_paths if len(p) >= 8]

    # Merge paths that meet smoothly at endpoints
    def unit_vec(a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dx, dy) or 1.0
        return (dx / d, dy / d)

    merged = [list(p) for p in raw_paths]
    changed = True
    while changed:
        changed = False
        for i in range(len(merged)):
            if merged[i] is None:
                continue
            for j in range(i + 1, len(merged)):
                if merged[j] is None:
                    continue
                pi, pj = merged[i], merged[j]
                if len(pi) < 4 or len(pj) < 4:
                    continue
                # Check 4 endpoint combinations
                combos = [
                    (pi[-1], pj[0], unit_vec(pi[-4], pi[-1]), unit_vec(pj[0], pj[3]), lambda a, b: a + b[1:]),
                    (pi[-1], pj[-1], unit_vec(pi[-4], pi[-1]), unit_vec(pj[-1], pj[-4]), lambda a, b: a + list(reversed(b))[1:]),
                    (pi[0], pj[0], unit_vec(pi[3], pi[0]), unit_vec(pj[0], pj[3]), lambda a, b: list(reversed(b))[:-1] + a),
                    (pi[0], pj[-1], unit_vec(pi[3], pi[0]), unit_vec(pj[-1], pj[-4]), lambda a, b: b[:-1] + a),
                ]
                for e1, e2, v1, v2, join_fn in combos:
                    if math.hypot(e1[0] - e2[0], e1[1] - e2[1]) <= 3.5:
                        dot = v1[0] * v2[0] + v1[1] * v2[1]
                        if dot > 0.55:
                            merged[i] = join_fn(pi, pj)
                            merged[j] = None
                            changed = True
                            break
                if changed:
                    break
            if changed:
                break
    merged = [p for p in merged if p is not None]

    # Orient each stroke downward or left-to-right, and simplify
    out = []
    for p in merged:
        dx = p[-1][0] - p[0][0]
        dy = p[-1][1] - p[0][1]
        if abs(dy) >= abs(dx):
            if dy < 0:
                p = list(reversed(p))
        else:
            if dx < 0:
                p = list(reversed(p))
        simp = rdp([(float(x), float(y)) for x, y in p], eps=3.2)
        out.append(simp)

    # Sort strokes left-to-right, then top-to-bottom
    out.sort(key=lambda s: (min(pt[0] for pt in s), min(pt[1] for pt in s)))
    return out


def main():
    font = ImageFont.truetype(str(FONT_PATH), 1000)
    ascent, descent = font.getmetrics()
    glyphs = {}

    for ch in CHARS:
        bbox = font.getbbox(ch)
        adv = font.getlength(ch)
        if bbox is None:
            glyphs[ch] = {"advance": round(adv, 1), "bbox": [0, 0, 0, 0], "strokes": []}
            continue
        x0, y0, x1, y1 = bbox
        pad = 40
        w = max(1, x1 - x0 + pad * 2)
        h = max(1, y1 - y0 + pad * 2)
        im = Image.new("L", (w, h), 0)
        draw = ImageDraw.Draw(im)
        draw.text((pad - x0, pad - y0), ch, fill=255, font=font)
        arr = (np.array(im) > 127).astype(np.uint8)
        skel = zhang_suen_thin(arr)
        strokes = extract_strokes(skel)
        # Convert coordinates back to glyph origin (0, 0) at top-left of font draw box
        norm_strokes = []
        for s in strokes:
            norm_strokes.append([
                [round(px - pad + x0, 1), round(py - pad + y0, 1)]
                for px, py in s
            ])
        glyphs[ch] = {
            "advance": round(adv, 1),
            "bbox": [x0, y0, x1, y1],
            "strokes": norm_strokes,
        }
        print(f"'{ch}': {len(norm_strokes)} strokes")

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps({
        "fontSize": 1000,
        "ascent": ascent,
        "descent": descent,
        "glyphs": glyphs,
    }))
    print("Saved", OUT_PATH)


if __name__ == "__main__":
    main()
