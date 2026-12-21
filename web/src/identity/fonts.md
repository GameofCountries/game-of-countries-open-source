# Fonts: Manifest

All facts below were read from the downloaded npm packages: version from package.json, licence from the LICENSE file, axes and features from the woff2 file itself (fontTools), size from the file on disk (1 KB = 1,024 bytes).

## Pathway Extreme

- CSS family name: `'Pathway Extreme Variable'`, style normal
- Role: Headings, tabs and labels (condensed, 75% width, capitals) and running text (100% width)
- Package: `@fontsource-variable/pathway-extreme` version 5.3.1
- Licence, as read from the package's LICENSE file: SIL Open Font License, Version 1.1. Its first line: "Copyright 2019 The Pathway Extreme Project Authors (https://github.com/etunni/Pathway-Variable-Font)"
- Variable axes in the file: wght 100–900, wdth 75–100
- Weights used: 400, 500, 600 at 100% width; 650, 700, 800 at 75%
- OpenType features present (of those relevant here): frac, pnum, tnum
- Latin woff2: `pathway-extreme-latin-wdth-normal.woff2`, 58,392 bytes (57.0 KB)

## Martian Mono

- CSS family name: `'Martian Mono Variable'`, style normal
- Role: Every figure: totals, values, shares, distances, counts (87.5% width)
- Package: `@fontsource-variable/martian-mono` version 5.3.1
- Licence, as read from the package's LICENSE file: SIL Open Font License, Version 1.1. Its first line: "Copyright 2020 The Martian Mono Project Authors (https://github.com/evilmartians/mono)"
- Variable axes in the file: wght 100–800, wdth 75–112.5
- Weights used: 400, 500, 600, 700
- OpenType features present (of those relevant here): frac
- Latin woff2: `martian-mono-latin-wdth-normal.woff2`, 38,492 bytes (37.6 KB)

## Loading

The app loads the two Latin variable fonts through `@font-face` in
[`tokens.css`](tokens.css). The files and their licences are in [`fonts/`](fonts/).
They total 96,884 bytes (94.6 KB) and cover all 197 country names in the 2024
edition. No separate font installation is needed.

The system font supplies missing glyphs such as →, ▾, ▴ and ₂. The direction
arrows in the guess rows are SVG. Emoji use the device’s emoji font.
