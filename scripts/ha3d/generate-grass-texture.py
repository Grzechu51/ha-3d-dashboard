"""Generate the original, seamless HA3D grass tile (2 metres per repeat).

The resulting asset is covered by HA3D_EVALUATION_LICENSE.md.
No photographs, external textures or third-party generators are used.
"""

from pathlib import Path
import math
import random
import struct
import zlib

size = 128
rng = random.Random(2817)
noise = [rng.random() for _ in range(size * size)]
rows = bytearray()
for y in range(size):
    rows.append(0)
    for x in range(size):
        coarse = math.sin(x * 2 * math.pi / size) * math.cos(y * 4 * math.pi / size)
        fine = noise[y * size + x] - 0.5
        blade = noise[((y + 1) % size) * size + x] - 0.5
        shade = coarse * 1.5 + fine * 13 + blade * 5
        rows.extend(round(value + shade) for value in (95, 119, 67))

def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

png = b'\x89PNG\r\n\x1a\n'
png += chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
png += chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b'')
path = Path(__file__).resolve().parents[2] / 'apps/editor/public/material/ground/ha3d-grass.png'
path.parent.mkdir(parents=True, exist_ok=True)
path.write_bytes(png)
print(path, len(png))
