"""Draws the app icons of the web interface (src/web/site/*.png).

The icons show the speedometer arc of the dashboard. They are full bleed squares with the drawing inside the safe zone,
so the same files work as plain, maskable and Apple touch icons.

Run from the firmware folder:  python scripts/make_icons.py
Only the Python standard library is needed.
"""
import math
import os
import struct
import zlib

BG = (10, 15, 29)
TRACK = (29, 39, 68)
ACCENT = (59, 123, 255)
LIMIT = (255, 66, 88)
SWEEP = 270.0
START = 135.0  # degrees, clockwise from the positive x axis, like the dashboard
FILL = 0.68    # share of the arc that is colored


def mix(a, b, f):
    return tuple(a[i] + (b[i] - a[i]) * f for i in range(3))


def render(size):
    cx = cy = size / 2
    radius = size * 0.31
    half = size * 0.055  # half bar width
    cap_deg = math.degrees(half / radius)
    end_fill = START + SWEEP * FILL
    samples = 3
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            acc = [0.0, 0.0, 0.0]
            for sy in range(samples):
                for sx in range(samples):
                    px = x + (sx + .5) / samples - cx
                    py = y + (sy + .5) / samples - cy
                    dist = math.hypot(px, py)
                    ang = math.degrees(math.atan2(py, px)) % 360
                    rel = (ang - START) % 360
                    col = BG
                    on_ring = abs(dist - radius) <= half
                    if on_ring and rel <= SWEEP:
                        col = TRACK
                        if rel <= SWEEP * FILL:
                            col = mix(ACCENT, LIMIT, rel / SWEEP)
                    else:
                        # Round ends: a disc at both ends of the arc
                        for deg, color in ((START, ACCENT), (end_fill, mix(ACCENT, LIMIT, FILL / 1.0 * 1.0)), (START + SWEEP, TRACK)):
                            ex = cx + radius * math.cos(math.radians(deg))
                            ey = cy + radius * math.sin(math.radians(deg))
                            if math.hypot(cx + px - ex, cy + py - ey) <= half:
                                col = color
                    acc[0] += col[0]
                    acc[1] += col[1]
                    acc[2] += col[2]
            n = samples * samples
            row += bytes(int(round(c / n)) for c in acc)
        rows.append(bytes(row))
    return b"".join(rows)


def png(size):
    def chunk(tag, data):
        body = tag + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(render(size), 9)) + chunk(b"IEND", b"")


def main():
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "web", "site")
    for name, size in (("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)):
        data = png(size)
        with open(os.path.join(out, name), "wb") as f:
            f.write(data)
        print(name, len(data), "bytes")


if __name__ == "__main__":
    main()
