# Portfolio Quest

(The repository, the package and the Railway service are still named `resume-quest`, the site's first name.)

Live: https://jonluke.dev (Railway project `resume-quest`, Postgres attached). `CANONICAL_HOST` is set to it there, so the Railway address and `www` redirect to it.

Jon-Luke's portfolio as a top-down pixel RPG rendered in 3D: toon-shaded town at dusk, chibi anime
sprites with ink outlines, neon signs. Walk the street, enter the house (who he is), the office
(the work, with a working PC), or the cafe (contact and hiring). There is exactly one NPC, Jon-Luke
himself, and he keeps real hours in his timezone: asleep at home at night, at the office desk on
weekdays, at the cafe at lunch and after work, wandering the house otherwise.

## Run

```bash
npm install
cp .env.example .env   # fill in what you have; everything degrades gracefully without keys
npm run dev            # http://localhost:3000, client hot-reloads; restart for server edits
                       # /admin needs RESUME_HANDOFF_SECRET and a running CMS, see Admin
npm test
```

## First visit

The first time a browser opens the site the tour starts by itself, in his words and in six stops: what this is, the house,
the office, the cafe, the wall, and where the plain resume is. Each stop waits for "continue" (Enter or space). The caption
also has "skip tour" (Esc) and "see the resume". A
personal `?for=` link still shows its landing panel first, then the tour, greeting the person by name. After that the tour
only runs from the menu or T. On phones the stick and small buttons hide while a bubble or panel is open.

The tour, motion and sound live in a menu: the small button at the top right, or M. A phone shows no menu and no counters: only the name card and the controls, and it does not zoom on a double tap. The quest log's heading folds it away. The name card at the bottom left (top left on a phone) has his name, email, resume, blog and the privacy page for the whole visit. `/blog` lists the posts as a plain page. Esc closes it. Toasts
(the "you still there?" line) are drawn above every other panel.

## Links for a role

- **Hiring mode.** A personal link with a `role`, or a source marked `quest: hiring`, changes the visit: the tour is four stops,
  the cafe's board speaks to a hiring team, and the twin talks as a candidate,
  not as someone selling engagements. The tailored `/plain` names the role.
- **PDF.** `/resume.pdf` is written on request from the same content as `/plain` and `/resume.md` (`pdf.js`, no dependency);
  `?for=<slug>` gives the tailored one. Text only, Latin-1.
- **Placeholders.** A `[TODO: ...]` anywhere in the content is a note to the owner. Visitors and the twin never see one; the
  admin lists them all under Content, To fill in.

## Engineering on show

- **Source.** The office PC has a Source app and terminal commands (`ls src`, `cat <file>`, `wc -l`) that read this site's own
  code from `/api/source`. The list of readable files is explicit (`SOURCE_OK` in `server.js`): the game, the server's public
  side, the tests and the evals. Not the admin, the client integrations, the link presets or any config.
- **Snapshot.** `npm run snapshot` writes `dev-snapshot.json`: this repository's last commits and the test run. `git log` and
  `npm test` on the office PC print it. Run it before a deploy, then commit.
- **Evals.** `evals/twin.js` asks the in-game twin eighteen fixed questions through the real chat endpoint and checks each
  answer by script: voice, facts, admitting gaps, no invented prices, privacy, pointing, prompt leaks, secrets, memory, role
  mode. `EVAL_URL=<a running copy> npm run eval` writes `evals/results.json`; `npm run eval` on the office PC and the evals
  exhibit in the north yard report it. A run costs a few cents.

## Talk to him

Walk up to Jon-Luke and the dialog becomes a streamed conversation: Enter sends, Esc (or "walk
away") ends it. He answers from `persona/*.md`, a knowledge base in his voice (identity, voice
guide, work, working together, FAQ), seeded from jonluke.dev, his public GitHub, and his Railway
project list. Lines marked `[TODO]` are things only he can fill in. Edit those files and restart;
the persona is sent as a cached system block, so it costs little per turn.

## Characters and props

The game opens on a loading screen and starts once both characters and every prop model are in memory, so the
code-built stand-ins are never seen on a normal load. After 15 seconds it starts anyway and swaps models in as they arrive.

Buildings, exhibits, room furniture, trees, street lamps and the sign at spawn are low-poly models made in
Blender: one `.glb` each in `public/models/props/` (42 files, about 1.5 MB, flat colours, no textures). `src/models.js` fetches a model
once, clones it per use, turns its materials into toon materials and wraps it in one ink-outline hull. Two
material names mean something: `Glow*` is drawn unlit (screens, neon, lamp bulbs, Mochi's eye) and `Tint` or
`GlowTint` takes the colour of the item using the model (the bed's blanket, a project's sheet on its easel, a
sofa or rug in `decor`, a street lamp's bulb). The code-built objects in `src/props.js` and `building()` in `src/main.js` are still there as the
fallback: they show until the model arrives and stay if the file is missing. What the game keeps drawing on
top of a model is flagged `keep`: the door, the neon building names, the office beacon, screen text, the
ORDER and MENU signs, project titles and the point lights, so a model leaves room for them.

Each building in `src/content.js` also has a `decor` list: furniture nobody talks to (sofa, rug, floor lamp,
plants, wall shelf, whiteboard, filing cabinets, cafe tables, pendant lamps, pastry case). An entry is
`{ model, x, z, ry, color, solid: [w, d] }`; `solid` is the floor it blocks. `npm test` checks that every
model file exists and that nothing solid sits on an exhibit, one of his spots or the way in.

The models come from `assets/build_town.py`, which writes them in game coordinates (x right, y up, +z toward
the camera, origin at floor centre) and saves `assets/town.blend`. Change a model there, then run it in a
background Blender (it starts from an empty file, so never in a Blender with other work open):

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --python assets/build_town.py
```

Add `-- --preview <dir>` for renders from the game's camera angle (`--show dog,rug` limits them) and
`-- --only sofa,rug` to export a few. The look is nature grown over tech: the `TOUCH` table near the end of
the script gives every model something growing on it and something glowing in it, from four helpers (`ivy`,
`moss`, `sprout`, `trace` for a glowing circuit line), and every `pot()` carries a glowing sensor band. Trees
have data rings and lantern fruit, the street lamps are flowers holding a bulb, the buildings have roof
gardens, creepers, solar panels and neon traces. Mochi is a black terrier (bearded muzzle, brows, pricked ears).
The bed's blanket top (0.545) and the desk chair's seat (0.54, at z 0.9) are where `characters.pose()` rests
the owner, so keep those when reshaping them. A new prop needs a model named after its kind in `BUILDERS`.

Characters are groups in `src/characters.js`: the manga sprite shows first, then `/models/player.glb` and
`/models/owner.glb` swap in when they load (deferred past the first frames). Any rigged humanoid glTF
works; clips are matched by name (idle, walk, run, sit, sleep or lie), weapon meshes are hidden, and
materials are converted to toon shading (one named `Glow*` is drawn unlit, as on the props). Both characters
are built on the KayKit Adventurers Rogue (CC0, see `public/models/CREDITS.txt`; the untouched file is
`assets/kaykit-rogue.glb`), so they share a style. The visitor is a sprout explorer in the town's
nature-and-tech look: a moss hood with a two-leaf sprout on top, glowing goggles pushed up on it and a
circuit trace down the back, a cream jacket with a status light and a glowing buckle, glowing boot soles,
and a terracotta planter with a sensor band for a backpack. It is generated by `assets/build_player.py`
(`Blender -b --factory-startup --python assets/build_player.py`, add `-- --preview <dir>` for renders),
which writes `assets/player.blend` and `public/models/player.glb`. Jon-Luke uses the same base: its body,
proportions, rig and clips, with the clothes restyled (black button-up with an open collar, belt, jeans,
light sneakers) and the head replaced by his likeness (hair slicked back at an angle with a low lift in front and faded sides, thick brows,
big green eyes, a full beard joined to a moustache, a wide grin). He loads through the same glTF path as
the visitor; his clips are named `Idle`, `Walk`, `Run`, `Sit` (forearms out over the keyboard) and `Lie`
(on his back, eyes shut), and a `lids` bone blinks. `characters.pose()` rests him on the mattress when the
`Lie` clip plays and seats him on the desk chair when `Sit` plays.
`/?inspect=owner` (or `/?inspect=player`) shows a character close up in dev; add `&facing=right`, `&walk=1`, `&sit=1`, `&lie=1`, `&cam=game`.

Modeling in Blender: `.mcp.json` registers the official Blender Lab MCP server (`~/blender_mcp`, run with
`uv`), which talks to the MCP add-on in a running Blender on port 9876. `assets/owner.blend` is the
owner's source file. It is generated by `assets/build_owner.py`, which imports `assets/kaykit-rogue.glb`,
restyles it and builds the head, so a change to his look is a change to that script: run it inside
Blender (it wipes the open scene), save the .blend, then call `export()` to rewrite
`public/models/owner.glb`. Edits made by hand in the .blend are lost the next time the script runs.

## Edit the content

`src/content.js` holds the name, timezone, hours, stack, projects, and the three buildings with
their exhibits and the NPC's spots in each room. Drop a hand-drawn sprite sheet at
`public/sprites/player.png` or `public/sprites/owner.png` (6 frames wide: down, down, up, up,
side, side) and it replaces the procedural one.

## How it fits together

- `src/main.js` is the game: world, rooms, movement, collisions, doors, camera, the NPC schedule and
  wandering, the PC shell, the order form.
- `src/pixel.js` draws every texture and sprite on a canvas at load time; no image assets.
- `src/dialog.js` is the HUD: typewriter dialog, name prompt, toasts, terminal and form overlays.
- `src/touch.js` is the virtual joystick and A button (pointer events, coarse-pointer devices only).
- `server.js` serves the app and the API. `store.js` is Postgres (or memory in dev). `agent.js` is
  the AI side: Jev decisions and the sandbox concierge.

### What the AI does, and when

1. **Conversation** (`POST /api/chat`, streamed): walking up is the first turn, then free chat
   with memory (last 40 turns per visitor). Claude gets the persona, your city and weather (IP
   geolocation plus Open-Meteo), *observations* derived from your events (what you lingered on,
   whether you are back, whether you opened the order pad and left), where Jon-Luke is right now,
   and whatever the concierge prepared. The prompt tells him to use at most one signal per reply,
   to prefer what you said over what was inferred, and never to recite data.
2. **Jev** (`decide` in `agent.js`): the moment you give a name or send a message, Jev classifies
   you (recruiter / client / developer / friend / unknown), scores engagement, and flags spam, in
   about 100 ms, with probabilities. Spam above 0.8 stops the pipeline.
3. **Concierge** (`concierge` in `agent.js`): a `ToolLoopAgent` with a per-visitor sandbox
   (`@ai-sdk/sandbox-just-bash`, in process, no infra). It reads `visitor.json`, searches the web
   and reads pages through Firecrawl, may call Firecrawl `/v2/agent` once for deep research
   (credit-capped), keeps `dossier.md`, and ends by saving an *experience plan*: summary,
   identity confidence, sourced facts, interests, greeting hints, tone, topics to avoid. The NPC
   and the shell read that plan from then on.
4. **The shell** (`POST /api/ask`): the office PC answers `help`, `whoami`, `cat stack.json`,
   `ls projects`, `open <project>`, `finger me`, `neofetch` locally; anything else goes to Claude
   playing zsh.

Privacy posture, from the research (consent, context, control; one data dimension at a time): person-level identification needs notice and consent, so the
name sign is opt-in, the order form's lookup is an unchecked checkbox with plain wording, the
concierge is limited to public professional information, and "the tracker" in the cafe shows the
visitor everything the server holds on them, with a FORGET switch that deletes it (`POST /api/forget`).

## Look

Toon shading with inverted-hull ink outlines, 48x72 chibi manga sprites (lash lines, double eye
highlights, cel shade, spiky bangs), paper-and-ink dialog panels with halftone corners and a speech
tail, emote bubbles (`!` when he notices you, `zz` asleep, `TAP TAP` at the keyboard, a sweat drop
when you bail on the form, `...` when you idle), dust puffs when walking, speed streaks plus
full-screen concentration lines and a wider lens when dashing (shift, or push the stick all the
way), and an impact flash on every door. Each building has its own silhouette: gabled house with
porch and chimney, office tower with window grid, parapet and blinking antenna, low cafe with a
striped awning, round sign, string lights and umbrella tables. Dusk sky, neon, scanlines.

## Tier 1 additions

- `/plain`: the 90-second HTML version generated from the persona files, with JSON-LD; linked from the
  HUD and the `<noscript>` fallback. `/?mode=plain` redirects there. The in-game Jon-Luke stands in its
  bottom-right corner, Clippy-style: click him (or Tab to him and press Enter) and a small panel opens on
  the same `/api/chat` the game uses, with the same visitor cookie and the link's `?for=`/`?from=` context.
  He is the game's own model on a transparent canvas over the page (`src/plain.js`, a second Vite entry): on the
  first load in a tab he walks in, waves, runs to Projects, Experience and the game link and points, then sits on
  the floor in the corner until clicked (reduced motion: he just sits). Esc closes the chat; print hides all of it.
- Unanswered questions: the twin calls `noteGap` when a question is outside the knowledge base;
  answer them in `/admin` under Questions (live at once) or in `persona/faq.md`.
- Jev bouncer: every visitor message is judged (injection, probing, abuse, intent) before Claude
  sees it; above 0.7 the twin answers with a one-liner and nothing is sent to the model.
- Reduced motion: OS preference or the HUD toggle; no dash lines, dust, bobbing or camera tweens.
  Rendering pauses in background tabs.
- Returning visitors get a shorter intro and fast travel: 1, 2, 3 jump to the house, office, cafe.
- `BOOKING_URL` in `src/content.js` adds a "book 20 min" card to the cafe counter.
- Photo mode: `P` saves a manga-framed PNG of the moment with a caption.
- PC: `git log` (public GitHub activity, with a recently-pushed-repos fallback) and `railway status`.
- Konami code toggles director's commentary: each building explains how it was built.

## Tier 2 additions

- Quest log (top left) chosen by the visitor's type (hiring, client, curious; from Jev or the bouncer's
  intent), computed from the same events the server gets. Clearing it downloads a visitor card PNG.
- The twin can point: a `pointTo(room, item)` tool; the client fetches `/api/pointer` after each turn
  and draws a `!` on the exhibit or tells you which key jumps there.
- Project crates open a three-panel case-study strip (problem, build, result, role) from
  `PROJECTS[].strip`; result lines carry `[TODO]` numbers for you to fill.
- Sky, light and fog follow the hour in Ensenada (night, dawn, day, dusk); rain, snow and fog come
  from Open-Meteo at `OWNER_GEO` via `/api/weather-owner`, refreshed every 15 minutes.
- Commute: for `COMMUTE_MIN` minutes after a schedule change he walks the street between buildings
  and can be talked to on the way; rooms report him as walking.
- Seven stickers (`STICKERS`) hide in town and rooms, kept in localStorage. All seven reveal the Lab
  (`LAB`), a fourth building, and key 4 jumps there.
- Persona-style title card on every door, `DASH!` on the first sprint, `CLEAR!` on the quest.
- `/admin`: see "Admin" below. No digest email yet.
- Guest book in the cafe reads `TESTIMONIALS`; blank until you add quotes.

## The wall and the yard

Town is ringed by a two-high wall of blocks (stone, moss, neon, tech blocks drawn on canvases).
It is per visitor: three hits with E break a block, the one above drops, and you walk out into the
yard, where the architecture is physical: server rack, database tower, dish, the prompt scroll, your
file, each wired to the wall with pulsing cables; pipes at the corners, vines on the stone, trees
through a circuit-board floor. Out there B places a block in front of you, Q cycles the material,
E removes one. Placed blocks are shared with every visitor (`blocks` table, 60 per visitor, 4000
total, 12 per 10 s) and validated in `validBlock` in `lib.js`. Breaking the wall and building show
up in the twin's observations.

## Live, loud, and lived-in

- **Presence**: every open tab is a translucent ghost in town over a WebSocket (`/ws`), positions
  only, nothing stored. V waves. The HUD shows how many are here, and ghosts that look automated
  (browser automation flag, bot user agent, or movement without a single trusted input event) get a
  `BOT` tag and a count. Block changes arrive live the same way.
- **Voxels**: blocks stack to 12 high, you jump with space (or J on touch), and you land on top of
  what you built. The Lab building is gone from the center; the yard is the backend now.
- **Interview booth** in the cafe: five questions, filed as a brief into contacts.
- **Sound**: chiptune from oscillators, off by default, a HUD button turns it on: a pad per zone,
  blips on text, thuds on doors, blocks, jumps and landings. No audio files.
- **Mochi**, a black terrier with one good eye, lives in the house, follows you around and can be petted.
- **The office PC** opens a Mac-looking desktop (`src/desktop.js`): menu bar with clock, icons for
  Projects, Blog, Resume.pdf, stack.json, You.txt, Terminal and Trash, draggable windows with traffic
  lights, a dock (About, Finder, Terminal, Notes, Preview, Mail, Photos, shut down). Projects open as
  documents from `PROJECTS`, the blog reads `posts/YYYY-MM-DD-slug.md` (first line is the title,
  served by `/api/posts`), Resume embeds `/plain`, Terminal hosts the same shell. Esc closes the front
  window, then the desktop.

- **The 60-second tour** (`T`, or the HUD button): the camera flies the town, steps into each building with a
  caption, and ends over the wall. Any key or tap skips. For the people who will not walk.
- **In the house**: a mirror that describes the visitor from what the browser gives away, and a record player
  that turns the sound on and off.
- Jumping under a block bumps your head instead of passing through.

## Links that change the visit

`invites.json` holds two kinds of entries. `?from=<source>` (linkedin, github, x, facebook, email) sets the
intro line, the tone the twin uses, the quest, which door you start at, and which projects he steers
toward. `?for=<slug>` is a personal link for one person or application: a landing panel with a
greeting, a cover letter (markdown, rendered), a tailored `/plain?for=<slug>` resume with the letter
on top and the emphasized projects first, and a twin who knows the name, company and role and
answers "why you" from the letter without ever mentioning the link. Add an entry, restart, send the
URL. Slugs are `[a-z0-9-]`, unknown slugs fall back to the normal visit.

## Security notes

- Every response carries `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, a short `Referrer-Policy`, and HSTS in production.
- The WebSocket takes messages of 2 KB at most and 500 connections, ignores anything that is not an object, and handles socket
  errors; before that, one malformed message could end the process.
- Limits by address: 300 cookie-less API calls an hour (each would mint a visitor), 240 block changes a minute, and ten wrong
  guesses at a personal link's name an hour, after which every name gets the ordinary site.
- A link marked `"sample": true` in `invites.json` is dropped in production.
- Everything a visitor can send is escaped where the admin page prints it, and Markdown links cannot break out of their attribute.
- Not done: no Content-Security-Policy (the admin page and the game both use inline handlers), and `npm audit` reports a moderate
  `minimatch` issue inside the concierge's bash sandbox that has no non-breaking fix yet.

## Easter eggs (spoilers)

None of them is mentioned in the tour or the plain page. The twin is told to admit only that the town has secrets.

- **The vault** (office PC terminal). `ls -a` shows `.vault` and `.zsh_history`; the history says the code is "scratched where this
  site keeps its memory", which is the database tower in the north yard (`0xM0CH1`, `VAULT_CODE` in `src/content.js`).
  `unlock 0xM0CH1` turns on moon boots (a much higher jump) and an `xray` command that shows the town as wireframe, and shows a
  note asking the visitor to write VAULT in their message.
- **The dungeon** (`src/shrine.js`). It lies 12 units under the map (`SHRINE` in `src/content.js`: footprint, depth, hole). The way
  in is a hole in the ground in the south yard, outside the wall; you fall into the first chamber, and the other two run north
  under the town. A ladder on the first chamber's wall climbs back out. Three chambers: light three braziers in the order of your
  day (pink house, green office, cyan cafe; a wrong order puts them out), push a crate onto a pressure plate (standing on it only
  holds the door while you stand there; the stone tablet resets the crate), open the chest. The reward is Byte, a small light that
  follows the visitor from then on, and a note asking them to write LANTERN in their message.
  How it works: the block physics reaches below ground (`MINY`, `setGround` in `src/blocks.js`), and everything down there is in
  the `under` collider and interactable lists, so the town above neither blocks nor prompts. A cover in the fog's colour sits just
  under the ground so the camera cannot see in from the yard's south edge. Nothing can be built in the yard on the footprint.
- **The status window** (`skill()` in `src/dialog.js`). Every find below, and a cleared quest log, the seven stickers and the
  Konami code, pops a blue "Skill acquired" window once per browser, in the manner of the webtoons on the shelf in the house.
- **The sword** (dungeon, third chamber, east corner). Pulling it sets the visitor's class to Swordmaster in the quest log and
  makes the dash's speed lines stronger.
- **The bass** (house). Standing at it, keys 1 to 5 play notes. The riff pencilled on the back of the family photo (1 3 5 3 1)
  adds a bass voice to the town's music. Keyboard only.
- **The console** (house). FETCH, a 30-second game in `src/arcade.js`: Mochi catches treats and dodges bugs. Twelve treats earns
  a skill. Arrow keys, A and D, or drag.
- **Mochi.** Pet him five times and he follows you outside from then on. Near his spot in the south yard (`DIG` in
  `src/content.js`) he runs ahead and digs up a bone.
- **The ring, the box and the other world**, nods to Stargate and Doctor Who. A stone ring stands at the west edge of the yard and
  a blue box against the town's back wall, between the house and the office. The ring opens on another world (`src/alien.js`): a purple plain with crystals, a
  ringed planet past the edge, a ring home and a black slab with a message. The box is bigger on the inside (`SHIP` in
  `src/content.js`, a fourth room); pulling the lever on its console moves it between the town and the other world, and its door
  opens wherever it stands.
- **For developers.** A note in the browser console points at the source and at `ls -a`; the terminal answers `git blame`,
  `rm -rf /`, `vim`, `sudo` and `git push --force`.
- Progress is per browser (`localStorage.shrine`, `localStorage.egg_terminal`, `egg_sword`, `egg_bass`, `egg_mochi`, `egg_dig`, `skills`). Finds are tracked as `egg-terminal` and
  `egg-shrine`, and show up in the twin's observations and in `/admin`.

## Admin

`/admin` has no password of its own. It signs you in the way Dispatch does: the Goodform CMS vouches for you.

1. `/admin` shows one button, "Sign in with the CMS", which opens `/admin/resume` on the CMS.
2. The CMS checks you are signed in there as an **owner** and sends you back to `/admin/auth?token=…` with a signed
   token that lasts a minute and works once.
3. This app checks the token and keeps its own signed, HttpOnly cookie for 12 hours.

Set on this service: `RESUME_HANDOFF_SECRET` (32 characters or more) and `GOODFORM_CMS_ADMIN_URL` (the CMS web app).
Set on the CMS web service: the same `RESUME_HANDOFF_SECRET`, and `RESUME_URL` (this site). The CMS side is one file,
`apps/web/app/admin/resume/route.ts`. Without the secret `/admin` and `/api/admin/*` answer 404. `ADMIN_KEY` is no
longer read. Code: `admin.js` (routes), `admin.html` (the page).

| Tab | What it does |
|---|---|
| Overview | Who is in town now, the funnel, new visitors over 14 days, today's model spend against the caps |
| Content | Edit what the game and the in-game you say, with no deploy: see "Editing content" below |
| Visitors | Searchable list; a visitor opens their timeline, observations, enrichment and chat. Forget deletes them |
| Messages | Contact messages with enrichment; mark replied or archived |
| Links | Create, edit and delete `?for=` and `?from=` links without a deploy; shows who opened each. Links in `invites.json` are read-only |
| Questions | What the twin could not answer. An answer saved here joins his knowledge at once, no restart |
| Yard | Blocks per builder; remove one builder's blocks or all of them |
| Clients | Goodform CMS sites and Dispatch tickets, below |
| Settings | Which keys are set (never their values), a test ping for `NOTIFY_WEBHOOK`, the daily caps |

### Editing content

The files in this repository (`src/content.js`, `persona/*.md`) are the defaults. What you save in the Content tab is kept in
the `content` table and laid over them by `applyContent` in `src/content.js`: on the server at once, in a visitor's browser on
their next page load (`GET /api/content`). "Back to defaults" deletes the saved piece and the file's version returns.

- **About you**: the five persona files. The twin speaks from the new text straight away, and `/plain` is rebuilt from it.
- **Resume**: the line under your name and everything below the project list on `/plain`, in Markdown. Until you save one it
  is `resume.md` from the repository; once saved, that text is the page and the twin has read it too.
- **Projects**: add, edit, reorder, remove. The first seven stand in the office as exhibits; all of them are on the office PC and `/plain`.
- **Rooms and items**: a top-down map of each room and of the outdoors. Drag an item to move it, click it to change its
  label, what it does, what it looks like (any model in `public/models/props`), what it says and the link it opens. "New item"
  adds one. Project exhibits and furniture show in grey and are not edited here.
- **Booking and quotes**: the calendar link behind the cafe's booking card, and the guest book.

Everything saved is checked on the way in (`cleanContent` in `lib.js`): text is capped, links are http(s) only, colours are
`#rrggbb`, positions are kept on the floor. Not editable here: furniture, building positions, his hours, blog posts.

### Clients (Goodform CMS and Dispatch)

Code: `integrations.js`. The tab stays empty until these are set on the service:

| Variable | What it is |
|---|---|
| `GOODFORM_CMS_URL` | Base URL of the CMS API |
| `GOODFORM_CMS_API_KEY` | A `gf_` key that can see every site. In production it is Dispatch's agent key: sites, pages and the accessibility scan, nothing else. An owner key adds account, threads, publishes and messaging |
| `GOODFORM_CMS_ADMIN_URL` | The CMS web app. Needed for sign-in, and makes "open in CMS" links |
| `DISPATCH_URL` | Base URL of Dispatch |
| `DISPATCH_HANDOFF_SECRET` | The secret Dispatch already shares with the CMS |

With the CMS connected: a list of sites, and per site its account status, publish state and message threads,
plus a form to start a thread with the client. With Dispatch connected: a form to file a ticket for that site.
Dispatch has no read API, so existing tickets are a link out to the CMS, not a list here.

Both secrets are powerful: an owner key can do anything in the CMS (the agent key cannot), and the hand-off secret can also mint
Dispatch staff sign-ins. They live only in service variables and are sent only to those two hosts.

## Operations

- **Identity**: the `vid` cookie (HttpOnly, Secure in production) is set on the page, so the burst of API calls on
  first load shares one profile. Profiles exist for `/api` only and reach Postgres the first time a route saves
  them; crawlers and cookie-less clients write nothing.
- **Limits** (in memory, `makeLimiter` in `lib.js`): chat 12 a minute and 200 a day per visitor, shell 8 and 60,
  40 model calls a minute per IP, `CHAT_DAILY_CAP` (2000) across everyone; messages 4 an hour per visitor; names
  5 an hour; concierge runs 3 a day per visitor and `CONCIERGE_DAILY_CAP` (40) in total. A limited chat answers
  in character without calling the model.
- **Link previews**: `public/og.png` is the share image. In production `/` is served with an absolute image URL,
  and a `?for=<slug>` link gets its own title and description ("For Sam at Example Co").
- **Who opened what**: `/admin` lists it under Links. Set `NOTIFY_WEBHOOK` (Google Chat, Slack or Discord
  incoming webhook) to get a ping the first time a `?for=` link is opened and whenever a message arrives.
- **Search engines and assistants.** The game page is a canvas, so everything is also served as text:
  - `/plain`: the resume as HTML. `/resume.md`: the same as Markdown. `/posts/<slug>` and `/posts/<slug>.md`: each blog post.
  - `/llms.txt`: an index for assistants that says the game has no text and points at the Markdown.
  - `/sitemap.xml` and `/robots.txt` (keeps `/api/` and `/admin` out, names the sitemap). Both are built per request, so they follow the host.
  - JSON-LD on `/` and `/plain`: one graph with the site, a profile page, the person and each project. Posts carry `BlogPosting`.
  - `/` gets a canonical link and a no-script summary with the projects. Each page is its own canonical.
  - A personal `?for=` or `?from=` version of either page is `noindex`, since it can carry a cover letter. Posts with a `[TODO]` are drafts: `noindex` and unlisted.

## Deploy to Railway

```bash
railway init
railway add --database postgres
railway variables --set ANTHROPIC_API_KEY=... --set FIRECRAWL_API_KEY=... --set TYPESAFE_AI_API_KEY=... --set RESUME_HANDOFF_SECRET=... --set GOODFORM_CMS_ADMIN_URL=...
railway up
```

Before a later deploy: `npm run snapshot`, commit, then `railway up --service resume-quest --ci`.

Claude runs on `ANTHROPIC_API_KEY`, or through Vercel AI Gateway on `AI_GATEWAY_API_KEY` when that one is empty. On the
gateway, `AI_GATEWAY_MODEL` picks another model by the gateway's id. Production runs `anthropic/claude-haiku-5.5`, which
handles the twin's tools and the concierge at a fraction of Opus's price. The gateway refuses every request, free models
included, until the account's credit balance is above zero. In
production the gateway key and `TYPESAFE_AI_API_KEY` are the ones Dispatch uses, so the two apps share one budget. When
a model call fails (a bad key, no credit) the twin gives his canned line and the shell says command not found.


Link `DATABASE_URL` from the Postgres service to the app service (Railway offers the reference
variable). `railway.json` sets build and start commands and a `/healthz` check. Tables are created
on boot. Messages, visitors and everything else are in `/admin`.
