#!/usr/bin/env python3
"""Generate crisp anti-aliased PNG PWA icons without external dependencies."""
import math
import os
import struct
import zlib


def write_png(path: str, width: int, height: int, rgba_bytes: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)  # Filter type None
        start = y * stride
        raw.extend(rgba_bytes[start : start + stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), level=9))
        + chunk(b"IEND", b"")
    )
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def sd_rounded_box(px: float, py: float, bx: float, by: float, r: float) -> float:
    qx = abs(px) - bx + r
    qy = abs(py) - by + r
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def sd_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay + 1e-9))
    return math.hypot(pax - bax * h, pay - bay * h)


def blend(dst, src, alpha: float):
    a = clamp(alpha)
    return (
        dst[0] * (1.0 - a) + src[0] * a,
        dst[1] * (1.0 - a) + src[1] * a,
        dst[2] * (1.0 - a) + src[2] * a,
        clamp(dst[3] + a * (1.0 - dst[3])),
    )


def render_icon(size: int, maskable: bool = False) -> bytes:
    buf = bytearray(size * size * 4)
    # Pulse polyline points in normalized [0, 1] coordinates
    scale = 0.72 if maskable else 0.90
    pulse_pts = [
        (0.24, 0.52),
        (0.37, 0.52),
        (0.42, 0.39),
        (0.49, 0.65),
        (0.56, 0.45),
        (0.61, 0.52),
        (0.76, 0.52),
    ]
    # Scale around (0.5, 0.5)
    pts = [((x - 0.5) * scale + 0.5, (y - 0.5) * scale + 0.5) for x, y in pulse_pts]
    aa = 1.6 / size

    for py in range(size):
        ny = (py + 0.5) / size
        for px in range(size):
            nx = (px + 0.5) / size

            # Gradient background: indigo (#4F46E5) -> blue (#3B82F6) -> teal (#0D9488)
            g = clamp((nx * 0.55 + ny * 0.45))
            if g < 0.55:
                t = g / 0.55
                bg = (79 + (59 - 79) * t, 70 + (130 - 70) * t, 229 + (246 - 229) * t)
            else:
                t = (g - 0.55) / 0.45
                bg = (59 + (13 - 59) * t, 130 + (148 - 130) * t, 246 + (136 - 246) * t)

            if maskable:
                col = (bg[0], bg[1], bg[2], 1.0)
            else:
                d_bg = sd_rounded_box(nx - 0.5, ny - 0.5, 0.48, 0.48, 0.21)
                a_bg = 1.0 - smoothstep(-aa, aa, d_bg)
                if a_bg <= 0.0:
                    continue
                col = (bg[0], bg[1], bg[2], a_bg)

            # Book badge card in center
            bx = 0.30 * scale
            by = 0.25 * scale
            d_book = sd_rounded_box(nx - 0.5, ny - 0.51, bx, by, 0.065 * scale)
            a_book = 1.0 - smoothstep(-aa, aa, d_book)
            if a_book > 0.0:
                book_col = (248.0, 250.0, 255.0)
                col = blend(col, book_col, a_book * 0.96)

                # Subtle spine divider
                d_spine = abs(nx - 0.5)
                if d_spine < 0.012 * scale and abs(ny - 0.51) < by * 0.88:
                    a_spine = (1.0 - smoothstep(0.0, 0.01 * scale, d_spine)) * 0.22 * a_book
                    col = blend(col, (79.0, 70.0, 229.0), a_spine)

            # Pulse polyline
            min_d = 999.0
            for i in range(len(pts) - 1):
                d = sd_segment(nx, ny, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
                if d < min_d:
                    min_d = d
            stroke_r = 0.022 * scale
            a_pulse = 1.0 - smoothstep(stroke_r - aa, stroke_r + aa, min_d)
            if a_pulse > 0.0:
                col = blend(col, (79.0, 70.0, 229.0), a_pulse)

            # Terminal teal dot
            dx = nx - pts[-1][0]
            dy = ny - pts[-1][1]
            d_dot = math.hypot(dx, dy) - (0.032 * scale)
            a_dot = 1.0 - smoothstep(-aa, aa, d_dot)
            if a_dot > 0.0:
                col = blend(col, (13.0, 148.0, 136.0), a_dot)

            idx = (py * size + px) * 4
            buf[idx] = int(clamp(col[0], 0, 255))
            buf[idx + 1] = int(clamp(col[1], 0, 255))
            buf[idx + 2] = int(clamp(col[2], 0, 255))
            buf[idx + 3] = int(clamp(col[3] * 255.0, 0, 255))

    return bytes(buf)


def main() -> None:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    icons_dir = os.path.join(root, "icons")
    targets = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
    ]
    for filename, size, maskable in targets:
        print(f"Generating {filename} ({size}x{size}, maskable={maskable})...")
        data = render_icon(size, maskable=maskable)
        write_png(os.path.join(icons_dir, filename), size, size, data)
    print("Done generating PWA icons.")


if __name__ == "__main__":
    main()
