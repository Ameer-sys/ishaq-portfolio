# Ishaq Ishaq Nasiru — portfolio

Professional developer portfolio with Minecraft-inspired details for Ishaq Ishaq Nasiru (Ameer), Computer Science
at Conestoga College, Waterloo.

Live: https://ameer-sys.github.io/ishaq-portfolio/

## What's on the page

- Hero with portrait over a live pixel-art sky (`sky.js`): sun height, sky colour and lighting follow the
  visitor's clock (computed for Waterloo's latitude), the moon shows its real phase, plus stars, the Milky Way,
  the Big Dipper, shooting stars, moving water and drifting clouds.  Preview any time with `?hour=19.5`
  or by clicking the sky tag in the hero
- Page background (`world.js`): scrolling digs down through a block world: grass and dirt under the hero,
  stone with ores and torch-lit caves, deepslate with glowing diamond and redstone, then bedrock and lava.
  Parallax, dimmed behind the content column, pauses when off screen
- Hero portrait glitch (`portrait-fx.js`): every 9 to 15 seconds, and on hover or tap, the photo jolts, the face
  alone breaks into End-coloured blocks with a flicker of code, and the eyes glow red, then it snaps back
  (about 1 s; off for reduced motion). Face and eye positions are measured on the headshot at the top of the file
- Four featured projects, plus a filterable grid of every build; each opens a detail
  dialog with role, team, stack and links (shareable as `#project-<id>`, e.g. `#project-nexus`)
- Experience log: leadership, hackathons and awards, work, education
- Skills inventory with tooltips showing where each tool was used
- "Mine the stack" canvas mini-game
- Contact form (FormSubmit) and direct links
- Hotbar navigation: press **1–7** to jump between sections; day/night theme toggle

## Editing content

Everything — projects, experience, skills, highlights — lives in
[`data/portfolio-data.js`](data/portfolio-data.js). Add a project object to `projects`
and it shows up in the grid, the filters and the skill tooltips automatically.
Set `featured: true` to promote it to the top four.

Project images go in `assets/projects/`, tech logos in `assets/icons/`
(from [Devicon](https://devicon.dev) and [Simple Icons](https://simpleicons.org)).

## Run locally

No build step.

```sh
python -m http.server 4173
# open http://127.0.0.1:4173
```

Check it in a browser (needs `npm i -D playwright`):

```sh
node scripts/verify-browser.cjs
```

## Credits

Fonts: Bricolage Grotesque, Atkinson Hyperlegible Next and Pixelify Sans (SIL Open Font License), self-hosted
in `assets/fonts/`. Minecraft is a trademark of Mojang; this site is an independent,
fan-inspired design and isn't affiliated with Mojang or Microsoft.

## Deploying changes

GitHub Pages lets browsers cache CSS and JS for about 10 minutes. When you change `styles.css`
or any script, bump the `?v=` value on its tag in `index.html` (all of them share one value) so
visitors get the new version straight away.
