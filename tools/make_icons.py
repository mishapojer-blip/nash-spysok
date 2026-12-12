"""Малює іконки (білі галочка й рядки на зеленому тлі) без сторонніх бібліотек."""
import struct
import zlib
from pathlib import Path

BG, FG = (47, 111, 94), (255, 255, 255)
# Відрізки у частках від розміру: три "рядки списку" з позначками.
STROKES = [
    ((.22, .32), (.28, .38)), ((.28, .38), (.38, .26)), ((.48, .32), (.78, .32)),
    ((.22, .52), (.28, .58)), ((.28, .58), (.38, .46)), ((.48, .52), (.78, .52)),
    ((.28, .72), (.32, .72)), ((.48, .72), (.70, .72)),
]
RADIUS = .032


def distance(px, py, a, b):
    ax, ay = a
    dx, dy = b[0] - ax, b[1] - ay
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return ((px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2) ** .5


def png(size):
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            px, py = (x + .5) / size, (y + .5) / size
            near = min(distance(px, py, a, b) for a, b in STROKES)
            alpha = max(0, min(1, (RADIUS - near) * size + .5))
            rows.extend(round(bg + (fg - bg) * alpha) for bg, fg in zip(BG, FG))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b""))


www = Path(__file__).resolve().parent.parent / "www"
for size in (180, 512):
    (www / f"icon-{size}.png").write_bytes(png(size))
