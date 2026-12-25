"""Pack the HYG v4.4 star catalogue into the small file the "stars" scene reads.
   python -I stars-pack.py hyg_v44.csv.gz OUT_FOLDER
   Catalogue: HYG v4.4 by David Nash, CC BY-SA 4.0, https://codeberg.org/astronexus/hyg
   The two packed files are an adaptation and carry the same licence.

   stars.bin       every star with a known distance that shines at magnitude 6.5 or brighter
                   from Earth or from somewhere on the camera's path
   stars-more.bin  the same to magnitude 7.5 (sharper pictures on strong machines)

   Layout, little endian: "HYG4", uint32 count, then one column after another:
     uint16 u, uint16 v    direction from Earth, octahedral, equatorial J2000 axes
     uint16 r              log2(distance in parsecs), 0..65535 = -1..15
     uint8  m              magnitude seen from Earth, 0..255 = -1.5..11.25
     uint8  c              colour index B-V, 0..255 = -0.4..2.2
   Stars are sorted by brightness from Earth."""
import array, csv, gzip, math, os, struct, sys

src, out = sys.argv[1], sys.argv[2]
A, K = 1.2, 8.1
def path(p):                                  # the same path as in stars.js, coarse
    d = A * (math.exp(K * p) - 1 - K * p)
    o, w, n = (math.cos(math.radians(83.5)), math.sin(math.radians(83.5)), 0), (-math.sin(math.radians(83.5)), math.cos(math.radians(83.5)), 0), (0, 0, 1)
    return [d * (.8 * w[i] - .55 * o[i] + .2 * n[i]) for i in range(3)]
cams = [path(i / 40) for i in range(38)]

def num(s, d=None):
    try: return float(s)
    except ValueError: return d

def pack(rows, name):
    rows.sort(key=lambda r: r[4])
    U, V, R, M, C = array.array("H"), array.array("H"), array.array("H"), bytearray(), bytearray()
    for x, y, z, d, m, ci in rows:
        s = abs(x) + abs(y) + abs(z); u, v = x / s, y / s
        if z < 0: u, v = (1 - abs(v)) * (1 if u >= 0 else -1), (1 - abs(u)) * (1 if v >= 0 else -1)
        U.append(round((u * .5 + .5) * 65535)); V.append(round((v * .5 + .5) * 65535))
        R.append(max(0, min(65535, round((math.log2(d) + 1) / 16 * 65535))))
        M.append(max(0, min(255, round((m + 1.5) / .05)))); C.append(max(0, min(255, round((ci + .4) / 2.6 * 255))))
    if sys.byteorder == "big": [a.byteswap() for a in (U, V, R)]
    b = b"HYG4" + struct.pack("<I", len(rows)) + U.tobytes() + V.tobytes() + R.tobytes() + bytes(M) + bytes(C)
    open(os.path.join(out, name), "wb").write(b)
    print(name, len(rows), "stars", len(b), "bytes,", len(gzip.compress(b, 9)), "gzipped")

core, more = [], []
with gzip.open(src, "rt", encoding="utf-8", newline="") as f:
    for s in csv.DictReader(f):
        d, m, M = num(s["dist"]), num(s["mag"]), num(s["absmag"])
        if s["proper"] == "Sol" or not d or d >= 90000 or m is None or M is None: continue   # 100000 means "distance unknown"
        ra, de = math.radians(num(s["ra"]) * 15), math.radians(num(s["dec"]))
        x, y, z = d * math.cos(de) * math.cos(ra), d * math.cos(de) * math.sin(ra), d * math.sin(de)
        best = min([m] + [M + 5 * math.log10(max(.05, math.dist((x, y, z), c)) / 10) for c in cams])
        row = (x, y, z, d, m, num(s["ci"], .6))
        if best <= 6.5: core.append(row)
        elif best <= 7.5: more.append(row)
pack(core, "stars.bin"); pack(more, "stars-more.bin")
