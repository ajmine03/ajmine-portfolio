"""Cut out grey background from me.jpg via edge flood-fill and generate pencil-sketch version."""

from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "me.jpg"
OUT_DIR = ROOT / "public" / "assets"


def flood_fill_bg(rgb: np.ndarray, tol: float = 34.0) -> np.ndarray:
    """Return boolean mask of background pixels connected to image borders."""
    h, w, _ = rgb.shape
    # Sample border median color as background reference
    border_pixels = np.concatenate([
        rgb[0, :, :],
        rgb[-1, :, :],
        rgb[:, 0, :],
        rgb[:, -1, :],
    ], axis=0)
    bg_color = np.median(border_pixels, axis=0)

    dist = np.linalg.norm(rgb.astype(np.float32) - bg_color.astype(np.float32), axis=2)
    # Also check low saturation (grey) so we don't bleed into warm skin/cream if close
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


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    im = Image.open(SRC).convert("RGB")
    # Resize to 900x900 for crisp web delivery
    im = im.resize((900, 900), Image.Resampling.LANCZOS)
    rgb = np.array(im)

    bg_mask = flood_fill_bg(rgb, tol=34.0)
    # Clean tiny holes in foreground and smooth alpha edge
    fg_mask = ~bg_mask
    fg_mask = ndimage.binary_fill_holes(fg_mask)
    alpha = (fg_mask.astype(np.float32) * 255.0)
    alpha_img = Image.fromarray(alpha.astype(np.uint8), mode="L").filter(
        ImageFilter.GaussianBlur(radius=1.0)
    )

    rgba = np.dstack([rgb, np.array(alpha_img)])
    cutout = Image.fromarray(rgba, mode="RGBA")
    cutout.save(OUT_DIR / "me-cutout.png", optimize=True)

    # Pencil sketch version: dodge-blend + crisp dark ink edges (#2B1416) on transparent background
    gray = im.convert("L")
    inv = Image.fromarray(255 - np.array(gray), mode="L")
    blur = inv.filter(ImageFilter.GaussianBlur(radius=14))
    g_arr = np.array(gray, dtype=np.float32)
    b_arr = np.array(blur, dtype=np.float32)
    denom = np.maximum(255.0 - b_arr, 1.0)
    dodge = np.clip((g_arr * 255.0) / denom, 0, 255)

    # Enhance contrast so pencil lines pop on warm cream (#FFF0DC)
    ink_strength = np.clip((248.0 - dodge) * 2.1, 0, 255)
    # Combine with subtle paper/pencil tone inside foreground
    fg_alpha = np.array(alpha_img, dtype=np.float32) / 255.0
    sketch_alpha = np.clip(ink_strength * fg_alpha, 0, 255).astype(np.uint8)

    sketch_rgba = np.zeros((900, 900, 4), dtype=np.uint8)
    sketch_rgba[:, :, 0] = 0x2B
    sketch_rgba[:, :, 1] = 0x14
    sketch_rgba[:, :, 2] = 0x16
    sketch_rgba[:, :, 3] = sketch_alpha
    Image.fromarray(sketch_rgba, mode="RGBA").save(OUT_DIR / "me-sketch.png", optimize=True)
    print("Generated me-cutout.png and me-sketch.png")


if __name__ == "__main__":
    main()
