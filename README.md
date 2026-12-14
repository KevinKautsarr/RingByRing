# Ring by Ring

**Lingkar Waktu**: a 3D scrolling story about the life of a single tree, from seed to fallen log.

**Live:** [ringbyring.vercel.app](https://ringbyring.vercel.app)

![The last chapter, Full Circle: the fallen trunk has become a home for a squirrel, a mouse and a frog on the floating island, with mountains, rivers and dragons in flight, and the dragon you can ride asleep on the neighbouring island](docs/images/full-circle.webp)

## The story

Scroll, and a tree's whole life passes by on a small island floating above a hazy world.

| | Chapter | What happens |
|---|---|---|
| 1 | Ring by Ring | A bird carries a seed to the island. |
| 2 | The Seed | The soil splits open: the seed waits underground for rain. |
| 3 | The Sprout | The root goes first, then the shoot hooks up toward the light. |
| 4 | Growing | Years pass in seconds; the trees on the other islands grow too. |
| 5–8 | Spring, Summer, Autumn, Winter | Blossoms, shade, falling leaves, snow, and the animals that move in. |
| 9 | The Storm | Lightning brings the old tree down. |
| 10 | A New Home | Moss, fungi, beetles, a mouse, a frog and a new seedling move into the log. |

Hotspots explain the real biology along the way: seed dormancy, why roots go first, why leaves turn, how old trees fall. Every chapter can be explored: drag to look all the way around, or tap the animals.

## The world

Everything around the island is generated in code:

- **Archipelago:** floating islands of lifted earth, near and far, some joined by mossy roots (one of them to our island). Their trees grow and change with our seasons.
- **The world below:** a round world with forests, lakes, one connected river network running out to the horizon, and mountains whose colours blend from forest to rock to snow.
- **Weather:** rain and snow fall on the island and drift as veils far away.
- **Life:** flocks of birds circling the island and the mountains, and a low-poly dragon with an 86-bone skeleton that roams the sky in the bright seasons.

## Tech

- [three.js](https://threejs.org) r187 for rendering, [GSAP](https://gsap.com) ScrollTrigger for the scroll timeline, built with [Vite](https://vite.dev).
- The island, tree and animals are modelled with Python scripts in [Blender](https://www.blender.org), run headless and exported as GLB (`scripts/blender`).
- The environment, weather, birds and dragon are procedural and seeded, so the same seed always builds the same world.
- Tests with [Vitest](https://vitest.dev) and jsdom.
- Respects `prefers-reduced-motion`.

## Running it

```bash
npm install
npm run dev       # local dev server
npm test          # test suite
npm run build     # production build in dist/
```

Optional:

```bash
npm run assets    # rebuild the GLB models with Blender (needs Blender 5.x installed)
npm run stills    # regenerate the still images
```

Open `http://localhost:5173/?debug` for a debug panel to jump between chapters.

## Deploying

The project deploys to [Vercel](https://vercel.com) as a Vite app. `vercel.json` sets the build command (`npm run build`) and output folder (`dist`). No environment variables are needed.

## License

The code is released under the [MIT License](LICENSE).

Third-party software keeps its own license:

- three.js, Vite and Vitest: MIT
- GSAP: the standard GSAP license
- Fraunces and Inter fonts (via Fontsource): SIL Open Font License 1.1
