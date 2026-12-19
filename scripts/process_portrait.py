"""Cut out grey background from me.jpg via edge flood-fill and generate terminal scan render (me-scan.png)."""

from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "me.jpg"
OUT_DIR = ROOT / "public" / "assets"
FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
]


def get_mono_font(size: int):
    for p in FONT_CANDIDATES:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def flood_fill_bg(rgb: np.ndarray, tol: float = 34.0) -> np.ndarray:
    """Return boolean mask of background pixels connected to image borders."""
    h, w, _ = rgb.shape
    border_pixels = np.concatenate([
        rgb[0, :, :],
        rgb[-1, :, :],
        rgb[:, 0, :],
        rgb[:, -1, :],
    ], axis=0)
    bg_color = np.median(border_pixels, axis=0)

    dist = np.linalg.norm(rgb.astype(np.float32) - bg_color.astype(np.float32), axis=2)
    max_c = rgb.max(axis=2).astype(np.float32)
    min_c = rgb.min(axis=2).astype(np.float32)
    sat = max_c - min_c
    candidate = (dist < tol) & (sat < 36)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if candidate[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if candidate[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if candidate[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if candidate[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and candidate[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    return visited


def generate_scan_image(cutout: Image.Image) -> Image.Image:
    """Create emerald monochrome ASCII/halftone terminal scan render with gold corner box."""
    size = 900
    bg_rgb = (7, 13, 11)
    scan_img = Image.new("RGB", (size, size), bg_rgb)
    draw = ImageDraw.Draw(scan_img)

    # Composite cutout onto dark background to compute luminance cleanly
    dark_bg = Image.new("RGBA", cutout.size, (*bg_rgb, 255))
    composited = Image.alpha_composite(dark_bg, cutout).convert("L")
    alpha = np.array(cutout.split()[-1], dtype=np.float32) / 255.0

    cell_w, cell_h = 10, 12
    cols = size // cell_w
    rows = size // cell_h

    small_lum = np.array(composited.resize((cols, rows), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
    small_alpha = np.array(
        Image.fromarray((alpha * 255).astype(np.uint8)).resize((cols, rows), Image.Resampling.BILINEAR),
        dtype=np.float32,
    ) / 255.0

    glyphs = " 01{}<>/#"
    mono = get_mono_font(11)

    for r in range(rows):
        for c in range(cols):
            a = small_alpha[r, c]
            lum = small_lum[r, c]
            x = c * cell_w
            y = r * cell_h
            if a < 0.08:
                # Subtle background hex/matrix noise
                if (r * 13 + c * 7) % 19 == 0:
                    ch = "0" if (r + c) % 2 == 0 else "1"
                    draw.text((x, y), ch, fill=(14, 48, 36), font=mono)
                continue

            # Map luminance to ASCII/halftone glyph + emerald intensity
            idx = min(len(glyphs) - 1, max(1, int(lum * (len(glyphs) - 1) + 0.5)))
            ch = glyphs[idx]
            g = int(75 + lum * 170)
            r_col = int(10 + lum * 55)
            b_col = int(45 + lum * 105)
            draw.text((x, y), ch, fill=(r_col, g, b_col), font=mono)

    # Faint horizontal scanlines
    scan_arr = np.array(scan_img, dtype=np.uint8)
    scan_arr[::3, :, :] = (scan_arr[::3, :, :].astype(np.float32) * 0.78).astype(np.uint8)
    scan_img = Image.fromarray(scan_arr, mode="RGB")
    draw = ImageDraw.Draw(scan_img)

    # Gold bounding box with corner brackets around face/portrait area
    bx0, by0, bx1, by1 = 165, 92, 735, 765
    gold = (226, 178, 76)
    gold_dim = (118, 94, 42)
    draw.rectangle([bx0, by0, bx1, by1], outline=gold_dim, width=1)
    arm = 32
    for cx, cy, dx, dy in [
        (bx0, by0, 1, 1),
        (bx1, by0, -1, 1),
        (bx0, by1, 1, -1),
        (bx1, by1, -1, -1),
    ]:
        draw.line([(cx, cy), (cx + dx * arm, cy)], fill=gold, width=3)
        draw.line([(cx, cy), (cx, cy + dy * arm)], fill=gold, width=3)

    # Caption strip at bottom of bounding box
    cap_font = get_mono_font(18)
    caption = "FACE_ID: AJMINE · MATCH 99.8%"
    tb = draw.textbbox((0, 0), caption, font=cap_font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    cx = (bx0 + bx1 - tw) // 2
    cy = by1 + 20
    draw.rectangle([cx - 14, cy - 6, cx + tw + 14, cy + th + 8], fill=(14, 26, 21), outline=gold_dim, width=1)
    draw.text((cx, cy), caption, fill=gold, font=cap_font)

    return scan_img


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    im = Image.open(SRC).convert("RGB")
    im = im.resize((900, 900), Image.Resampling.LANCZOS)
    rgb = np.array(im)

    bg_mask = flood_fill_bg(rgb, tol=34.0)
    fg_mask = ndimage.binary_fill_holes(~bg_mask)
    alpha = (fg_mask.astype(np.float32) * 255.0)
    alpha_img = Image.fromarray(alpha.astype(np.uint8), mode="L").filter(
        ImageFilter.GaussianBlur(radius=1.0)
    )

    rgba = np.dstack([rgb, np.array(alpha_img)])
    cutout = Image.fromarray(rgba, mode="RGBA")
    cutout.save(OUT_DIR / "me-cutout.png", optimize=True)

    scan = generate_scan_image(cutout)
    scan.save(OUT_DIR / "me-scan.png", optimize=True)
    print("Generated me-cutout.png and me-scan.png")


if __name__ == "__main__":
    main()
