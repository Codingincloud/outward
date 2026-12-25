# Outward

Scroll to leave the Earth. You go past the Moon and Saturn, through the stars of Orion, and stop
above the Milky Way.

**Open it: https://prashant-ghimire.com.np/outward/**

![The Milky Way with the place of the Sun marked](docs/galaxy.jpg)

| ![The far side of the Moon with the Earth behind it](docs/moon.jpg) | ![Saturn from behind, with light coming through the rings](docs/saturn.jpg) |
|---|---|

Sizes, distances and star positions are real. Orion looks flat from here, but when you fly past it
you can see that its stars are at very different distances: Bellatrix is about 250 light years away
and Alnilam about 2,000.

The Milky Way is a model, since nobody has been outside to take a photo. The arms follow measured
distances and the far side is partly a guess. The Credits button on the page says what else is not
literal.

## Run it

```bash
git clone https://github.com/Codingincloud/outward.git
cd outward
python -m http.server 8000
```

Then open http://localhost:8000. There are no libraries and no build step: the scenes are written
directly in WebGL. If a computer can't run it, or motion is turned off, the page shows still
pictures of the same trip.

## Files

| File | What is in it |
|---|---|
| `outward.js` | the camera path, the scrolling and the text |
| `scenes/moon.js`, `saturn.js`, `stars.js`, `galaxy.js` | one scene each |
| `scenes/point.js` | the single point of light that joins two scenes |
| `tools/` | the Python scripts that packed the star list and Saturn's rings |

## Sources

- Moon: NASA's CGI Moon Kit
- Earth: NASA Blue Marble
- Saturn: Solar System Scope, CC BY 4.0, changed
- Stars: HYG 4.4 by David Nash, CC BY-SA 4.0. The packed `stars*.bin` files have the same licence.
- Milky Way arms: Reid and others, 2019. Bar: Wegg and others, 2015.
- Typeface: National Park, OFL

There is a licence note beside each data file.
