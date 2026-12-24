/**
 * The nusacode-studio skill, as text so every build of the server carries it. StudioSkills writes
 * it into NusaCode's skills folder. player.js speaks the file preview's scroll messages
 * (FILE_PREVIEW_SCROLL_SCRIPT in packages/shared/src/htmlRender.ts); change the two together.
 */
export const STUDIO_SKILL_FILES: Readonly<Record<string, string>> = {
  "SKILL.md": `---
name: nusacode-studio
description: Make a video in code inside NusaCode Studio, with a live preview next to the chat. Use when a prompt names this skill or a Studio folder (videos/<name>/), or asks for a launch video, motion piece, reel or explainer made in code. Holds two ready looks (photographed 3D sets, moving screen prints), the player the preview needs, direction rules and the MP4 render script.
---

# NusaCode Studio

NusaCode writes this folder and replaces it when Studio starts a video. To change it, copy it under another name.

The user watches \`videos/<name>/index.html\` in a panel beside the chat while you work. The panel reloads by itself whenever that page, or any file the page loads, changes. Your job is to have something worth watching there early and to keep it working.

## Another skill was named too

If the prompt names a second skill, that skill decides the look, the story and the tools. This one still decides where the preview lives:

- The skill draws in an HTML page or canvas: make that page follow the contract below.
- It renders some other way (Remotion, Python, Blender): put drafts in the folder as MP4 and make \`index.html\` a page with one full-size \`<video controls src="draft.mp4">\`. Replace it at every draft.
- It checks a page through \`window.studio\` (Motion Studio: \`shoot.py\`, \`motion.py\`): build with \`window.film\` as below and run its scripts on \`index.html\` as they are. \`player.js\` provides \`window.studio\` from the film and hides itself for them. For the motion checks give the film \`probe(t)\`, \`contacts\` and \`hits\`. Leave its \`stage.html\` out.

## Start

1. Choose the look. It decides how good the film can get, so do not draw things some other way out of habit:
   - \`3d\`: something that can stand on a table: food, drink, a bottle, a box, a gift. It is photographed, with real light and focus.
   - \`print\`: a name to remember: a stall, an event, a sale, a tip. A bold screen print that moves.
   - \`free\`: only when the user asks for another style, a second skill decides it, or the film shows a real interface. An empty canvas.
2. Run this before you plan or read anything else, with the prompt's folder and size and the film's length in seconds:

   \`node <this skill>/scripts/start.mjs videos/<name> 1080x1920 15 3d\`

   It makes the folder, and the preview plays from then on. You only edit \`film.js\`. You do not need to open the other files in it.
3. Read [references/look-3d.md](references/look-3d.md) or [references/look-print.md](references/look-print.md), and [references/direction.md](references/direction.md). Write the direction in your reply, a few lines. A brief in the prompt has settled most of it. Ask the user only about what you cannot decide, once.
4. Build in \`film.js\`, one shot per edit, and save each one before you think about the next. After each pass say what changed and at which second.
5. Look at your own frames: \`node <this skill>/scripts/render.mjs videos/<name> --stills 0.5,2,4.5\` puts up to 8 moments side by side in \`videos/<name>/review/stills.jpg\`. Open it. One time alone gives a larger picture, for detail. Lines that start with FIX are plain mistakes it found; none may be left. Judge the rest by the end of direction.md, and go round at least three times.
6. Render: \`node <this skill>/scripts/render.mjs videos/<name>\` writes \`videos/<name>/final.mp4\`. Link the file in your reply. A 3D film takes a few minutes, so run it once, when the stills are good.

\`render.mjs\` needs Node 22 or later, ffmpeg, and Chrome, Edge or Chromium. It installs nothing. If one is missing, tell the user which and how to get it; do not install system software yourself.

## Work in small steps

One reply has a length limit, and your thinking counts toward it. A reply that plans the whole film in detail is cut off, and everything in it is lost. So keep thoughts short and put them in the file:

- Never work out exact positions in your head. Put something on screen, render a still, look, and move it.
- Write at most one shot in one edit. Draw a thing that returns, such as a cup, once as a function.
- Stuck on a detail for more than a few lines? Take the simplest version, go on, and come back to it.
- Every picture you open stays in this chat, which holds about 10 MB in all; past that, every reply fails. \`stills.jpg\` is small enough. Shrink anything else over 500 KB before you open it: \`ffmpeg -i in.png -vf scale=1280:-2 -q:v 6 small.jpg\`.

## The contract

\`film.js\` sets one object, before \`player.js\` runs:

\`\`\`js
window.film = {
  width: 1080,
  height: 1920,
  fps: 30,
  duration: 12, // seconds
  audio: null, // or "audio/mix.mp3"
  shots: [{ at: 0, name: "Messy wallet" }, { at: 4.5, name: "It folds" }], // seconds each shot starts; the template adds its draw(t)
  async load() {}, // optional: fonts, images
  render(t) {}, // draw the frame at t seconds
};
\`\`\`

- \`render(t)\` depends on \`t\` alone. No timers, no \`Date.now()\`, no \`Math.random()\`, no CSS animations, no state carried from the last frame. The user scrubs backwards and the MP4 is made out of order; use \`studio.hash(n)\` from \`assets/camera.js\` for randomness.
- Draw into \`#stage\`. It is a \`<canvas>\` in the template; in a \`free\` film a \`<div>\` with DOM or SVG inside works too.
- The typeface \`Bricolage\` (weights 200 to 800) is there already.
- The page runs sandboxed. It can load \`.js\`, \`.css\`, images, fonts, audio and video from its own folder. It cannot load \`.json\`, use storage or read files above the folder, so put data in a \`.js\` file.
- Copy fonts, images and libraries into the folder. A CDN link breaks the render offline.
- Leave \`player.js\` as it is. It adds the play bar, keeps the playhead when the page reloads, and hides itself for the render.
- List every shot in \`shots\`, in the user's language and in two or three words. The play bar is cut there and shows the name, so the user can say "make the fold slower". Keep it in step with the film.
- When the user gives a time ("at 0:07 the text is too fast"), it is the time shown in the play bar.

## References

The prompt may name references: pictures attached to it, or a link to a video. They show what the user likes. Look at every one before you draw, then say in two or three lines what you take from it: palette, type, framing, pace, how one shot joins the next.

- Take the manner, not the material. No footage, characters, logos, music or whole scenes from it.
- For a link, use what is already here: a browser tool, or an installed downloader with ffmpeg. Keep anything you save in \`videos/<name>/reference/\`, look at frames across its whole length and note where it cuts. Install nothing for this.
- If you cannot see it, say so at once and ask for two or three screenshots. Never describe a reference you have not seen.

## Sound

Mix to one file and set \`audio\`. The preview plays it and the render adds it. Use music and effects the user may publish, and write their source and licence in \`videos/<name>/CREDITS.md\`. No audio is better than audio of unknown origin.

## Direction and camera

- [references/direction.md](references/direction.md): what makes it good, and what makes it slop. Read it for every video.
- [references/camera.md](references/camera.md): real parallax from flat layers: pull back, crane, dolly zoom, landing jolt. Read it when a \`free\` film moves; the 3D look has its own camera.
`,
  "references/look-3d.md": `# The 3D look

Use it for something you can put on a table: food, drink, a bottle, a box, a tool, a gift. \`scene3d.js\` photographs a small set you describe, with real light, focus, glass and liquid. You never write a shader, and you do not need to open \`scene3d.js\`.

Sizes are about 1: a bowl is 2 wide and 1 high. x is right, y is up, z comes toward the camera, the ground is y = 0. Each shot is one \`scene3d({...})\`; its \`draw\` goes in \`shots\` and its \`ready\` in \`load()\`.

\`\`\`js
const soup = scene3d({
  set: "morning",
  ground: { finish: "cloth", color: "#39566b" },
  things: [
    { is: "turned", id: "bowl", profile: [[0.45, 0], [0.5, 0.1], [0.95, 0.35], [1.25, 0.75], [1.32, 1]], wall: 0.07, finish: "ceramic", color: "#e9dfca", bands: [{ from: 0.93, color: "#2c4a63" }] },
    { is: "liquid", in: "bowl", finish: "clear", color: "#d98e2b", level: (t) => 0.66 + 0.1 * ease.in_out(1.3, 5, t), pour: [-0.2, 0.1], ripple: (t) => (t < 1.3 ? 0 : 1) },
    { is: "stream", at: [-0.2, 0, 0.1], width: 0.05, color: "#d98e2b", finish: "gloss", top: 6, end: (t) => (t < 0.9 ? 9 : Math.max(0.66, 3.4 - 14 * (t - 0.9) ** 2)) },
    { is: "turned", id: "mug", at: [-1.9, 0, -1.4], profile: [[0.4, 0], [0.45, 0.05], [0.45, 0.95]], wall: 0.06, finish: "stoneware", color: "#c96f4a", handle: { y: 0.5, size: 0.24 } },
  ],
  steam: { at: [0, 1, 0], amount: 0.4 },
  camera: [
    { t: 0, eye: [-1.4, 2.2, 3.3], look: [-0.6, 0.9, 0], focus: [0, 0.9, 0.5] },
    { t: 5, eye: [-1, 1.9, 2.8], look: [-0.6, 0.9, 0], focus: [0, 0.9, 0.5] },
  ],
  titles: [{ text: "Sup Hangat", x: 96, y: 810, size: 112, in: 2.5 }],
});
\`\`\`

- \`set\`: \`dusk\` (rainy window, warm lamp), \`morning\` (sun through a garden window), \`studio\` (one plain coloured backdrop: \`wall: "#hex"\` and the same ground colour), \`night\` (blue and pink neon). \`brightness: 1.1\` lifts it.
- \`things\`, each with \`at: [x, y, z]\`, \`turn\`, \`tilt\`, \`lean\` in degrees, \`color\` and \`finish\`:
  - \`turned\`: anything made on a wheel or lathe: cup, jar, bottle, bowl, plate, lid, can, candle, lamp, a honey dipper. \`profile\` lists [radius, height] from the bottom up, 5 to 9 points, smoothed for you (\`sharp: true\` keeps corners). \`wall\` makes it hollow. \`bands\` paint it by height. \`label: { from, to, wide: 2, color: "#f3ead6", lines: [{ text, y: 0.4, size: 0.25, color, weight }] }\` prints a label on its front: \`from\` and \`to\` are heights on the thing, \`y\` and \`size\` are parts of the label, \`wide\` is how far round it goes (6.2 is all the way).
  - \`liquid\`: \`in: "<id>"\` of a hollow turned thing, \`level\`, and if you like \`pour: [x, z]\`, \`ripple\`, \`foam\`.
  - \`stream\`: liquid falling at \`at\`, from \`top\` down to \`end\`. \`coil: true\` for thick ones, such as honey or chocolate. Nothing solid may be in its way: take the lid off.
  - \`box\` (\`size: [w, h, d]\`, \`round\`, also takes a \`label\`), \`ball\` (\`size: [rx, ry, rz]\`, \`at\` is its centre), \`rod\` (\`from\`, \`to\`, \`width\`), \`ring\` (\`size\`, \`width\`).
- \`finish\`: matte, ceramic, stoneware, plastic, wax, metal, polished, wood, stone, cloth, gloss, coffee, glass (thin and clear, needs \`wall\`), clear (liquid you see through: honey, tea, oil, juice; \`depth: 2\` makes it deeper), glow (\`power\`).
- Any number, and any \`at\`, may be a function of \`t\`, the seconds since the shot began. \`ease.in_out(a, b, t)\` goes smoothly from 0 to 1 between two times; \`ease.land(t, at)\` arrives with a small overshoot.
- \`titles\`: x and y are the top left corner in film pixels, \`size\` in pixels, \`in\` and \`out\` in seconds.

## What makes it look expensive

- The product is the hero: 60 to 90 % of the frame's height, and it may be cropped. If you see much empty table, go closer (\`zoom\` 2 to 3.2).
- Product on one side, words on the other, nothing touching. The name is at least a tenth of the frame's width per four letters.
- Two or three supporting things at most, that belong to it, partly behind or in front and out of focus. Each one stands on something.
- Keep the event simple: it pours, fills, steams, turns, opens, or the light changes. Do not fake splashes, ribbons or swirls with rings and balls; they look like rubber hoses. If the brief asks for one, pour instead, and say so.
- One thing happens, at one moment: still before it, then the name appears and holds for at least 2 seconds.
- The background is never the colour of the product. A warm product wants a cool or dark set, or a strong plain colour.
- From shot to shot, change the distance or the angle clearly: a close detail, then the whole, or from above, then from the side.
`,
  "references/look-print.md": `# The print look

Use it for a name people should remember: a stall, an event, a sale, a launch, a tip. It looks like a screen print that moves: flat ink, hard shadows, huge shapes, paper grain. You compose and animate; \`print.js\` keeps the look. You do not need to open it.

You get 3 to 5 named inks and nothing else: no gradient, no glow, no transparency. Each shot is one \`printed({...})\`; its \`draw\` goes in \`shots\` and its \`ready\` in \`load()\`. \`P.W\` and \`P.H\` are the frame.

\`\`\`js
const orange = printed({
  width: W,
  height: H,
  colors: { ground: "#1f6f63", deep: "#17544b", ink: "#14231f", cream: "#f3e3bf", orange: "#f08a24" }, // the dark one is also the shadow
  draw(P, t) {
    const X = 1330, Y = 560;
    P.ground("ground");
    P.rays(X, Y, "deep", { turn: t * 0.08 });
    P.at(X, Y, { scale: land(t, 0.1), turn: (1 - land(t, 0.1)) * -60 + t * 3 }, () => {
      // half an orange, larger than the frame; its segments are the spokes of a wheel
      P.disc(X, Y, 600, "orange", 56);
      P.disc(X, Y, 540, "cream");
      for (let i = 0; i < 9; i++) P.at(X, Y, { turn: i * 40 }, () => P.blob([[X, Y - 60], [X + 175, Y - 430], [X, Y - 530], [X - 175, Y - 430]], "orange"));
    });
    P.at(60, 480, { dx: -1100 * (1 - land(t, 0.45)) }, () => P.word("PERAS", 62, 480, 260, "cream", { depth: 22 }));
    P.at(74, 968, { dy: 400 * (1 - land(t, 0.75)) }, () => P.word("Jus jeruk, tiap pagi", 74, 968, 66, "cream"));
  },
});
\`\`\`

- \`P.disc(x, y, r or [rx, ry], ink, depth)\`, \`P.ring(x, y, r, width, ink, fromDeg, toDeg, depth)\` (0 is up, clockwise), \`P.bar(x1, y1, x2, y2, width, ink, depth)\`, \`P.blob([[x, y], ...], ink, depth)\` a smooth closed shape, \`P.poly([[x, y], ...], ink, depth)\`, \`P.shape((c) => { c.moveTo... }, ink, depth)\` any path.
- \`depth\` is a solid dark side, 15 to 60 px, down and to the left. Give it to the main things only.
- \`P.word(text, x, y, capitalHeight, ink, { depth, weight, align })\`: x is the left edge, y the baseline. It returns the width.
- \`P.strokes(t, ink, { count, angle, speed })\`, \`P.rays(x, y, ink, { count, turn })\`.
- \`P.inside((c) => path, () => { draw })\` cuts what you draw to a shape. \`P.at(x, y, { scale, turn, dx, dy }, () => { draw })\` moves it.
- \`land(t, at)\` goes from 0 to 1 fast with a small overshoot; \`glide(t, a, b)\` goes smoothly; \`P.hash(n)\` is a fixed random number from 0 to 1.

## What makes it a good poster

- One giant object, 80 to 130 % of the frame's height, cropped by the edge, on one side. Draw it simply: 5 to 12 flat shapes. Straight from above or straight from the side is strongest.
- One idea that makes someone look twice: two things that share a shape, or something seen inside something else.
- Lettering is a second object: the name 250 to 450 px high on the other side. It may touch the object but stays readable.
- Every ink does a job. Light on strong, or dark on light. Take the ground from the subject, not from this example.
- Things arrive one after another, 0.2 to 0.35 s apart, with \`land\`. Then hold for 2 seconds with one small movement left.
- From shot to shot, swap the ground colour or the side the object stands on.
`,
  "references/direction.md": `# Direction

Decide these before drawing and write them down, a line each. Check them again on the stills and before the final render.

1. **Look.** \`3d\`, \`print\` or \`free\`, and why it suits this subject. One look and one palette for the whole film: three main colours and one light one, as hex values, taken from the subject itself. An accent has one job.
2. **The idea.** One sentence that makes this film belong to this subject and no other. "A shoe turns round" is not an idea; "the sole is the map of the city it was made for" is.
3. **The one moment.** The peak people remember, about two thirds of the way in. Hold back for a second before it, release in 6 to 10 frames, let it settle, then hold the closing words still for at least 2 seconds.
4. **The pictures.** One line per shot: what fills the frame, from where it is seen, and how that differs from the shot before.

Fewer shots, made well. Two to four carry 10 to 20 seconds. One strong shot beats six weak ones.

## What makes a frame weak

These are what people call slop. When you see one on your stills, change the composition; more detail does not save it.

- **A small thing in the middle of nothing.** Go closer, crop it, put it on one side.
- **The same picture again.** Every shot with its subject in the same place at the same size.
- **Murk.** A brown, grey or navy blur as the background. The ground is a decision: a real place or one strong colour.
- **Clip art.** Objects shaded by hand with gradients and shiny spots. Use the 3D look for real things, or flat ink for drawn ones.
- **Filler.** Glowing dots, floating particles, light rays or thin lines that belong to nothing.
- **Words that whisper.** A small name in a corner, thin type, words over a busy part.

## Text

- About 0.3 s per word, at least 1 s. Seven words or fewer at a time. If it wraps, shorten it.
- Nothing crosses text while it is being read.
- Check the spelling against the user's words, letter by letter.

## By kind of video

- **Launch video (20-60 s).** What it is and who it is for within 3 s. One connected example that proves the claim, shown in the real product. End on the name and one action.
- **Reel (10-45 s, 9:16).** The first second already moves and raises a question. Text inside the middle 80 % of the width, away from the top and bottom 15 %, where apps draw their buttons. It works without sound. Something new every 2-4 s.
- **Explainer (30-120 s).** One question, answered in steps. The picture shows the evidence while the words name it. Check every fact and credit the source.

## Real products

Use the real interface, logo and names, from files the user gives you or the official source. Do not invent numbers, quotes or features.

## Before you render

Open the stills and answer honestly, for each one: would a designer at a good agency put this in their portfolio? If the answer is "it works" or "it is fine", it is no. Name the weakest frame and change its composition. Do this at least three times. Then render.
`,
  "references/camera.md": `# Camera moves in 2.5D

The world is a stack of flat layers, each at a depth \`z\` (bigger is further). One camera has a position \`x, y, z\`, a focal length \`f\`, a \`roll\` in degrees and optional depth of field. A layer at depth \`z\` is drawn at scale \`f / (z - cam.z)\`, so sideways moves shift near layers more than far ones, and moving \`z\` is a true push or pull.

\`camera.js\` is already in the video folder and loaded before \`film.js\`. Its helpers are on \`window.studio\`.

\`\`\`js
const { cam, plane, kf, drift, jolt, dollyF, pullLog, io3, seg, lerp } = studio;

function shot(ctx, t) {
  const [dx, dy] = drift(t, 12);
  const c = cam({ x: dx, y: dy, z: lerp(400, 640, io3(seg(t, 0, 3))), f: 600, focus: 1000, dof: 4 });
  // far to near; each callback draws in the layer's own units, with 0,0 at the centre
  plane(ctx, c, 6000, () => drawSky(ctx));
  plane(ctx, c, 1800, () => drawWall(ctx));
  plane(ctx, c, 1000, () => drawSubject(ctx));
  plane(ctx, c, 700, () => drawForeground(ctx));
}
\`\`\`

## Setting up

- Use one \`f\` per film (600 for a 1080-wide frame). Move the camera instead of changing \`f\`; a zoom alone looks flat.
- To show a layer at scale \`s\`, put the camera at \`z - f / s\`. Subject at 1000, \`f\` 600, camera at 400: drawn 1:1.
- Parallax needs spread. Have at least one layer far behind the subject and one in front of it.
- Draw big. A pull back shows ten times more world, so backgrounds must reach ten times further. Check the edges at the end of the move.
- A layer closer than 60 units fades out and is gone at 12, so the camera can fly through a window.

## Moves

- **Pull back.** \`z = subject - pullLog(io3(k), near, far)\`. Log space keeps it one steady move instead of a crawl and then a rocket.
- **Crane.** A large \`y\` travel that overlaps the pull back. Add \`settle(t, landTime)\` times the travel, so it bobs once.
- **Landing.** \`const [jx, jy, jr] = jolt(t, hitTime, amp)\`, added to x, y and roll. 10 is soft, 14-18 a hit, 30 the biggest moment. Divide by the subject's scale on close shots.
- **Dolly zoom.** Ease \`z\` forward and set \`f = dollyF(subjectZ, z, scale)\`: the subject keeps its size while the room stretches. Keep it 2.5-3 s. It needs layers well behind the subject.
- **Track.** One \`kf(t, [[time, value], ...])\` per axis, with each key on a word or a beat.
- **Hand-held.** Add \`drift(t, 10)\` to every shot so no hold is frozen.

## Rules

- Ease every key with \`io3\`. Use \`back\` or \`spring\` for things that pop in. Never linear.
- Keep roll under 3 degrees except on a hit.
- Depth of field: \`dof\` 2-7 on close shots, 0 on wide ones. Blurring large layers is slow.
- Time comes from the voice or the beat. Keep cue times in one table and read every shot from it, so a re-timed line moves the picture with it.
`,
  "assets/index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Untitled video</title>
  </head>
  <body>
    <canvas id="stage"></canvas>
    <script src="font.js"></script>
    <script src="camera.js"></script>
    <script src="scene3d.js"></script>
    <script src="print.js"></script>
    <script src="film.js"></script>
    <script src="player.js"></script>
  </body>
</html>
`,
  "assets/film-3d.js": `// The film, made of 3D shots. Each shot is one set that scene3d.js photographs. Read references/look-3d.md.
const W = 1920;
const H = 1080;

const first = scene3d({
  set: "studio",
  wall: "#2f5d50",
  ground: { finish: "matte", color: "#2f5d50" },
  things: [
    { is: "turned", id: "vase", profile: [[0.34, 0], [0.62, 0.3], [0.66, 0.7], [0.34, 1.25], [0.3, 1.5], [0.4, 1.66]], wall: 0.05, finish: "stoneware", color: "#e2cfae" },
  ],
  camera: [
    { t: 0, eye: [-0.5, 1.5, 4.4], look: [0, 0.82, 0], zoom: 2.3 },
    { t: 4, eye: [-0.2, 1.4, 4], look: [0, 0.82, 0], zoom: 2.3 },
  ],
});

// One entry per shot. draw(t) gets the seconds since the shot began.
const shots = [{ at: 0, name: "First draft", draw: first.draw }];

window.film = {
  width: W,
  height: H,
  fps: 24,
  duration: 4,
  audio: null,
  shots,
  load: () => Promise.all([first.ready]),
  render(t) {
    const shot = shots.findLast((entry) => entry.at <= t) ?? shots[0];
    shot.draw(t - shot.at);
  },
};
`,
  "assets/film-print.js": `// The film, made of moving posters. Each shot is one composition that print.js prints. Read references/look-print.md.
const W = 1920;
const H = 1080;

const press = {
  width: W,
  height: H,
  colors: { ground: "#d93a1a", deep: "#a82410", ink: "#2a0f0b", cream: "#f4ddb8", blue: "#8fb9c4" },
};
const first = printed({
  ...press,
  draw(P, t) {
    P.ground("ground");
    P.rays(W / 2, H / 2, "deep", { turn: t * 0.1 });
    P.at(W / 2, H / 2, { scale: land(t, 0.1) }, () => P.disc(W / 2, H / 2, Math.min(W, H) * 0.36, "cream", 40));
  },
});

// One entry per shot. draw(t) gets the seconds since the shot began.
const shots = [{ at: 0, name: "First draft", draw: first.draw }];

window.film = {
  width: W,
  height: H,
  fps: 30,
  duration: 4,
  audio: null,
  shots,
  load: () => Promise.all([first.ready]),
  render(t) {
    const shot = shots.findLast((entry) => entry.at <= t) ?? shots[0];
    shot.draw(t - shot.at);
  },
};
`,
  "assets/film.js": `// The film. render(t) draws the frame at t seconds and depends on t alone.
const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const W = 1080;
const H = 1920;

// One entry per shot. draw(t) gets the seconds since the shot began. Write them one at a time.
const shots = [
  {
    at: 0,
    name: "First draft",
    draw(t) {
      const k = Math.min(t / 0.8, 1);
      ctx.globalAlpha = k;
      ctx.fillStyle = "#f4efe6";
      ctx.font = "600 72px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("First draft on its way", W / 2, H / 2 + (1 - k) ** 3 * 40);
    },
  },
];

window.film = {
  width: W,
  height: H,
  fps: 30,
  duration: 4,
  audio: null,
  shots,
  render(t) {
    ctx.fillStyle = "#101418";
    ctx.fillRect(0, 0, W, H);
    const shot = shots.findLast((entry) => entry.at <= t) ?? shots[0];
    ctx.save();
    shot.draw(t - shot.at);
    ctx.restore();
  },
};
`,
  "assets/player.js": `// NusaCode Studio player: scales #stage to the panel and adds the play bar. Leave it as it is.
(() => {
  const film = window.film;
  const stage = document.getElementById("stage");
  const query = new URLSearchParams(location.search);
  const lastFrame = Math.max(Math.round(film.duration * film.fps) - 1, 0);
  // Only whole frames are drawn, so the preview shows exactly what the MP4 will hold.
  let shown = -1;
  const draw = (t) => {
    const frame = Math.min(Math.round(t * film.fps), lastFrame);
    // The screen refreshes more often than the film; a 3D frame is too dear to draw twice.
    if (film.playing && frame === shown) return undefined;
    shown = frame;
    return film.render(frame / film.fps);
  };

  if (stage instanceof HTMLCanvasElement) {
    stage.width = film.width;
    stage.height = film.height;
  }
  Object.assign(document.body.style, { margin: 0, overflow: "hidden", background: "#000" });
  Object.assign(stage.style, {
    position: "absolute",
    left: 0,
    top: 0,
    width: film.width + "px",
    height: film.height + "px",
    overflow: "hidden",
    transformOrigin: "0 0",
  });
  const loaded = Promise.resolve(film.load?.()).then(() => document.fonts.ready);

  // Motion Studio's shoot.py and motion.py read a page through this.
  window.studio = {
    width: film.width,
    height: film.height,
    fps: film.fps,
    duration: film.duration,
    ready: loaded,
    seek: (t) => film.render(t),
    probe: film.probe,
    contacts: film.contacts,
    hits: film.hits,
    // camera.js keeps its helpers here too.
    ...window.studio,
  };
  if (query.has("capture") || query.has("shoot")) {
    film.capturing = true; // the looks draw at full quality
    window.capture = { film, ready: loaded.then(() => true), draw };
    return;
  }

  // The app's empty stage uses the same margins. Studio's start page asks for a bare still; the
  // window's size cannot tell them apart, because a page can load before its panel is laid out.
  const tile = location.hash === "#still";
  const margin = tile ? 0 : 12;
  const barHeight = tile ? 0 : 56;
  const fit = () => {
    const width = innerWidth - margin * 2;
    const height = innerHeight - margin - barHeight;
    const scale = Math.min(width / film.width, height / film.height);
    const left = margin + (width - film.width * scale) / 2;
    const top = margin + (height - film.height * scale) / 2;
    stage.style.transform = "translate(" + left + "px," + top + "px) scale(" + scale + ")";
    stage.style.borderRadius = tile ? 0 : 6 / scale + "px";
  };
  window.addEventListener("resize", fit);
  fit();
  if (tile) {
    // One frame, from where a film peaks. A canvas this much smaller needs smoothing.
    loaded.then(async () => {
      await draw(film.duration * 0.7);
      if (!(stage instanceof HTMLCanvasElement)) return;
      const small = document.createElement("canvas");
      small.height = 416;
      small.width = Math.round((416 * film.width) / film.height);
      small.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
      const context = small.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(stage, 0, 0, small.width, small.height);
      stage.replaceWith(small);
    });
    return;
  }

  const icon = (shapes, style) => '<svg viewBox="0 0 16 16" aria-hidden="true" style="' + (style ?? "") + '">' + shapes + "</svg>";
  const PLAY = icon('<path d="M5 2.8v10.4a.6.6 0 0 0 .9.5l8.2-5.2a.6.6 0 0 0 0-1L5.9 2.3a.6.6 0 0 0-.9.5z"/>');
  const PAUSE = icon('<rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/>');
  const LOOP = icon(
    '<path d="m11 1.5 2.5 2.5L11 6.5M2.5 7.5V6a2 2 0 0 1 2-2h9M5 14.5 2.5 12 5 9.5M13.5 8.5V10a2 2 0 0 1-2 2h-9"/>',
    "fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round",
  );
  document.head.insertAdjacentHTML(
    "beforeend",
    "<style>" +
      "#bar{position:fixed;inset:auto 0 0;height:56px;box-sizing:border-box;display:flex;align-items:center;gap:12px;padding:0 12px;" +
      "color:#fff;font:12px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;user-select:none}" +
      "#bar button{all:unset;box-sizing:border-box;flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:50%;cursor:pointer;color:#ffffffa6}" +
      "#bar button:hover{background:#ffffff1f;color:#fff}#bar button[aria-pressed=true]{color:#4ed899}" +
      "#bar #play{background:#fff;color:#000}#bar #play:hover{background:#d9fbe9}" +
      "#bar button:focus-visible{outline:2px solid #4ed899;outline-offset:2px}" +
      "#bar svg{width:16px;height:16px;fill:currentColor}" +
      "#line{position:relative;flex:1;min-width:0;height:32px}" +
      "#shots{position:absolute;inset:0;display:flex;align-items:center;gap:3px}" +
      "#shots i{height:4px;border-radius:2px;overflow:hidden;background:#ffffff38}" +
      "#shots i::before{content:'';display:block;height:100%;background:#4ed899;transform:scaleX(var(--done,0));transform-origin:0 0}" +
      "#shot{position:absolute;inset:-3px 0 auto;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:#ffffffa6;font-size:11px;line-height:1.3}" +
      "#line input{all:unset;position:absolute;inset:0;width:100%;height:100%;cursor:pointer}" +
      "#line input::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px #000}" +
      "#line input::-moz-range-thumb{width:12px;height:12px;border:0;border-radius:50%;background:#fff;box-shadow:0 0 0 3px #000}" +
      "#line input:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 3px #000,0 0 0 5px #4ed899}" +
      "#line input:focus-visible::-moz-range-thumb{box-shadow:0 0 0 3px #000,0 0 0 5px #4ed899}" +
      "#bar output span{color:#ffffffa6}" +
      "#problem{position:fixed;inset:12px 12px auto;padding:10px 12px;border-radius:6px;background:#5c1a1a;color:#fff;" +
      "font:13px ui-monospace,monospace;white-space:pre-wrap}</style>",
  );
  document.body.insertAdjacentHTML(
    "beforeend",
    '<div id="problem" role="alert" hidden></div>' +
      '<div id="bar"><button type="button" id="play" title="Space"></button>' +
      '<div id="line"><div id="shot"></div><div id="shots"></div><input type="range" min="0" value="0" aria-label="Time in seconds"></div>' +
      '<output></output><button type="button" id="loop" aria-label="Loop" title="Loop (L)">' +
      LOOP +
      "</button></div>",
  );
  const [problem, button, loop, shotName, line] = ["problem", "play", "loop", "shot", "shots"].map((id) =>
    document.getElementById(id),
  );
  const range = document.querySelector("#line input");
  const clock = document.querySelector("#bar output");
  range.max = lastFrame / film.fps;
  range.step = 1 / film.fps;
  const audio = film.audio ? new Audio(film.audio) : null;

  // The time line is cut where the shots are, so a note can name one.
  const shots = (film.shots ?? []).filter((shot) => shot.at < film.duration).sort((a, b) => a.at - b.at);
  if (!(shots[0]?.at <= 0)) shots.unshift({ at: 0, name: "" });
  const cuts = shots.map(({ at, name }, index) => {
    const end = shots[index + 1]?.at ?? film.duration;
    const mark = line.appendChild(document.createElement("i"));
    mark.style.flex = Math.max(end - at, 0.01) + " 1 0";
    return { at, end, name, mark };
  });

  let time = 0;
  let playing = false;
  let looping = false;
  let ready = false;
  let startedAt = 0;
  let remembered = 0;

  const showProblem = (error) => {
    problem.hidden = false;
    problem.textContent = String(error?.message ?? error);
  };
  window.addEventListener("error", (event) => showProblem(event.message));
  window.addEventListener("unhandledrejection", (event) => showProblem(event.reason));

  const stamp = (t) => Math.floor(t / 60) + ":" + (t % 60).toFixed(1).padStart(4, "0");
  const total = document.createElement("span");
  total.textContent = " / " + stamp(film.duration);
  const show = () => {
    range.value = time;
    clock.replaceChildren(stamp(time), total);
    // The last frame starts one frame before the end, and fills the line.
    const reached = time * (film.duration / (lastFrame / film.fps || 1));
    for (const { at, end, mark } of cuts) {
      mark.style.setProperty("--done", Math.min(Math.max((reached - at) / (end - at), 0), 1));
    }
    const name = cuts.findLast((cut) => cut.at <= time + 0.5 / film.fps)?.name ?? "";
    shotName.textContent = name;
    range.setAttribute("aria-valuetext", stamp(time) + (name && ", " + name));
    if (!ready) return;
    try {
      const drawn = draw(time);
      problem.hidden = true;
      drawn?.catch?.(showProblem);
    } catch (error) {
      showProblem(error);
    }
  };
  const showControls = () => {
    film.playing = playing; // the looks draw a quicker, rougher frame while it runs
    button.innerHTML = playing ? PAUSE : PLAY;
    button.setAttribute("aria-label", playing ? "Pause" : "Play");
    loop.setAttribute("aria-pressed", looping);
  };

  // The panel reloads this page after every change and hands the new page the old one's scroll
  // position. Nothing scrolls here, so that slot carries the player: x is 1 for playing plus 2 for
  // looping, y is the playhead in ms.
  const host = window.parent === window ? null : window.parent;
  const remember = () => {
    remembered = performance.now();
    host?.postMessage(
      {
        jsonrpc: "2.0",
        method: "t3/notifications/file-preview-scroll",
        params: { x: (playing ? 1 : 0) + (looping ? 2 : 0), y: Math.round(time * 1000) },
      },
      "*",
    );
  };
  window.addEventListener("message", ({ source, data }) => {
    if (host === null || source !== host || data?.method !== "t3/file-preview/restore-scroll") return;
    const { x, y } = data.params ?? {};
    if (typeof x !== "number" || typeof y !== "number") return;
    looping = (x & 2) !== 0;
    showControls();
    seek(y / 1000);
    if (x & 1) void play();
  });

  const tick = () => {
    if (!playing) return;
    time = audio && !audio.ended ? audio.currentTime : (performance.now() - startedAt) / 1000;
    if (time >= film.duration) {
      if (!looping) {
        time = lastFrame / film.fps;
        pause();
        return;
      }
      seek(0);
      // Sound that reached its end has stopped by itself.
      if (audio?.paused) void audio.play().catch(pause);
    }
    show();
    if (performance.now() - remembered > 250) remember();
    requestAnimationFrame(tick);
  };
  const pause = () => {
    playing = false;
    audio?.pause();
    showControls();
    show();
    remember();
  };
  const play = async () => {
    if (playing) return;
    if (time >= lastFrame / film.fps) time = 0;
    playing = true;
    showControls();
    if (audio) {
      audio.currentTime = time;
      // A browser may refuse sound until the reader clicks in the page.
      if (!(await audio.play().then(() => true, () => false))) return pause();
    }
    startedAt = performance.now() - time * 1000;
    requestAnimationFrame(tick);
  };
  const seek = (t) => {
    time = Math.min(Math.max(t, 0), lastFrame / film.fps);
    startedAt = performance.now() - time * 1000;
    if (audio) audio.currentTime = time;
    show();
    remember();
  };
  const toggle = () => (playing ? pause() : void play());
  const toggleLoop = () => {
    looping = !looping;
    showControls();
    remember();
  };

  button.addEventListener("click", toggle);
  stage.addEventListener("click", toggle);
  loop.addEventListener("click", toggleLoop);
  let settle = 0;
  range.addEventListener("input", () => {
    film.playing = true;
    seek(Number(range.value));
    clearTimeout(settle);
    settle = setTimeout(() => {
      film.playing = playing;
      show();
    }, 160);
  });
  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === " " && event.target.tagName !== "BUTTON") {
      event.preventDefault();
      toggle();
    } else if (event.key === "l") {
      toggleLoop();
    } else if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && event.target !== range) {
      seek(time + (event.key === "ArrowLeft" ? -1 : 1) / film.fps);
    }
  });

  showControls();
  show();
  loaded.then(() => {
    ready = true;
    show();
  }, showProblem);
})();
`,
  "assets/scene3d.js": `// scene3d.js : photographs a small 3D set. You describe the things on the table; light, focus, glass, liquid and film are done here.
(() => {
const PN = 256, bad = (m) => { throw Error("scene3d: " + m); };
const f = (v) => (Number.isFinite(v) ? v.toFixed(5) : bad(\`expected a number, got \${JSON.stringify(v)}\`));
const v3 = (a) => \`vec3(\${a.map(f).join(",")})\`;
const rgb = (h) => /^#[0-9a-f]{6}$/i.test(h ?? "") ? [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) : bad(\`expected a colour like "#c77b45", got \${JSON.stringify(h)}\`);
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// kind: 0 solid, 1 thin glass, 2 clear liquid. f0: mirror strength, rough: how blurred it is
const FINISH = { matte: { f0: .02, rough: .45 }, ceramic: { f0: .055, rough: .015 }, stoneware: { f0: .05, rough: .07, speckle: 1 }, plastic: { f0: .05, rough: .05 }, wax: { f0: .035, rough: .16, soft: 1 }, metal: { f0: .8, rough: .07, metal: 1 }, polished: { f0: .86, rough: .012, metal: 1 }, wood: { f0: .045, rough: .12, wood: 1 }, stone: { f0: .04, rough: .16, stone: 1 }, cloth: { f0: 0, rough: 1, cloth: 1 }, gloss: { f0: .06, rough: .01 }, coffee: { f0: .035, rough: .006, coffee: 1 }, glass: { f0: .05, rough: 0, kind: 1 }, clear: { f0: .045, rough: 0, kind: 2 }, glow: { f0: 0, rough: 1, glow: 1 } };
const SETS = {
  dusk: { k: 0, expo: 1.75, fog: .10, wall: [.02, .022, .028], amb: [.045, .058, .078], lights: [[[-.42, .62, -.66], [.34, .58, .86], 1.15, 3.2], [[.86, .46, .22], [1, .55, .25], 1.75, 4.5]] },
  morning: { k: 1, expo: 1.12, fog: .06, wall: [.30, .24, .17], amb: [.15, .155, .16], lights: [[[-.62, .52, -.42], [1, .80, .52], 2.5, 9], [[.7, .5, .5], [.55, .72, 1], .5, 2]] },
  studio: { k: 2, expo: 1.2, fog: .34, wall: null, amb: [.20, .20, .20], lights: [[[-.55, .78, .34], [1, .96, .90], 1.75, 2.6], [[.85, .35, -.35], [1, .95, .92], .75, 2.4]] },
  night: { k: 3, expo: 1.7, fog: .16, wall: [.006, .005, .012], amb: [.018, .018, .034], lights: [[[-.75, .42, -.35], [.12, .55, 1], 1.7, 3], [[.8, .36, -.15], [1, .16, .34], 1.7, 3], [[.15, .45, 1], [.86, .9, 1], .75, 2]] },
};
const smoothLine = (p) => { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < 8; k++) { const t = k / 8, u = t * t, w = u * t; o.push([0, 1].map((j) => { const m1 = (c[j] - a[j]) * .42, m2 = (d[j] - b[j]) * .42; return (2 * w - 3 * u + 1) * b[j] + (w - 2 * u + t) * m1 + (3 * u - 2 * w) * c[j] + (w - u) * m2; })); } } o.push(p.at(-1)); return o.map(([r, y]) => [Math.max(0, r), y]); };
// distance to a closed outline, turned round the y axis; the axis itself is no surface
const outline = (pts, rm, y0, y1) => { const d = new Float32Array(PN * PN); for (let j = 0; j < PN; j++) for (let i = 0; i < PN; i++) { const x = rm * i / (PN - 1), y = y0 + (y1 - y0) * j / (PN - 1); let m = 1e9, ins = false; for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) { const [ax, ay] = pts[a], [bx, by] = pts[b]; if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) ins = !ins; if (ax < 1e-4 && bx < 1e-4) continue; const ex = bx - ax, ey = by - ay, h = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))); m = Math.min(m, Math.hypot(x - ax - ex * h, y - ay - ey * h)); } d[j * PN + i] = ins ? -m : m; } return d; };

window.scene3d = (S) => { let drawn = () => {}; return { draw: (t) => drawn(t), ready: make(S).then((d) => { drawn = d; }) }; };
const make = async (S) => {
  await 0; // film.js sets window.film after it describes its shots
  const set = { ...(SETS[S.set ?? "studio"] ?? bad(\`set must be one of \${Object.keys(SETS).join(", ")}\`)) };
  if (S.wall || !set.wall) set.wall = rgb(S.wall ?? "#d8c4a8"); if (S.brightness) set.expo *= S.brightness;
  const stage = document.getElementById("stage"), out = stage.getContext("2d"), film = () => window.film, W = S.width ?? film().width, H = S.height ?? film().height, big = 1280 / Math.max(W, H), canvas = document.createElement("canvas"); canvas.width = Math.round(W * big / 2) * 2; canvas.height = Math.round(H * big / 2) * 2;
  const uni = [], num = (v) => (typeof v === "function" ? (uni.push(v), \`u[\${uni.length - 1}]\`) : f(v));
  const slices = [], labels = [], things = S.things ?? [], byId = {}, geo = [], mats = [];
  things.forEach((o, i) => { if (o.id) byId[o.id] = i; });
  const place = (o) => { const at = o.at ?? [0, 0, 0]; let s = \`p-vec3(\${at.map(num).join(",")})\`; if (o.tilt) s = \`rx(\${s},\${num(typeof o.tilt === "function" ? (t) => o.tilt(t) * Math.PI / 180 : o.tilt * Math.PI / 180)})\`; if (o.lean) s = \`rz(\${s},\${num(typeof o.lean === "function" ? (t) => o.lean(t) * Math.PI / 180 : o.lean * Math.PI / 180)})\`; if (o.turn) s = \`ry(\${s},\${num(typeof o.turn === "function" ? (t) => o.turn(t) * Math.PI / 180 : o.turn * Math.PI / 180)})\`; return s; };
  const turned = (o) => { if (o._s) return o; const P = o.profile; if (!Array.isArray(P) || P.length < 2) bad(\`"\${o.id ?? o.is}" needs profile: [[radius, height], ...] from the bottom up\`); const line = o.sharp ? P : smoothLine(P), H = Math.max(...line.map((q) => q[1])), y0 = Math.min(...line.map((q) => q[1])), rm = Math.max(...line.map((q) => q[0])) + .16, lo = y0 - .14, hi = H + .14, dom = [rm, lo, hi]; let pts = [[0, line[0][1]], ...line], cav = null;
    if (o.wall) { const fl = y0 + (o.floor ?? o.wall), inn = line.filter((q) => q[1] > fl).map(([r, y]) => [Math.max(.01, r - o.wall), y]); if (!inn.length) bad(\`"\${o.id ?? o.is}": the wall is thicker than the vessel\`); const start = [Math.max(.01, inn[0][0] - o.wall * .3), fl]; const top = inn.at(-1); cav = [[0, fl], start, ...inn, [top[0], hi], [0, hi]]; pts = [...pts, ...[...inn].reverse(), start, [0, fl]]; } else pts.push([0, line.at(-1)[1]]);
    o._s = slices.push(outline(pts, rm, lo, hi)) - 1; o._c = cav ? slices.push(outline(cav, rm, lo, hi)) - 1 : -1; o._dom = dom; o._H = H; o._y0 = y0; o._R = rm - .16; return o; };
  const prf = (o, s, q) => \`prf(\${q},\${f(s)},vec3(\${o._dom.map(f).join(",")}))\`;
  things.forEach((o, i) => { try { build(o, i); } catch (e) { throw Error(\`\${e.message} (in things[\${i}], \${o.id ?? o.is}: \${JSON.stringify(o, (k, v) => (k[0] === "_" ? undefined : typeof v === "function" ? "function" : v)).slice(0, 260)})\`); } });
  function build(o, i) { for (const k of ["at", "size", "from", "to"]) if (typeof o[k] === "function" && (k !== "size" || o.is === "ball")) { const g = o[k]; o[k] = Array.isArray(g(0)) ? [0, 1, 2].map((j) => (t) => g(t)[j]) : g; }
    const fin = FINISH[o.finish ?? (o.is === "liquid" ? "coffee" : "matte")] ?? bad(\`finish must be one of \${Object.keys(FINISH).join(", ")}\`); let g;
    if (o.is === "turned") { turned(o); g = \`float d=\${prf(o, o._s, "q")}-.008;\`; if (o.handle) { const h = { y: o._H * .56, size: .3, thick: .075, ...o.handle }; g += \`vec3 h=q-vec3(\${f((h.x ?? o._R) + .12)},\${f(h.y)},0.);h.y*=.9;float e=length(vec2(length(h.xy)-\${f(h.size)},h.z))-\${f(h.thick)};d=smin(d,max(e,-(d+.03)),.08);\`; if (o._c >= 0) g += \`d=max(d,-\${prf(o, o._c, "q")});\`; } g += "return d;"; }
    else if (o.is === "liquid") { const v = things[byId[o.in]] ?? bad(\`liquid needs in: "<id of a turned thing with a wall>"\`); turned(v); if (v._c < 0) bad(\`"\${o.in}" has no wall, so nothing can be poured in\`); o.at = v.at; const [px, pz] = o.pour ?? [0, 0]; o._v = v; g = \`return max(\${prf(v, v._c, "q")}+.010,(q.y-\${num(o.level ?? v._H * .8)}-rip(q.xz-vec2(\${f(px)},\${f(pz)}),\${num(o.ripple ?? 0)}))*.75);\`; }
    else if (o.is === "stream") { const w = o.width ?? .034; g = \`float b=\${num(o.end ?? 0)};float k=\${o.coil ? \`.055*exp(-max(q.y-b,0.)*7.)\` : "0."};vec2 c=vec2(\${o.coil ? "k*cos(q.y*46.+T*7.),k*sin(q.y*46.+T*7.)" : ".006*sin(q.y*5.),.005*cos(q.y*6.)"});float w=\${f(w)}+\${f(w * .12)}*sin(q.y*8.+1.)+\${f(w * .35)}*smoothstep(1.4,3.6,q.y)\${o.coil ? \`+\${f(w * 1.6)}*exp(-max(q.y-b,0.)*16.)\` : ""};return max(max(length(q.xz-c)-w,b-q.y),q.y-\${num(o.top ?? 6)})*\${o.coil ? ".45" : ".7"};\`; }
    else if (o.is === "box") { const [a, b, c] = o.size ?? bad("box needs size: [width, height, depth]"), r = o.round ?? .04; g = \`vec3 h=abs(q-vec3(0.,\${f(b / 2)},0.))-vec3(\${f(a / 2 - r)},\${f(b / 2 - r)},\${f(c / 2 - r)});return length(max(h,0.))+min(max(h.x,max(h.y,h.z)),0.)-\${f(r)};\`; }
    else if (o.is === "ball") { const s = Array.isArray(o.size) ? o.size : [o.size ?? .5, o.size ?? .5, o.size ?? .5]; g = \`vec3 s=max(vec3(\${s.map(num).join(",")}),.0005);float k=length(q/s),m=length(q/(s*s));return k*(k-1.)/m*.8;\`; }
    else if (o.is === "rod") { const a = o.from ?? [0, 0, 0], b = o.to ?? bad("rod needs to: [x, y, z]"); g = \`vec3 a=vec3(\${a.map(num).join(",")}),b=vec3(\${b.map(num).join(",")}),w=q-a,e=b-a;return length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.))-\${f(o.width ?? .05)};\`; }
    else if (o.is === "ring") g = \`return length(vec2(length(q.xz)-\${num(o.size ?? .4)},q.y))-\${num(o.width ?? .05)};\`;
    else bad(\`is must be turned, liquid, stream, box, ball, rod or ring, got \${JSON.stringify(o.is)}\`);
    geo.push(\`vec3 L\${i}(vec3 p){return \${place(o)};}\\nfloat G\${i}(vec3 p){vec3 q=L\${i}(p);\${g}}\`);
    const c = rgb(o.color ?? "#cccccc"); let m = \`al=\${v3(c)};f0=\${f(fin.f0)};ro=\${f(o.rough ?? fin.rough)};me=\${f(fin.metal ?? 0)};kd=\${fin.kind ?? 0};den=\${num(o.depth ?? 1)};em=\${fin.glow ? \`al*\${num(o.power ?? 3)}\` : "vec3(0.)"};sf=\${f(fin.soft ?? 0)};\`;
    if (fin.speckle || o.speckle) m += \`al*=.92+.16*fbm(q.xz*26.+q.y*31.);al=mix(al,al*vec3(.22,.15,.12),dots(length(q.xz)>.2&&abs(n.y)<.75?vec2(atan(q.z,q.x)*.95,q.y):q.xz)*.85);\`;
    if (fin.wood) m += woodCode("q"); if (fin.stone) m += \`{float g=fbm(q.xz*3.+fbm(q.xz*7.+q.y)*2.);al*=.72+.6*g;al=mix(al,al*1.7,smoothstep(.012,.0,abs(g-.5))*.5);}\`;
    if (fin.cloth) m += \`al*=.8+.25*sin(q.x*140.)*sin(q.z*140.+q.y*140.);\`;
    for (const b of o.bands ?? []) m += \`{float k=smoothstep(\${f(b.from - .012)},\${f(b.from + .012)},q.y)*smoothstep(\${f((b.to ?? 99) + .012)},\${f((b.to ?? 99) - .012)},q.y);al=mix(al,\${v3(rgb(b.color))},k);}\`;
    if (fin.coffee) { const [px, pz] = o.pour ?? [0, 0], R = o._v?._R ?? 1; m += \`{float r=length(q.xz)/\${f(R)};vec2 z=q.xz-vec2(\${f(px)},\${f(pz)});float d=length(z),a=atan(z.y,z.x),w=fbm(vec2(a*1.6+d*5.,d*6.)+fbm(q.xz*4.)*2.);float k=smoothstep(.54,.92,r+.16*(w-.5))*.9+smoothstep(.42,.05,d+.25*(w-.45))*.75;k=clamp(k,0.,1.)*\${o.foam ? "1." : "0."};al=mix(al,mix(\${v3(rgb(o.foam ?? "#000000"))}*.4,\${v3(rgb(o.foam ?? "#000000"))},w),k);f0=mix(.05,.025,k);}\`; }
    if (o.label) { const l = { from: .25, to: .75, wide: 2, ...o.label }; const k = labels.push(l) - 1; m += \`{float a=atan(q.x,q.z)/\${f(l.wide)}+.5,b=(q.y-\${f(l.from)})/\${f(l.to - l.from)};\${o.is === "box" ? \`a=q.x/\${f(l.wide)}+.5;if(n.z<.5)a=-1.;\` : ""}if(a>0.&&a<1.&&b>0.&&b<1.){vec4 x=texture(LB,vec3(a,1.-b,\${k}.));al=mix(al,pow(x.rgb,vec3(2.2)),x.a);f0=mix(f0,.03,x.a);ro=mix(ro,.2,x.a);me*=1.-x.a;if(x.a>.5)kd=0;}}\`; }
    mats.push(m); }
  function woodCode(q) { return \`{float g=fbm(vec2(\${q}.x*.7+3.*fbm(\${q}.xz*vec2(.5,3.)),\${q}.z*13.+\${q}.y*13.));float pl=smoothstep(.0,.02,abs(fract(\${q}.z*.55+.2)-.5)-.008);al*=(.45+1.1*g)*(.35+.65*pl);n=normalize(n+vec3(0.,0.,(g-.5)*.12));}\`; }
  const G = S.ground ?? {}, gf = FINISH[G.finish ?? "matte"] ?? bad("ground finish is unknown"), gcol = rgb(G.color ?? S.wall ?? "#d8c4a8");
  const N = things.length, L = set.lights, map = (skip) => things.map((o, i) => \`if(\${skip(o, i)}){a=G\${i}(p);if(a<d.x)d=vec2(a,\${i + 1}.);}\`).join("");
  const isGlass = (o) => FINISH[o.finish]?.kind === 1, st = S.steam;
  const src = \`#version 300 es
precision highp float;precision highp sampler2DArray;out vec4 o;uniform vec2 R;uniform float SD,T,ZM,LENS,FD;uniform vec3 EY,LK;uniform vec4 SM;uniform sampler2DArray PF,LB;\${uni.length ? \`uniform float u[\${uni.length}];\` : ""}
int SK=-1;float RF=0.;/* lamps show in reflections only */float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=0.,b=.5;for(int i=0;i<5;i++){a+=b*ns(p);p=p*2.03+7.1;b*=.5;}return a;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,c*p.y+s*p.z,-s*p.y+c*p.z);}vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}vec3 rz(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.y,-s*p.x+c*p.y,p.z);}
float prf(vec3 p,float s,vec3 m){vec2 q=vec2(length(p.xz),p.y),c=clamp(q,vec2(0.,m.y),vec2(m.x,m.z));float e=length(q-c);if(e>.001)return e+.09;vec2 w=vec2(c.x/m.x,(c.y-m.y)/(m.z-m.y))*(1.-1./\${PN}.)+.5/\${PN}.;return texture(PF,vec3(w,s)).r;}
float rip(vec2 x,float a){if(a==0.)return 0.;float d=length(x);return a*(.016*sin(d*30.-T*13.)*exp(-d*3.2)+.05*exp(-d*d*180.));}
float dots(vec2 u){float m=0.;for(int k=0;k<3;k++){vec2 g=u*(9.+13.*float(k))+float(k)*3.7;vec2 id=floor(g),w=fract(g)-.5-(vec2(h1(id+3.),h1(id+8.))-.5)*.6;float r=.03+.13*pow(h1(id+1.),3.);m=max(m,step(.35,h1(id+5.))*smoothstep(r,r*.6,length(w)));}return m;}
\${geo.join("\\n")}
vec2 map(vec3 p){vec2 d=vec2(p.y,0.);float a;\${map((o, i) => \`SK!=\${i}\`)}return d;}
vec2 mapS(vec3 p){vec2 d=vec2(p.y,0.);float a;\${map((o) => (isGlass(o) || FINISH[o.finish]?.glow ? "false" : "true"))}return d;}
float one(int k,vec3 p){\${things.map((_, i) => \`if(k==\${i})return G\${i}(p);\`).join("")}return 1.;}
vec3 nor(vec3 p){vec2 e=vec2(.0035,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x)+1e-7);}
float rect(vec2 u,vec2 c,vec2 s,float b){vec2 d=abs(u-c)-s;return smoothstep(b,-b,max(d.x,d.y));}
vec3 env(vec3 ro,vec3 rd){vec3 c=vec3(0.);
\${set.k === 0 ? \`c=mix(vec3(.030,.018,.014),vec3(.012,.012,.016),smoothstep(-.2,.8,rd.y));if(rd.z<-.02){float t=(-7.-ro.z)/rd.z;vec2 u=(ro+rd*t).xy;float w=rect(u,vec2(-1.3,4.3),vec2(5.9,3.75),.08);vec3 s=mix(vec3(.030,.060,.092),vec3(.085,.155,.215),smoothstep(.5,6.,u.y))*(.6+.6*fbm(u*.6));for(int i=0;i<30;i++){float k=float(i);vec2 q=vec2(-7.+11.5*h1(vec2(k,1.3)),.7+2.9*pow(h1(vec2(k,7.7)),1.5));float r=.16+.26*h1(vec2(k,3.1)),d=length(u-q),z=smoothstep(r,r*.86,d)*(.55+.45*smoothstep(r*.3,r,d)),h=h1(vec2(k,9.));vec3 l=h<.55?vec3(1.,.62,.26):h<.78?vec3(1.,.34,.16):vec3(.62,.82,1.);s+=l*l*z*(.10+.55*h1(vec2(k,5.)));}vec2 g=u*vec2(3.2,2.4)+vec2(0.,T*.15);vec2 id=floor(g),z=fract(g)-.5;float r=h1(id);if(r>.45)s=mix(s,s*1.7+vec3(.016,.026,.034),smoothstep(.17*r,.13*r,length((z-(vec2(h1(id+3.),h1(id+8.))-.5)*.5)*vec2(1.,.8)))*.8);s*=smoothstep(.09,.13,abs(u.x+1.4))*smoothstep(.09,.13,abs(u.y-4.4));c=mix(c,s,w);}\` : ""}
\${set.k === 1 ? \`c=mix(vec3(.34,.26,.18),vec3(.42,.36,.28),smoothstep(-.2,.8,rd.y));if(rd.z<-.02){float t=(-7.-ro.z)/rd.z;vec2 u=(ro+rd*t).xy;float w=rect(u,vec2(-1.6,4.6),vec2(5.4,3.9),.10);vec3 s=mix(vec3(.62,.66,.42),vec3(1.5,1.42,1.2),smoothstep(.6,5.,u.y));for(int i=0;i<26;i++){float k=float(i);vec2 q=vec2(-7.+11.*h1(vec2(k,1.3)),.6+4.6*h1(vec2(k,7.7)));float r=.3+.6*h1(vec2(k,3.1));s=mix(s,h1(vec2(k,9.))<.6?vec3(.16,.30,.08):vec3(1.9,1.7,1.1),smoothstep(r,r*.72,length(u-q))*(.18+.4*h1(vec2(k,5.))));}s*=.08+.92*smoothstep(.10,.15,abs(u.x+1.6))*smoothstep(.10,.15,abs(u.y-4.8));c=mix(c,s,w);}\` : ""}
\${set.k === 2 ? \`c=\${v3(set.wall)}*(.72+.42*smoothstep(-.1,.6,rd.y)-.25*abs(rd.x));if(RF>.5&&(rd.z>-.45||rd.y>.55)){vec3 a=normalize(vec3(-.62,.62,.48));vec2 u=vec2(dot(rd,normalize(cross(a,vec3(0,1,0)))),dot(rd,vec3(0,1,0))-.62);if(dot(rd,a)>0.)c=mix(c,vec3(3.4,3.3,3.1),rect(u,vec2(0.),vec2(.30,.22),.03));vec3 b=normalize(vec3(.93,.25,.28));vec2 z=vec2(dot(rd,normalize(cross(b,vec3(0,1,0)))),rd.y);if(dot(rd,b)>0.)c=mix(c,vec3(2.5,2.5,2.6),rect(z,vec2(0.,.25),vec2(.07,.42),.02));}\` : ""}
\${set.k === 3 ? \`c=mix(vec3(.010,.007,.016),vec3(.004,.004,.012),smoothstep(-.2,.8,rd.y));if(rd.z<-.02){float t=(-7.-ro.z)/rd.z;vec2 u=(ro+rd*t).xy;for(int i=0;i<24;i++){float k=float(i);vec2 q=vec2(-8.+16.*h1(vec2(k,1.3)),.7+4.*pow(h1(vec2(k,7.7)),1.4));float r=.14+.34*h1(vec2(k,3.1)),d=length(u-q),h=h1(vec2(k,9.));vec3 l=h<.4?vec3(1.,.10,.32):h<.8?vec3(.10,.42,1.):vec3(1.,.55,.16);c+=l*smoothstep(r,r*.86,d)*(.5+.5*smoothstep(r*.3,r,d))*(.05+.35*h1(vec2(k,5.)));}}c+=RF*vec3(.2,.9,1.6)*2.*rect(vec2(rd.z,rd.y),vec2(-.35,.34),vec2(.05,.5),.03)*step(rd.x,0.);c+=RF*vec3(1.7,.2,.5)*2.*rect(vec2(rd.z,rd.y),vec2(-.15,.30),vec2(.05,.5),.03)*step(0.,rd.x);\` : ""}
\${L.map(([d, c, p]) => \`{float l=max(dot(rd,normalize(\${v3(d)})),0.);c+=RF*\${v3(c)}*\${f(p)}*(pow(l,60.)*\${set.k === 2 ? ".2" : "1.3"}+pow(l,6.)*\${set.k === 2 ? ".0" : ".06"});}\`).join("")}return c;}
float shadow(vec3 p,vec3 l,float k){float r=1.,t=.04;for(int i=0;i<36;i++){float d=mapS(p+l*t).x;r=min(r,k*d/t);t+=clamp(d,.025,.3);if(r<.005||t>6.)break;}return clamp(r,0.,1.);}
float ao(vec3 p,vec3 n){float a=0.,s=1.;for(int i=1;i<6;i++){float h=.05*float(i);a+=(h-mapS(p+n*h).x)*s;s*=.8;}return clamp(1.-1.5*a,0.,1.);}
float march(vec3 ro,vec3 rd,out int m){float t=0.;m=-1;for(int i=0;i<150;i++){vec2 d=map(ro+rd*t);if(d.x<.0007*t+.0003){m=int(d.y+.5);return t;}t+=d.x*.92;if(t>18.)break;}return -1.;}
void mat(int k,vec3 p,inout vec3 n,out vec3 al,out float f0,out float ro,out float me,out int kd,out float den,out vec3 em,out float sf){al=\${v3(gcol)};f0=\${f(gf.f0)};ro=\${f(G.rough ?? gf.rough)};me=\${f(gf.metal ?? 0)};kd=0;den=1.;em=vec3(0.);sf=0.;vec3 q=p;if(k==0){\${gf.wood ? woodCode("p") : ""}\${gf.stone ? "al*=.75+.5*fbm(p.xz*3.+fbm(p.xz*7.)*2.);" : ""}\${gf.cloth ? "al*=.8+.25*sin(p.x*90.)*sin(p.z*90.);" : ""}}\${mats.map((m, i) => \`if(k==\${i + 1}){q=L\${i}(p);\${m}}\`).join("\\n")}}
vec3 trace(vec3 ro,vec3 rd,vec2 sd){vec3 c=vec3(0.),th=vec3(1.);SK=-1;RF=0.;for(int b=0;b<7;b++){int k;float t=march(ro,rd,k);if(k<0){c+=th*env(ro,rd);break;}vec3 p=ro+rd*t,n=nor(p),al,em;float f0,rg,me,den,sf;int kd;mat(k,p,n,al,f0,rg,me,kd,den,em,sf);float nv=max(dot(n,-rd),0.),F=f0+(1.-f0)*pow(1.-nv,5.);float r1=h1(sd+float(b)*3.17),r2=h1(sd.yx+float(b)*7.31);
 if(kd==1){{float w=RF;RF=1.;c+=th*F*min(env(p,reflect(rd,n)),vec3(3.));RF=w;}th*=(1.-F)*mix(al,vec3(1.),.72)*(1.-.45*pow(1.-nv,2.5));SK=k-1;ro=p;continue;}
 if(kd==2){{float w=RF;RF=1.;c+=th*F*min(env(p,reflect(rd,n)),vec3(3.));RF=w;}th*=1.-F;vec3 d=refract(rd,n,.72);float s=.02;for(int i=0;i<26;i++){float e=-one(k-1,p+d*s);if(e<.002)break;s+=max(e,.012);}vec3 q=p+d*s;th*=exp(-(1.-min(pow(al,vec3(.6)),vec3(.985)))*s*4.2*den)*1.04;vec3 lit=vec3(0.);\${L.map(([d, cc, p]) => \`lit+=\${v3(cc)}*\${f(p)}*(.35+.65*max(dot(normalize(\${v3(d)}),d),0.));\`).join("")}c+=th*al*lit*.16*(1.-exp(-s*1.5));vec3 m=normalize(vec3(one(k-1,q+vec3(.004,0,0))-one(k-1,q-vec3(.004,0,0)),one(k-1,q+vec3(0,.004,0))-one(k-1,q-vec3(0,.004,0)),one(k-1,q+vec3(0,0,.004))-one(k-1,q-vec3(0,0,.004)))+1e-7);vec3 e=refract(d,-m,1.39);rd=dot(e,e)<.1?reflect(d,-m):e;ro=q+rd*.02;continue;}
 float a=ao(p,n);vec3 df=vec3(0.);\${L.map(([d, c, p, s]) => \`{vec3 l=normalize(\${v3(d)});float w=dot(n,l);w=mix(max(w,0.),max(w*.6+.4,0.),sf);df+=\${v3(c)}*\${f(p)}*w*mix(shadow(p+n*.02,l,\${f(s)}),1.,sf*.35);}\`).join("")}df+=\${v3(set.amb)}*a*(.75+.35*n.y);
 vec3 s=al*(1.-me)*df+em;float fog=k==0&&b==0?1.-exp(-max(t-\${set.k === 2 ? "3.6" : "5."},0.)*\${f(set.fog)}):0.;c+=th*mix(s,\${set.k === 2 ? "env(ro,normalize(vec3(rd.x,.02,rd.z)))" : v3(set.wall)},fog);if(k==0)F*=.5*(.4+.6*a)*(1.-fog);th*=mix(vec3(F),al*(.9+.1*F),me);if(max(th.r,max(th.g,th.b))<.012||rg>.6)break;RF=1.;ro=p+n*.006;rd=normalize(reflect(rd,n)+rg*(vec3(r1,r2,h1(sd+float(b)*5.7))-.5)*1.6);if(dot(rd,n)<0.)rd=reflect(rd,n);if(b>4)break;}return c;}
void main(){vec2 fc=gl_FragCoord.xy,j=vec2(h1(vec2(SD+T*7.31,1.7)+fc*.013),h1(vec2(SD,5.1)+fc.yx*.017));vec2 uv=(2.*(fc+j)-R)/min(R.x,R.y);vec3 F=normalize(LK-EY),r=normalize(cross(F,vec3(0,1,0))),U=cross(r,F),d=normalize(uv.x*r+uv.y*U+ZM*F);vec3 fp=EY+d*FD/dot(d,F);float a=6.2832*h1(vec2(SD*1.3,2.2)+fc*.021),q=sqrt(h1(vec2(SD*2.1,8.8)+fc.yx*.011));vec3 lo=EY+(r*cos(a)+U*sin(a))*q*LENS;vec3 c=min(trace(lo,normalize(fp-lo),vec2(SD*.731,T*1.37)+fc*.0131),vec3(5.));
\${st ? \`{vec2 su=(uv-SM.xy)/SM.z;float y=su.y;vec2 q=vec2(su.x*2.6+.5*sin(y*3.+T)+.8*(fbm(vec2(su.x*1.5,y*1.6-T*.3))-.5),y*1.3-T*.4);c+=\${set.k === 0 ? "vec3(.42,.56,.70)" : set.k === 3 ? "vec3(.4,.4,.7)" : "vec3(.8,.78,.74)"}*SM.w*pow(fbm(q*2.+3.*fbm(q*1.3)),2.2)*smoothstep(-.12,.25,y)*smoothstep(1.05,.2,y)*smoothstep(.62,.1,abs(su.x+.08*y));}\` : ""}o=vec4(c,1.);}\`;
  const post = \`#version 300 es
precision highp float;out vec4 o;uniform sampler2D A;uniform vec2 R;uniform float N,T,K;vec3 g(vec2 u){return texture(A,clamp(u,vec2(.002),vec2(.998))*K).rgb/N;}vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 u=gl_FragCoord.xy/R;vec3 c=g(u),b=vec3(0.);float w=0.;for(int i=0;i<48;i++){float a=float(i)*2.399,r=sqrt(float(i)+.5)*.0062;float k=1.-float(i)/60.;b+=min(max(g(u+vec2(cos(a)*R.y/R.x,sin(a))*r)-.7,0.),vec3(1.2))*k;w+=k;}c+=b/w*.5;c=pow(aces(c*\${f(set.expo)}),vec3(1./2.2));vec2 v=u-.5;c*=1.-\${set.k === 2 ? ".28" : ".62"}*dot(v,v);c+=(fract(sin(dot(gl_FragCoord.xy+T*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.024;o=vec4(c,1.);}\`;
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true }) ?? bad("this browser has no WebGL2"); gl.getExtension("EXT_color_buffer_float"); const fine = gl.getExtension("OES_texture_float_linear"); // without it the outlines are stored coarser
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) bad("the scene did not compile: " + gl.getShaderInfoLog(x)); return x; }, V = "#version 300 es\\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}";
  const prog = (s) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, V)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, s)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) bad(gl.getProgramInfoLog(p)); return p; };
  const A = prog(src), B = prog(post), CW = canvas.width, CH = canvas.height, U = (p, n) => gl.getUniformLocation(p, n), tex = (unit, target) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(target, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(target, k, gl.CLAMP_TO_EDGE); return t; };
  const acc = tex(0, gl.TEXTURE_2D); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, CW, CH);
  tex(1, gl.TEXTURE_2D_ARRAY); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, fine ? gl.R32F : gl.R16F, PN, PN, Math.max(1, slices.length), 0, gl.RED, gl.FLOAT, slices.length ? Float32Array.from(slices.flatMap((s) => [...s])) : null);
  await document.fonts.ready; const faces = new Set(labels.flatMap((l) => (l.lines ?? []).map((x) => \`\${x.weight ?? 800} 100px \${x.font ?? S.font ?? "Bricolage, sans-serif"}\`))); await Promise.all([...faces].map((x) => document.fonts.load(x)));
  tex(2, gl.TEXTURE_2D_ARRAY); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1024, 1024, Math.max(1, labels.length)); labels.forEach((l, i) => { const c = document.createElement("canvas"); c.width = c.height = 1024; const x = c.getContext("2d"); if (l.color) { x.fillStyle = l.color; x.fillRect(0, 0, 1024, 1024); } const o = things.find((q) => q.label && (q.label === l || q.label.lines === l.lines)), wide = (o?.is === "box" ? l.wide : l.wide * (o?._R ?? 1)), tall = l.to - l.from; x.save(); x.scale(tall / wide, 1); const W2 = 1024 * wide / tall; if (l.draw) l.draw(x, W2, 1024); x.textAlign = "center"; x.textBaseline = "middle"; for (const n of l.lines ?? []) { x.font = \`\${n.weight ?? 800} \${1024 * (n.size ?? .3)}px \${n.font ?? S.font ?? "Bricolage, sans-serif"}\`; x.fillStyle = n.color ?? "#1c120c"; x.fillText(n.text, W2 / 2, 1024 * (n.y ?? .5), W2 * .92); } x.restore(); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 1024, 1024, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); });
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, acc, 0); gl.clearColor(0, 0, 0, 0);
  const cam = S.camera?.length ? S.camera : [{ t: 0, eye: [-1, 1.9, 3], look: [0, .6, 0] }];
  const at = (t) => { let i = 0; while (i < cam.length - 1 && t >= cam[i + 1].t) i++; const a = cam[i], b = cam[Math.min(i + 1, cam.length - 1)], k = a === b ? 0 : ss(a.t, b.t, t), m = (x, y) => (Array.isArray(x) ? x.map((q, j) => q + (y[j] - q) * k) : x + (y - x) * k); return { eye: m(a.eye, b.eye), look: m(a.look, b.look), focus: m(a.focus ?? a.look, b.focus ?? b.look), zoom: m(a.zoom ?? 2, b.zoom ?? 2), lens: m(a.lens ?? .07, b.lens ?? .07) }; };
  const titles = S.titles ?? [], type = (n) => { const size = n.size ?? Math.min(W, H) * .1; out.font = \`\${n.weight ?? 800} \${size}px \${n.font ?? S.font ?? "Bricolage, sans-serif"}\`; out.letterSpacing = \`\${size * -.035}px\`; out.textAlign = n.align ?? "left"; out.textBaseline = "top"; return size; }; await Promise.all(titles.map((n) => document.fonts.load(\`\${n.weight ?? 800} 100px \${n.font ?? S.font ?? "Bricolage, sans-serif"}\`)));
  const words = () => titles.map((n) => { out.save(); const size = type(n), rows = String(n.text).split("\\n"), w = Math.max(...rows.map((r) => out.measureText(r).width)), x = (n.x ?? W * .05) - (n.align === "center" ? w / 2 : n.align === "right" ? w : 0), y = n.y ?? H * .77; out.restore(); return [[x, y + size * .1, x + w, y + size * (rows.length - .1)], n]; });
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const tall = (o) => Math.max(...cam.map((k) => { const c = at(k.t), F = norm(sub(c.look, c.eye)), p = (o.at ?? [0, 0, 0]).map((v) => (typeof v === "function" ? v(k.t) : v)), z = Math.max(.3, dot(sub(p, c.eye), F)), num0 = (v, d) => (typeof v === "number" ? v : d), h = o._H ? o._H - o._y0 : o.is === "box" ? o.size[1] : o.is === "ball" ? 2 * num0(Array.isArray(o.size) ? o.size[1] : o.size, .4) : 0, w = o._R ? 2 * o._R : o.is === "box" ? o.size[0] : h; return Math.max(h * c.zoom / z / 2 * Math.min(W, H) / H, w * c.zoom / z / 2 * Math.min(W, H) / W); }));
  (window.studioChecks ??= new Set()); for (const m of checks(S, things, W, H, words, tall)) window.studioChecks.add(m);
  return (t) => { const play = film()?.playing, s = play ? .5 : 1, samples = S.samples ?? (film()?.capturing ? 26 : play ? 5 : 12), VW = Math.round(CW * s), VH = Math.round(CH * s), c = at(t), F = norm(sub(c.look, c.eye)), r = norm(cross(F, [0, 1, 0])), up = cross(r, F); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, VW, VH); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(A); gl.uniform2f(U(A, "R"), VW, VH); gl.uniform1f(U(A, "T"), t); gl.uniform1f(U(A, "ZM"), c.zoom); gl.uniform1f(U(A, "LENS"), c.lens); gl.uniform3fv(U(A, "EY"), c.eye); gl.uniform3fv(U(A, "LK"), c.look); gl.uniform1f(U(A, "FD"), Math.max(.3, dot(sub(c.focus, c.eye), F))); gl.uniform1i(U(A, "PF"), 1); gl.uniform1i(U(A, "LB"), 2); if (uni.length) gl.uniform1fv(U(A, "u"), uni.map((g) => { const v = g(t); return Number.isFinite(v) ? v : bad(\`a function of t returned \${v} at \${t} s\`); }));
    if (st) { const d = sub(st.at ?? [0, 1, 0], c.eye), z = dot(d, F); gl.uniform4f(U(A, "SM"), c.zoom * dot(d, r) / z, c.zoom * dot(d, up) / z, c.zoom * (st.size ?? 1.6) / z, (typeof st.amount === "function" ? st.amount(t) : st.amount ?? .4)); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.SCISSOR_TEST); for (let i = 0; i < samples; i++) { gl.uniform1f(U(A, "SD"), i + 1); for (let y = 0; y < VH; y += 240) { gl.scissor(0, y, VW, 240); gl.drawArrays(gl.TRIANGLES, 0, 3); } if (i % 4 === 3) gl.finish(); } gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(B); gl.uniform2f(U(B, "R"), VW, VH); gl.uniform1f(U(B, "K"), s); gl.uniform1f(U(B, "N"), samples); gl.uniform1f(U(B, "T"), t); gl.uniform1i(U(B, "A"), 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
    out.save(); out.imageSmoothingQuality = "high"; out.drawImage(canvas, 0, CH - VH, VW, VH, 0, 0, W, H);
    for (const n of titles) { const k = ss(n.in ?? 0, (n.in ?? 0) + .5, t) * (n.out ? 1 - ss(n.out, n.out + .4, t) : 1); if (k <= 0) continue; const size = type(n); out.globalAlpha = k; out.fillStyle = n.color ?? "#f6e3c4"; String(n.text).split("\\n").forEach((row, i) => out.fillText(row, n.x ?? W * .05, (n.y ?? H * .77) + i * size + (1 - k) * 18)); } out.restore();
  };
};
const checks = (S, things, W, H, words, tall) => { const out = [], box = words(); box.forEach(([a, n], i) => { if (a[0] < W * .03 || a[1] < H * .03 || a[2] > W * .97 || a[3] > H * .97) out.push(\`the words "\${n.text}" touch the edge of the frame or run out of it\`); for (const [b, m] of box.slice(i + 1)) if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 4 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 4 && !(n.out <= (m.in ?? 0) || m.out <= (n.in ?? 0))) out.push(\`the words "\${n.text}" (bottom at y \${Math.round(a[3])}) and "\${m.text}" (top at y \${Math.round(b[1])}) lie on top of each other\`); });
  const best = Math.max(0, ...things.map(tall)); if (things.length && best < .5) out.push(\`the largest thing fills only \${Math.round(best * 100)} % of the frame at its closest: raise zoom or move the camera in, until it is 60 to 90 %\`);
  const at0 = (o) => (o.at ?? [0, 0, 0]).map((v) => (typeof v === "function" ? v(9) : v)); for (const a of things) { if (a.is === "stream") for (const b of things) if (b.is === "turned" && !b.wall && b._R) { const [x, , z] = at0(a), [X, Y, Z] = at0(b), end = typeof a.end === "function" ? Math.min(...[0, 1, 2, 3, 4, 5].map(a.end)) : a.end ?? 0; if (Math.hypot(x - X, z - Z) < b._R && end < Y + b._y0) out.push(\`the stream falls through the solid thing "\${b.id ?? "turned"}" (a closed lid?)\`); }
    if (["box", "turned"].includes(a.is) && !a.floats) { const y = at0(a)[1] + (a._y0 ?? 0); const rests = things.some((b) => b !== a && b.wall && Math.hypot(at0(b)[0] - at0(a)[0], at0(b)[2] - at0(a)[2]) < b._R && y > at0(b)[1] && y < at0(b)[1] + b._H) || things.some((b) => b !== a && b.is !== "liquid" && Math.hypot(at0(b)[0] - at0(a)[0], at0(b)[2] - at0(a)[2]) < (b._R ?? (Array.isArray(b.size) ? +b.size[0] / 2 || .3 : +b.size || .3) ?? .5) + (a._R ?? .4) && Math.abs(at0(b)[1] + (b._H ?? (b.is === "box" ? b.size[1] : 0)) - y) < .35); if (y > .06 && !rests) out.push(\`"\${a.id ?? a.is}" hangs in the air at y \${y.toFixed(2)}: nothing is under it (say floats: true if you mean it)\`); } }
  return out; };
window.ease = { in_out: ss, land: (t, at, d = .45) => { const x = Math.min(1, Math.max(0, (t - at) / d)); return x >= 1 ? 1 : x <= 0 ? 0 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; } };
})();
`,
  "assets/print.js": `// print.js : a screen-printed poster that moves. Flat colour, hard shadows, huge shapes, paper grain. You compose; the look is kept here.
(() => {
const bad = (m) => { throw Error("print: " + m); };
window.printed = (S) => {
  const stage = document.getElementById("stage"), g = stage.getContext("2d"), W = S.width ?? window.film?.width ?? stage.width, H = S.height ?? window.film?.height ?? stage.height;
  const names = Object.keys(S.colors ?? {}); if (names.length < 3 || names.length > 5) bad(\`give colors 3 to 5 named inks, for example { ground: "#d93a1a", deep: "#a82410", ink: "#2a0f0b", cream: "#f4ddb8", blue: "#8fb9c4" }\`);
  const ink = (n) => S.colors[n] ?? bad(\`no ink called "\${n}". You have \${names.join(", ")}\`), hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const dark = S.shadow ?? names.find((n) => /ink|dark|black/i.test(n)) ?? names[2], dir = S.light ?? [-1, 1];
  const grain = document.createElement("canvas"); grain.width = grain.height = 512; { const x = grain.getContext("2d"), d = x.createImageData(512, 512); let s = 7; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + (s / 2147483647 - .5) * 74; d.data[i + 3] = 70; } x.putImageData(d, 0, 0); }
  // A shape is a function that adds to a path. Depth draws its solid dark side first, so it stands off the paper.
  const solid = (path, color, depth = 0) => { if (depth) { g.fillStyle = ink(dark); const n = Math.ceil(depth / 2); for (let i = n; i > 0; i--) { g.save(); g.translate(dir[0] * depth * i / n, dir[1] * depth * i / n); g.beginPath(); path(g); g.fill("evenodd"); g.restore(); } } g.fillStyle = ink(color); g.beginPath(); path(g); g.fill("evenodd"); };
  let said = [];
  const check = () => { const out = (window.studioChecks ??= new Set()); said.forEach(([n, a, b, c, d], i) => { if (a < W * .02 || b < H * .02 || c > W * .98 || d > H * .98) out.add(\`at the end the words "\${n}" touch the edge of the frame or run out of it\`); for (const [m, e, f, h, k] of said.slice(i + 1)) if (n !== m && Math.min(c, h) - Math.max(a, e) > 6 && Math.min(d, k) - Math.max(b, f) > 6) out.add(\`at the end the words "\${n}" and "\${m}" lie on top of each other\`); }); };
  const P = {
    W, H, g, hash,
    ground: (color) => { g.fillStyle = ink(color); g.fillRect(-W, -H, 3 * W, 3 * H); },
    shape: solid,
    disc: (x, y, r, color, depth) => solid((c) => c.ellipse(x, y, Math.max(0, Array.isArray(r) ? r[0] : r), Math.max(0, Array.isArray(r) ? r[1] : r), 0, 0, 7), color, depth),
    ring: (x, y, r, width, color, from = 0, to = 360, depth = 0) => { const a = (d) => (d - 90) * Math.PI / 180, go = (c, s) => { g.strokeStyle = ink(c); g.lineWidth = width; g.lineCap = "round"; g.beginPath(); g.arc(x + s * dir[0], y + s * dir[1], Math.max(0, r), a(from), a(to)); g.stroke(); }; for (let s = depth; s > 0; s -= 2) go(dark, s); go(color, 0); },
    bar: (x1, y1, x2, y2, width, color, depth = 0) => { const go = (c, s) => { g.strokeStyle = ink(c); g.lineWidth = width; g.lineCap = "round"; g.beginPath(); g.moveTo(x1 + s * dir[0], y1 + s * dir[1]); g.lineTo(x2 + s * dir[0], y2 + s * dir[1]); g.stroke(); }; for (let s = depth; s > 0; s -= 2) go(dark, s); go(color, 0); },
    // points joined by a smooth closed curve: leaves, drops, fruit, hands, clouds
    blob: (pts, color, depth) => solid((c) => { const n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; c.moveTo(...m(pts[n - 1], pts[0])); pts.forEach((p, i) => c.quadraticCurveTo(...p, ...m(p, pts[(i + 1) % n]))); }, color, depth),
    poly: (pts, color, depth) => solid((c) => { pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); }, color, depth),
    // lettering: size is the height of a capital in px; it returns the width
    word: (text, x, y, size, color, { depth = 0, weight = 800, font = S.font ?? "Bricolage, sans-serif", tight = -.035, align = "left" } = {}) => { const px = size / .71; if (color === dark) depth = 0; // a shadow in the letters' own ink would fill them up
      g.font = \`\${weight} \${px}px \${font}\`; g.letterSpacing = \`\${px * tight}px\`; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillStyle = ink(dark); for (let s = depth; s > 0; s -= 1.5) g.fillText(text, x + s * dir[0], y + s * dir[1]); g.fillStyle = ink(color); g.fillText(text, x, y); const w = g.measureText(text).width; if (window.studioFinal) { const m = g.getTransform(), l = x - (align === "center" ? w / 2 : align === "right" ? w : 0), [a, b] = [[l, y - size], [l + w, y]].map(([p, q]) => [m.a * p + m.c * q + m.e, m.b * p + m.d * q + m.f]); said.push([text, a[0], a[1], b[0], b[1]]); } return w; },
    // thick slanted strokes falling for ever: rain, wind, speed
    strokes: (t, color, { count = 34, angle = 19, width = [16, 36], length = [90, 420], speed = 500, seed = 0 } = {}) => { const s = Math.tan(angle * Math.PI / 180); for (let i = 0; i < count; i++) { const k = seed + i, l = length[0] + hash(k + 9) * (length[1] - length[0]), span = H + 2 * length[1], y = (hash(k + 50) * span + t * speed * (.7 + .6 * hash(k + 3))) % span - length[1], x = hash(k) * (W + 700) - 100 - y * s; P.bar(x, y, x - l * s, y + l, width[0] + hash(k + 7) * (width[1] - width[0]), color); } },
    // sun rays from a point, turning slowly
    rays: (x, y, color, { count = 18, turn = 0 } = {}) => { for (let i = 0; i < count; i++) { const a = (i / count) * 2 * Math.PI + turn, b = a + Math.PI / count; P.poly([[x, y], [x + 3000 * Math.cos(a), y + 3000 * Math.sin(a)], [x + 3000 * Math.cos(b), y + 3000 * Math.sin(b)]], color); } },
    // draw only inside a shape: P.inside((c) => c.arc(x, y, r, 0, 7), () => { ... })
    inside: (path, draw) => { g.save(); g.beginPath(); path(g); g.clip("evenodd"); draw(); g.restore(); },
    // move, scale and turn everything drawn inside, round the point x, y
    at: (x, y, { scale = 1, turn = 0, dx = 0, dy = 0 }, draw) => { g.save(); g.translate(x + dx, y + dy); g.rotate(turn * Math.PI / 180); g.scale(Array.isArray(scale) ? scale[0] : scale, Array.isArray(scale) ? scale[1] : scale); g.translate(-x, -y); draw(); g.restore(); },
  };
  return { ready: document.fonts.load(\`800 100px \${S.font ?? "Bricolage, sans-serif"}\`), draw: (t) => { said = []; g.save(); S.draw(P, t); g.restore(); if (window.studioFinal) check(); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "multiply"; const k = Math.floor(t * 8); g.fillStyle = g.createPattern(grain, "repeat"); g.translate(-hash(k) * 512, -hash(k + 9) * 512); g.fillRect(0, 0, W + 512, H + 512); g.setTransform(1, 0, 0, 1, 0, 0); g.restore(); } };
};
// land(t, at): 0 before, fast in with a small overshoot, then exactly 1. pop(t, at) falls from 1 to 0 after a hit
window.land = (t, at, d = .5) => { const x = (t - at) / d; if (x <= 0) return 0; if (x >= 1) return 1; return 1 - Math.cos(x * Math.PI * 2.5) * (1 - x) ** 2.4; };
window.glide = (t, a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
})();
`,
  "assets/font.js": `// "Bricolage": Bricolage Grotesque, weights 200 to 800. Copyright 2022 The Bricolage Grotesque Project Authors
// (https://github.com/ateliertriay/bricolage), SIL Open Font License 1.1, https://scripts.sil.org/OFL. Cut down to Latin at one width.
document.fonts.add(new FontFace("Bricolage", "url(data:font/woff2;base64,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)", { weight: "200 800" }));
`,
  "assets/camera.js": `// 2.5D camera and easing for canvas films. Load before film.js. See references/camera.md.
window.studio = (() => {
  const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
  const lerp = (a, b, k) => a + (b - a) * k;
  /** 0..1 progress of t through [a, b]. */
  const seg = (t, a, b) => clamp01((t - a) / (b - a));
  const smooth = (k) => k * k * (3 - 2 * k);
  const io3 = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
  const e3o = (k) => 1 - (1 - k) ** 3;
  /** Ease out with overshoot. */
  const back = (k) => 1 + 2.9 * (k - 1) ** 3 + 1.9 * (k - 1) ** 2;
  /** Damped spring from 0 to 1, dt seconds after it starts. */
  const spring = (dt) => (dt <= 0 ? 0 : 1 - Math.exp(-7 * dt) * Math.cos(13 * dt));
  /** Repeatable "random" 0..1 for a number. */
  const hash = (n) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.547;
    return v - Math.floor(v);
  };
  /** Keyframes [[time, value], ...], eased between keys and held outside them. */
  const kf = (t, keys) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        return lerp(keys[i - 1][1], keys[i][1], io3(seg(t, keys[i - 1][0], keys[i][0])));
      }
    }
    return keys[keys.length - 1][1];
  };
  /** Hand-held drift [x, y]: two sines that never visibly loop. */
  const drift = (t, amp) => [
    amp * Math.sin(t * 0.37) + 0.4 * amp * Math.sin(t * 0.91),
    amp * 0.7 * Math.sin(t * 0.29 + 1),
  ];
  /** Damped shake [x, y, roll] after a hit at t0. */
  const jolt = (t, t0, amp) => {
    const dt = t - t0;
    if (dt < 0 || dt > 0.8) return [0, 0, 0];
    const k = Math.exp(-dt * 7);
    return [
      amp * 0.4 * k * Math.sin(dt * 47),
      amp * k * Math.cos(dt * 61 + 0.6),
      amp * 0.025 * k * Math.sin(dt * 39),
    ];
  };
  /** Small bob after a crane lands, as a share of its travel. */
  const settle = (t, t0) =>
    t > t0 ? 0.035 * Math.exp(-(t - t0) * 5) * Math.sin((t - t0) * 9) : 0;
  const pullLog = (k, from, to) => from * (to / from) ** k;
  const dollyF = (subjectZ, camZ, scale) => scale * (subjectZ - camZ);

  const cam = (options) => ({ x: 0, y: 0, z: 0, f: 600, roll: 0, focus: 1000, dof: 0, ...options });
  /** Draws one layer in its own units, or nothing when it is behind the lens. */
  const plane = (ctx, c, z, draw) => {
    const d = z - c.z;
    if (d < 12) return;
    const scale = c.f / d;
    const blur = c.dof > 0 ? c.dof * Math.abs(1 / d - 1 / Math.max(c.focus - c.z, 1)) * c.f : 0;
    ctx.save();
    ctx.globalAlpha *= smooth(seg(d, 12, 60));
    if (blur >= 1.2) ctx.filter = "blur(" + blur.toFixed(1) + "px)";
    ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
    ctx.rotate((c.roll * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.translate(-c.x, -c.y);
    draw();
    ctx.restore();
  };

  return { clamp01, lerp, seg, smooth, io3, e3o, back, spring, hash, kf, drift, jolt, settle, pullLog, dollyF, cam, plane };
})();
`,
  "scripts/start.mjs": `// Starts a Studio video: makes its folder from the template, so the preview plays at once.
//   node start.mjs videos/<name> 1080x1920 15 3d     (or print, or free)
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [folder, size = "", seconds = "", look = ""] = process.argv.slice(2);
const template = { "3d": "film-3d.js", print: "film-print.js", free: "film.js" }[look];
const [, width, height] = /^([1-9][0-9]*)x([1-9][0-9]*)$/.exec(size) ?? [];
if (!folder || !width || !(Number(seconds) > 0) || !template) {
  console.error("Usage: node start.mjs videos/<name> <width>x<height> <seconds> <3d|print|free>");
  process.exit(1);
}
const film = path.join(folder, "film.js");
if (existsSync(film)) {
  console.error(film + " exists already. Edit it.");
  process.exit(1);
}
const assets = path.join(path.dirname(fileURLToPath(import.meta.url)), "../assets");
mkdirSync(folder, { recursive: true });
for (const name of ["font.js", "camera.js", "scene3d.js", "print.js", "player.js"]) copyFileSync(path.join(assets, name), path.join(folder, name));
writeFileSync(
  film,
  readFileSync(path.join(assets, template), "utf8")
    .replace(/const W = \\d+;/, "const W = " + width + ";")
    .replace(/const H = \\d+;/, "const H = " + height + ";")
    .replace("duration: 4,", "duration: " + Number(seconds) + ","),
);
// Last: the preview opens when this page appears.
copyFileSync(path.join(assets, "index.html"), path.join(folder, "index.html"));
console.log("The preview plays. Edit " + film + ", one shot at a time.");
`,
  "scripts/render.mjs": `// Renders a Studio video folder frame by frame. No packages: it drives an installed Chrome or Edge.
//   node render.mjs <folder>                      final.mp4
//   node render.mjs <folder> --out draft.mp4 --from 3 --to 6
//   node render.mjs <folder> --stills 0.5,2,4.5   review/stills.jpg, up to 8 moments side by side
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string", default: "final.mp4" },
    from: { type: "string" },
    to: { type: "string" },
    stills: { type: "string" },
  },
});
const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const root = path.resolve(positionals[0] ?? ".");
const page = path.join(root, "index.html");
if (!existsSync(page)) fail("No index.html in " + root);
// Reading a canvas takes about 20 ms. A screenshot, which DOM and SVG films need, takes about 60 ms,
// but a full second on Windows while the GPU is on.
const canvasStage = /<canvas\\b[^>]*\\bid=["']?stage\\b/i.test(readFileSync(page, "utf8"));

const findBrowser = () => {
  const windows = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .flatMap((base) => [
      path.join(base, "Google/Chrome/Application/chrome.exe"),
      path.join(base, "Microsoft/Edge/Application/msedge.exe"),
    ]);
  const mac = ["Google Chrome", "Microsoft Edge", "Chromium"].map(
    (name) => "/Applications/" + name + ".app/Contents/MacOS/" + name,
  );
  const linux = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"].flatMap(
    (name) => (process.env.PATH ?? "").split(path.delimiter).map((dir) => path.join(dir, name)),
  );
  const candidates = { win32: windows, darwin: mac }[process.platform] ?? linux;
  return [process.env.CHROME, ...candidates].find((file) => file && existsSync(file));
};
const browserPath = findBrowser();
if (!browserPath) fail("Chrome, Edge or Chromium is needed. Install one, or set CHROME to its path.");
if (!options.stills && spawnSync("ffmpeg", ["-version"]).error) fail("ffmpeg is needed and is not on PATH.");

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
};
const server = http.createServer((request, response) => {
  const file = path.join(root, decodeURIComponent(new URL(request.url, "http://x").pathname));
  if (!file.startsWith(root + path.sep) || !existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

const profile = mkdtempSync(path.join(os.tmpdir(), "studio-render-"));
const browser = spawn(
  browserPath,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "--no-first-run",
    "--no-default-browser-check",
    "--force-color-profile=srgb",
    "--hide-scrollbars",
    ...(canvasStage ? ["--enable-gpu", "--ignore-gpu-blocklist"] : ["--disable-gpu"]),
    "about:blank",
  ],
  { stdio: "ignore" },
);
const browserGone = new Promise((resolve) => browser.once("exit", resolve));
const close = async () => {
  server.close();
  browser.kill();
  await browserGone;
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    // Windows can hold the profile for a moment longer; it is in the temp folder and harmless.
  }
};

const connect = async () => {
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let tries = 0; tries < 150; tries++) {
    if (existsSync(portFile)) {
      const [port, address] = readFileSync(portFile, "utf8").split("\\n");
      if (address) return new WebSocket("ws://127.0.0.1:" + port + address);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("The browser did not start.");
};

const encoder = (from, frames, film) => {
  const out = path.resolve(root, options.out);
  mkdirSync(path.dirname(out), { recursive: true });
  const seconds = String(frames / film.fps);
  const sound = film.audio
    ? ["-ss", String(from / film.fps), "-i", path.join(root, film.audio), "-map", "0:v", "-map", "1:a", "-af", "apad", "-c:a", "aac", "-b:a", "192k"]
    : [];
  const ffmpeg = spawn(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "png", "-framerate", String(film.fps), "-i", "-", ...sound,
      // H.264 needs even sides; bt709 tags keep players from shifting the colours.
      "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709,format=yuv420p",
      "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      "-movflags", "+faststart", "-t", seconds, out],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const done = new Promise((resolve, reject) =>
    ffmpeg.on("close", (code) => (code === 0 ? resolve() : reject(new Error("ffmpeg failed with code " + code)))),
  );
  // Handled here so a failure mid-render is reported by finish(), not as a crash.
  done.catch(() => {});
  ffmpeg.stdin.on("error", () => {});
  return {
    out,
    write: (png) => ffmpeg.stdin.write(png) || Promise.race([new Promise((resolve) => ffmpeg.stdin.once("drain", resolve)), done]),
    finish: () => (ffmpeg.stdin.end(), done),
  };
};

try {
  const socket = await connect();
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error("Could not connect to the browser."));
  });
  const waiting = new Map();
  let nextId = 0;
  let sessionId;
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const call = waiting.get(id);
    waiting.delete(id);
    if (error) call?.reject(new Error(error.message));
    else call?.resolve(result);
  };
  socket.onclose = () => waiting.forEach((call) => call.reject(new Error("The browser closed.")));
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      waiting.set(++nextId, { resolve, reject });
      socket.send(JSON.stringify({ id: nextId, method, params, sessionId }));
    });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };

  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  sessionId = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await send("Page.enable");
  await send("Page.navigate", { url: "http://127.0.0.1:" + server.address().port + "/index.html?capture" });
  for (let tries = 0; !(await evaluate("document.readyState === 'complete' && 'capture' in window")); tries++) {
    if (tries > 300) throw new Error("index.html did not load player.js, or film.js has an error. Open the preview to see it.");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await evaluate("window.capture.ready");
  const film = await evaluate("(({ width, height, fps, duration, audio }) => ({ width, height, fps, duration, audio }))(window.film)");
  await send("Emulation.setDeviceMetricsOverride", { width: film.width, height: film.height, deviceScaleFactor: 1, mobile: false });
  const frameAt = async (n) => {
    const draw = "await window.capture.draw(" + n / film.fps + ");";
    if (canvasStage) {
      // Read in the same task as the draw, before a WebGL canvas is cleared.
      const url = await evaluate("(async () => { " + draw + " return document.getElementById('stage').toDataURL('image/png'); })()");
      return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
    }
    await evaluate("(async () => { " + draw + " })()");
    const { data } = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    return Buffer.from(data, "base64");
  };

  if (options.stills) {
    const times = options.stills.split(",").map(Number);
    if (times.length > 8 || !times.every((time) => time >= 0 && time <= film.duration)) {
      throw new Error("--stills takes 1 to 8 times between 0 and " + film.duration + ", such as 0.5,2,4.5");
    }
    // One small picture: agents keep every picture they open, and full frames soon fill a chat.
    const wide = film.width > film.height;
    const columns = Math.min(times.length, wide ? 2 : film.width === film.height ? 3 : 4);
    const scale =
      times.length === 1
        ? Math.min(1280 / Math.max(film.width, film.height), 1)
        : 1280 / columns / film.width;
    const cell = [Math.round(film.width * scale), Math.round(film.height * scale) + 24];
    await evaluate(
      "window.sheet = Object.assign(document.createElement('canvas'), " +
        JSON.stringify({ width: cell[0] * columns, height: cell[1] * Math.ceil(times.length / columns) }) +
        ").getContext('2d'), true",
    );
    for (const [index, time] of times.entries()) {
      const frame = await frameAt(Math.round(time * film.fps));
      const x = (index % columns) * cell[0];
      const y = Math.floor(index / columns) * cell[1];
      await evaluate(
        "(async () => { const picture = new Image(); picture.src = 'data:image/png;base64," + frame.toString("base64") + "'; await picture.decode();" +
          "sheet.imageSmoothingQuality = 'high'; sheet.fillStyle = '#000'; sheet.fillRect(" + [x, y, ...cell] + ");" +
          "sheet.fillStyle = '#fff'; sheet.font = '15px sans-serif'; sheet.fillText('" + time.toFixed(2) + " s', " + (x + 6) + ", " + (y + 17) + ");" +
          "sheet.drawImage(picture, " + [x + 1, y + 24, cell[0] - 2, cell[1] - 24] + "); })()",
      );
    }
    const url = await evaluate(
      "[0.8, 0.6, 0.4].map((quality) => sheet.canvas.toDataURL('image/jpeg', quality)).find((url, index) => index === 2 || url.length < 400000)",
    );
    mkdirSync(path.join(root, "review"), { recursive: true });
    const file = path.join(root, "review", "stills.jpg");
    writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
    console.log(file);
    // The looks notice plain mistakes by themselves: words on top of each other, a product too small to see.
    await evaluate("window.studioFinal = true, window.capture.draw(film.duration)");
    for (const problem of await evaluate("[...(window.studioChecks ?? [])]")) console.log("FIX: " + problem);
  } else {
    const from = Math.round(Number(options.from ?? 0) * film.fps);
    const to = Math.round(Number(options.to ?? film.duration) * film.fps);
    const video = encoder(from, to - from, film);
    const started = Date.now();
    for (let n = from; n < to; n++) {
      await video.write(await frameAt(n));
      if ((n - from) % 60 === 0) console.log("frame " + (n - from) + "/" + (to - from) + ", " + Math.round((Date.now() - started) / 1000) + " s");
    }
    await video.finish();
    console.log(video.out);
  }
  // Asked to quit, the browser also stops its helper processes, which kill() leaves on Windows.
  send("Browser.close").catch(() => {});
  await Promise.race([browserGone, new Promise((resolve) => setTimeout(resolve, 5000))]);
  await close();
  process.exit(0);
} catch (error) {
  await close();
  fail(error.message);
}
`,
};
