// Everything a visitor can read is defined here. Source: jonluke.dev, pulled 2026-12-02.
export const OWNER = 'Jon-Luke';
export const OWNER_FULL = 'Jon-Luke Diericks';
export const SITE = 'https://jonluke.dev';
export const GITHUB_USER = 'jdiericks';
// How to reach him. This site is jonluke.dev's replacement, so nothing may point at the old site's pages.
export const CONTACT = { email: 'hi@jonluke.dev', linkedin: 'https://linkedin.com/in/thewestbrothers', github: 'https://github.com/jdiericks', medium: 'https://medium.com/@jonluke.diericks' };
export const OWNER_TZ = 'America/Tijuana'; // TODO: confirm; drives when the NPC works, eats and sleeps
export let BOOKING_URL = ''; // TODO: a Cal.com (or similar) link for 20 minutes with the real you; empty hides the counter card
export const HOURS = { wake: 7, workStart: 9, lunch: 12, workEnd: 17, coffeeEnd: 19, sleep: 23 };
export const COMMUTE_MIN = 3; // minutes after a schedule change during which he is walking between buildings
export const OWNER_GEO = { lat: 31.87, lon: -116.6 }; // Ensenada, for the town's sky and weather

// TODO: real client quotes. { quote, who, project }. Empty keeps the guest book blank.
export const TESTIMONIALS = ['SmudgeFree Window Cleaning', 'Teen Care Baja', 'Real Life Lodging', 'JTaskCo'].map(who => ({ quote: '[TODO: their words]', who }));

export const COLS = 26, ROWS = 18, STREET = 13;
export const SPAWN = { x: 13, z: 15 };

// The office laptop, the PC's stack.json and the terminal all print this. It follows the Skills section of resume.md.
export const STACK = { focus: 'full-stack web, the platforms under it, AI agents on top', frontend: ['typescript', 'react', 'next.js', 'vue', 'expo'], backend: ['node', 'hono', 'php', 'python'], data: ['postgres', 'drizzle', 'mongodb', 'redis'], ai: ['claude', 'vercel ai sdk', 'mcp', 'evals'], platform: ['railway', 'vercel', 'turborepo'], loves: 'shipping clean code' };
export const STACK_JSON = `{\n${Object.entries(STACK).map(([k, v]) => `  "${k}": ${JSON.stringify(v).replaceAll('","', '", "')}`).join(',\n')}\n}`; // one key a line, so it fits a dialog

export const PROJECTS = [
  // In portfolio order: the first seven stand in the office as exhibits. strip: the panels a project's easel opens; a [TODO] is a note
  // to the owner that visitors never see. Facts here come from the products' own READMEs and the client sites' public pages.
  // shot: a screenshot shown in the project's details (public/shots). featured: the two he leads with. They get a star in the office, come first on the resume, and the tour names them.
  { id: 'goodform-cms', shot: '/shots/goodform-cms.jpg', name: 'Goodform CMS', featured: true, url: 'https://www.usegoodform.co/', text: 'Goodform CMS: the multi-site CMS behind my client work. One codebase, a static site per client, sites installed from blueprints, with a REST API and MCP built in. Hono, Next.js, Drizzle, Postgres, Railway. Founder and developer.',
    strip: { problem: 'Every client site was its own stack to build, host and keep alive, and none of them could be worked on by an agent.', build: 'Collections with capabilities, installed from blueprints: marketing, store, stays, service booking, healthcare. A Hono API serves REST and MCP from one domain layer, workers build and verify each publish, and every client domain is served as a static site that calls the API only for what must be live: faster pages, better for search and answer engines, and going live or rolling back is a pointer change.', result: 'Five client sites run on it today, including JTaskCo, Teen Care Baja, Real Life Lodging, Pastry Pods and JESA Real Estate. A new site goes from start to client review in three hours or less.', role: 'Founder and developer. Architecture, API, admin, templates, deploys.' } },
  { id: 'dispatch', shot: '/shots/dispatch.jpg', name: 'Dispatch', featured: true, text: 'Dispatch: a ticketing app where AI agents work on client sites and a person approves what must be approved. One ticket is one problem on one site. TanStack Start, TanStack AI, Vercel AI Gateway, Jev, Railway sandboxes. Founder and developer.',
    strip: { problem: 'Small fixes across many client sites, such as alt text, copy and accessibility failures, ate the week, and letting an agent loose on live sites was not an option.', build: 'A ticket queue for agent work. A content agent changes words and images through CMS operations; a code agent runs in a sandbox and ends in a pull request. One rule decides what runs alone: a change visitors cannot see yet and that is easy to throw away. Agents cannot publish, merge, send, bill or delete.', result: 'More than 40 accessibility fixes and client revisions cleared on my client sites, at about a minute a ticket, every one approved by me.', role: 'Founder and developer.' } },
  { id: 'mypets', featured: true, shot: '/shots/mypets.jpg', name: 'MyPets+', url: 'https://mypetsplus.app/', text: 'MyPets+: a pet health and community app for Mexico. Health records shared with the vet, WhatsApp reminders, appointments with local businesses on a map, a community feed, lost-pet QR tags and an AI health assistant. A web app, an admin app, and iOS and Android apps. TypeScript monorepo: Hono, Postgres, Drizzle, Next.js, Expo. Built and maintained by me.',
    strip: { problem: 'A pet owner keeps vaccine cards on paper, books the vet by phone, and has nothing to go on when a pet goes missing.', build: 'One record per pet that the owner and the vet both write in, reminders that arrive on WhatsApp, appointments with nearby clinics and groomers, a neighbourhood feed with lost-pet alerts and adoption posts, a QR tag anyone can scan, and an AI assistant that answers with the record in hand and says when it is an emergency. A Turborepo monorepo: a Hono and Zod API on Postgres and Drizzle, Next.js and React 19 for the web, admin and marketing site, Expo for iOS and Android, Better Auth with passkeys, Stripe, and Vercel AI Gateway for pet matching, post moderation and image descriptions.', result: 'Live at mypetsplus.app, with a free plan and a paid one. Early launch: 295 provider listings, 39 users and 33 pets.', role: 'Developer: web app, admin app, mobile apps.' } },
  { id: 'launchkit', shot: '/shots/launchkit.jpg', name: 'LaunchKit', url: 'https://www.uselaunchkit.com/', text: 'LaunchKit: an all-in-one SaaS business management tool that ships with a website. Founded and built Jan to Aug 2025.',
    strip: { problem: 'Small businesses were paying for five tools (site, booking, invoices, subscriptions, CRM) that never talked to each other.', build: 'One platform with a public website, a multi-business client portal (Vue 3, TypeScript, Pinia) and a v4 API behind it.', result: 'Shipped and live at uselaunchkit.com, built Jan to Aug 2025. Five live sites run on it.', role: 'Founder. Product, front end, API design.' } },
  { id: 'noematic', shot: '/shots/noematic.jpg', name: 'Noematic', url: 'https://www.noematic.io/', text: 'Noematic: run and automate a business through an AI chat. Website, branded client portal, and AI tools for SEO. JS, MCP, AI. Founder, 2026.',
    strip: { problem: 'Owners wanted automation but not another dashboard to learn.', build: 'A business you run by talking to it: AI chat over real operations through MCP tools, a branded client portal, and AI-driven SEO.', result: 'Live at noematic.io, 2026, with its first client on it.', role: 'Founder.' } },
  { id: 'jtaskco', shot: '/shots/jtaskco.jpg', name: 'JTaskCo', url: 'https://www.jtaskco.com/', text: 'JTaskCo: the website for Joseph J. Task & Co, legal document preparation in Illinois. A client site built and published on the Goodform CMS.',
    strip: { problem: 'A legal document preparation practice in Illinois needed a clear, fast site it could keep current without calling a developer.', build: 'A marketing site from the Goodform CMS blueprint, published as a static site on its own domain.', result: 'Live at jtaskco.com. From start to client review in three hours or less. [TODO: enquiries a month, or what the client said]', role: 'Developer, on my own CMS.' } },
  { id: 'teencarebaja', shot: '/shots/teencarebaja.jpg', name: 'Teen Care Baja', url: 'https://www.teencarebaja.com/', text: 'Teen Care Baja: a residential behavioral camp for teens 12 to 17, 90 minutes from San Diego. A brand-new bilingual site built on the Goodform CMS, plus the social media marketing around it.',
    strip: { problem: 'A new residential program for teens had no web presence, and needed families to find it, trust it and join a waitlist before it opened.', build: 'A brand-new site on the healthcare blueprint of the Goodform CMS, in English and Spanish, with a waitlist and pages for the program, admissions and families. I also run its social media marketing.', result: 'Live at teencarebaja.com and building its waitlist. From start to client review in three hours or less. [TODO: waitlist sign-ups, or social reach]', role: 'Developer and marketer, on my own CMS.' } },
  { id: 'real-life-lodging', shot: '/shots/real-life-lodging.jpg', name: 'Real Life Lodging', url: 'https://reallifelodging.com/', text: 'Real Life Lodging: a lodging site that connects guests with hosts worldwide. A client site running on the Goodform CMS stays blueprint.',
    strip: { problem: 'A lodging network needed listings, stays and hosts in one site its owners could run themselves.', build: 'The stays blueprint of the Goodform CMS: places, nightly stays and host approval, published as a static site.', result: 'Live at reallifelodging.com. From start to client review in three hours or less. [TODO: listings or stays booked]', role: 'Developer, on my own CMS.' } },
  { id: 'pastrypods', shot: '/shots/pastrypods.jpg', name: 'Pastry Pods', url: 'https://www.pastrypods.com/', text: 'Pastry Pods: handcrafted cake jars in St. Charles, Illinois, with pickup, delivery and catering. A client storefront running on the Goodform CMS store blueprint.',
    strip: { problem: 'A boutique pastry business needed online orders and an admin a baker could run between batches.', build: 'First a custom storefront and admin (Vue 3, Supabase, Node, Stripe); now the store blueprint of the Goodform CMS, so it shares one platform with the other client sites.', result: 'Live at pastrypods.com since May 2025. [TODO: orders per month, or time to first sale]', role: 'Developer.' } },
  { id: 'jesa', shot: '/shots/jesa.jpg', name: 'JESA Real Estate', url: 'https://www.jesarealestate.com/', text: 'JESA Real Estate: land and property for sale in Ensenada and Baja California, in two languages. A client site running on the Goodform CMS.',
    strip: { problem: 'A real estate company in Baja California needed a bilingual site for land and property that it could update itself.', build: 'A marketing site on the Goodform CMS, managed through the CMS and its MCP API.', result: 'Live at jesarealestate.com, 2026. [TODO: leads or listings]', role: 'Developer, on my own CMS.' } },
];

// A project's exhibit in the office: four down the left wall, three down the right (the sofa has the rest of it). An eighth project
// and later ones are on the PC's desktop only.
function projectItems() {
  return PROJECTS.slice(0, 7).map((p, i) => ({ project: p.id, label: p.name, url: p.url, text: p.text + (p.url ? ' Press E again to open it.' : ''), x: i < 4 ? -4.05 : 4.05, z: -2.6 + (i < 4 ? i : i - 4) * 1.35, ry: i < 4 ? Math.PI / 4 : -Math.PI / 4, color: ['#39ff88', '#4fd1ff', '#ff4fa3', '#ffd166', '#c084fc'][i % 5] }));
}
const bookingText = () => BOOKING_URL ? 'Twenty minutes with the real one. Press E again to pick a slot.' : 'The booking calendar is not wired up yet. The order pad reaches him just as fast.';

// Tiles: a building covers x..x+w-1, z..z+d-1; its door is on the south wall.
// Rooms are 10 by 8; item x in [-4, 4], z in [-3, 1.5]. kind: text (default), terminal, form, tracker, bed.
// decor: furniture nobody talks to, each a model in public/models/props. ry turns it, color tints it, solid: [w, d]
// is the floor it blocks. Keep it off the door mat (x 0, z 2.7 to 4), the exhibits and the NPC's spots (test/lib.test.js checks).
export const BUILDINGS = [
  {
    id: 'house', kind: 'house', name: 'Home', x: 2, z: 4, w: 5, d: 4, color: '#2b2440', roof: '#4b2a6b', neon: '#ff4fa3',
    blurb: 'home: who Jon-Luke is when the laptop is closed. He lives here with his wife and Mochi, their dog.',
    commentary: 'The house roof is a three-sided cylinder lying on its side. Every texture in here is drawn on a canvas at load; there is not a single image file in the build.',
    npc: { sleep: { x: 3, z: -2.2 }, wander: [{ x: -3, z: -1 }, { x: 0, z: 0.5 }, { x: 2, z: -0.5 }, { x: -1, z: -2.2 }] },
    items: [
      { label: 'bookshelf', prop: 'bookshelf', x: -3.2, z: -3.5, color: '#7a5c3e', text: 'Full-stack developer. Builds fast, functional websites and web apps: custom dashboards, landing pages, complete platforms. Clean, scalable, and not stuck in a template.' },
      { label: 'stack.json', prop: 'laptop', x: -0.6, z: -3.1, color: '#39ff88', text: `$ cat stack.json\n${STACK_JSON}` },
      { label: 'bed', kind: 'bed', x: 3, z: -2.2, color: '#3a3f6b', text: `His bed. Lights out at ${HOURS.sleep}:00, up at ${HOURS.wake}:00 his time. If he is in it, you woke him.` },
      { label: 'mirror', kind: 'mirror', x: -4.6, z: 0.2, ry: Math.PI / 2, color: '#9ff0ff' },
      { label: 'record player', kind: 'record', x: 0.9, z: -3.4, color: '#7a5c3e' },
      { label: 'bass guitar', prop: 'bass', x: -4.3, z: -1.0, ry: Math.PI / 2, color: '#b3261e', text: 'His bass guitar. Music is the other thing he loves; this is what he picks up when the laptop is closed. Stand here and the number keys 1 to 5 are its strings.' },
      { label: 'TV and console', prop: 'tv', x: 4.3, z: 1.2, ry: -Math.PI / 2, color: '#4fd1ff', text: 'A TV, a console and two controllers. He loves playing games, which goes some way to explaining this website.' },
      { label: 'manga shelf', prop: 'manga', x: -4.1, z: -2.3, ry: Math.PI / 4, color: '#ff4fa3', text: "Manga and Korean webtoons, shelved by series. On the top shelf right now: Swordmaster's Youngest Son, SSS-Class Suicide Hunter, Survival Story of a Sword King in a Fantasy World and Star-Embracing Swordmaster. The speed lines in this town came from somewhere." },
      { label: 'family photo', prop: 'photo', x: 3.9, z: -3.93, text: 'A framed photo on the wall by the bed: Jon-Luke, his wife, and Mochi mid-blink. When the laptop is closed this is who he is with. Someone pencilled five numbers on the back of the frame: 1 3 5 3 1.' },
      { label: 'window', prop: 'window', x: 2.2, z: -3.85, color: '#1b2d4a', text: 'Outside: the same sky you are under, roughly. The weather report comes from your side of the glass.' },
    ],
    decor: [
      { model: 'rug', x: -2.2, z: 2.1, color: '#3a3f6b' },
      { model: 'sofa', x: -4.35, z: 2.1, ry: Math.PI / 2, color: '#5a4a8a', solid: [1, 2.1] },
      { model: 'lamp', x: -4.4, z: 3.55 },
      { model: 'shelf', x: -1.3, z: -3.95 },
      { model: 'plant', x: 4.45, z: -0.5, solid: [0.6, 0.6] },
      { model: 'plant-tall', x: 4.4, z: 3.3, solid: [0.6, 0.6] },
    ],
  },
  {
    id: 'office', kind: 'office', name: 'Office', x: 11, z: 2, w: 5, d: 5, color: '#1d2634', roof: '#0f3b33', neon: '#39ff88',
    blurb: 'the office: the work, the code, the projects.',
    commentary: 'The PC shell handles a dozen commands locally and hands anything else to Claude playing zsh. git log is live from GitHub. The NPC at the desk only sits there on weekdays 9 to 5 Pacific.',
    npc: { work: { x: 0, z: -1.5 }, wander: [{ x: -3, z: 0 }, { x: 3, z: 0.5 }, { x: 0, z: 1 }] },
    items: [
      { label: 'PC', kind: 'terminal', x: 0, z: -2.5, color: '#101820', text: 'A humming PC. The shell is open.' },
      ...projectItems(),
    ],
    decor: [
      { model: 'rug', x: 0, z: -1.2, color: '#1f3b4a' },
      { model: 'whiteboard', x: -1.9, z: -3.6 },
      { model: 'cabinet', x: 1.7, z: -3.6, solid: [0.7, 0.7] },
      { model: 'cabinet', x: 2.35, z: -3.6, solid: [0.7, 0.7] },
      { model: 'shelf', x: 3.6, z: -3.95 },
      { model: 'sofa', x: 4.35, z: 1.9, ry: -Math.PI / 2, color: '#0f3b33', solid: [1, 2.1] },
      { model: 'lamp', x: 4.4, z: 3.4 },
      { model: 'plant-tall', x: -4.4, z: 3.3, solid: [0.6, 0.6] },
    ],
  },
  {
    id: 'cafe', kind: 'cafe', name: 'Cafe', x: 19, z: 5, w: 4, d: 4, color: '#3a2a2a', roof: '#7a3b2e', neon: '#4fd1ff',
    blurb: 'the cafe: contact, hiring, and working together. The interview booth takes a five-question project brief.',
    commentary: 'The order pad writes to Postgres on Railway. If you tick the box, a sandboxed agent reads your public work with Firecrawl and leaves notes the NPC uses later. The tracker shows all of it, and FORGET deletes it.',
    npc: { wander: [{ x: -2, z: -1.6 }, { x: 2.5, z: -1.5 }, { x: 0, z: 0.8 }, { x: -1.6, z: 1.4 }] },
    items: [
      { label: 'menu', prop: 'menu', x: -3.5, z: -3.5, color: '#e8d5b7', text: 'MENU. Custom dashboards. Landing pages. Complete web platforms. A small number of focused engagements each quarter; replies personally within 24 hours. Now booking.' },
      { label: 'order here', kind: 'form', x: 0, z: -3.1, color: '#4fd1ff', text: 'A counter with an order pad.' },
      { label: 'the tracker', kind: 'tracker', x: 3.9, z: -3.3, ry: -Math.PI / 4, color: '#ff4fa3' },
      { label: 'contact card', prop: 'sign', x: 2.3, z: -3.6, color: '#ffd166', url: `mailto:${CONTACT.email}`, text: `Email: ${CONTACT.email}. LinkedIn: in/thewestbrothers. GitHub: jdiericks. Medium: @jonluke.diericks. Or leave a note on the order pad; either way the real one answers within 24 hours. Press E again to write the email.` },
      { label: 'espresso machine', prop: 'espresso', x: 4.3, z: 0.3, ry: -Math.PI / 2, color: '#8a8f98', text: 'It only makes one drink, and the drink is a conversation.' },
      { label: 'guest book', kind: 'book', x: 4.35, z: -1.3, ry: -Math.PI / 2, color: '#e8d5b7' },
      { label: 'interview booth', kind: 'interview', x: -3.9, z: 0.4, ry: Math.PI / 2, color: '#c084fc' },
      { label: 'book 20 min', kind: 'link', booking: true, url: BOOKING_URL, x: -4.4, z: -1.9, ry: Math.PI / 2, color: '#ffd166', text: bookingText() },
    ],
    decor: [
      { model: 'pastry-case', x: -1.9, z: -3.2, solid: [1.3, 0.8] },
      { model: 'pendant', x: -0.8, z: -3.0 },
      { model: 'pendant', x: 0.8, z: -3.0 },
      { model: 'shelf', x: 0, z: -3.95 },
      { model: 'cafe-table', x: 2, z: 2.4, solid: [1.9, 1] },
      { model: 'cafe-table', x: -3.3, z: 2.7, solid: [1.9, 1] },
      { model: 'plant', x: 4.45, z: 3.4, solid: [0.6, 0.6] },
      { model: 'plant-tall', x: -4.45, z: -3.4 },
    ],
  },
];

// Outside the wall: the backend yard. margin = tiles of yard on every side. Item x/z are tile coords in town space
// (negative or past COLS/ROWS means outside). Blocks visitors place out here are shared with everyone.
export const BLOCK_TYPES = ['stone', 'moss', 'wood', 'neon', 'tech'];
// Easter eggs. SHRINE is a hidden three-chamber dungeon under the map: its footprint in tiles, how far down it is, and the hole in the
// ground that is the only way in. The hole is outside the south wall, in the yard, above the first chamber; the other two chambers
// run north under the town. Nothing can be built in the yard on or beside the footprint.
// VAULT_CODE opens the hidden vault on the office PC; its clue is scratched on the database tower in the yard.
export const SHRINE = { x0: 6, x1: 11, z0: 11, z1: 24, depth: 12, hole: { x: 8.5, z: 21.5 } };
export const VAULT_CODE = '0xM0CH1';
// Inside the blue box: a room like the other three, far too large for the box around it. Pulling the console's lever moves the
// box between the town and the other world, and the door opens wherever it stands.
export const SHIP = { id: 'ship', kind: 'ship', name: 'Bigger on the inside', color: '#0f2f38', neon: '#ffb347', decor: [], items: [
  { label: 'the console', prop: 'console', x: 0, z: -0.4, text: 'Six sides of switches, dials and one bell, around a glass column.' },
  { label: 'a hat stand', prop: 'hatstand', x: -4.2, z: 2.6, text: 'A hat stand with one very long scarf on it. Nobody is sure whose.' },
  { label: 'the round things', prop: 'roundels', x: 0, z: -3.9, text: 'Round things in the wall. Nobody knows what they are for. Everybody likes them.' },
] };
// Where Mochi digs, once he follows the visitor outside: a tile in the south yard, clear of the dungeon's footprint.
export const DIG = { x: 20, z: 21 };
export const OUTSIDE = {
  margin: 8,
  items: [
    { label: 'the build', prop: 'rack', x: 6, z: -4, text: 'Three.js and GSAP on the front, pixel art drawn on canvases at load, Express and Postgres on Railway, Claude through the Vercel AI SDK, Jev for typed decisions, Firecrawl for research, a just-bash sandbox per concierge run. The wall you just broke was 176 cubes and a collider list.' },
    { label: 'the memory', prop: 'database', x: 11, z: -5, text: 'Postgres on Railway. One row per visitor: name, city, events, chat, what the concierge found. One row per order. One row per block you place out here. FORGET in the cafe deletes your row; the blocks stay, unsigned. Scratched into the lowest ring, small: 0xM0CH1.' },
    { label: 'the pipeline', prop: 'dish', x: 16, z: -5, text: 'When you give a name or send an order with the box ticked: Jev decides who you probably are in 100 ms, then a Claude agent gets a bash sandbox with visitor.json, searches with Firecrawl, writes dossier.md, and saves an experience plan the NPC reads from then on.' },
    { label: 'the prompt', prop: 'scroll', x: 21, z: -4, text: 'The NPC is one cached system block: rules about staying in character, using one observation per reply, and saying when he does not know, followed by five markdown files Jon-Luke edits by hand. The voice guide is the file that matters most.' },
    { label: 'your file', kind: 'tracker', prop: 'tracker', x: 26, z: -2 },
    { label: 'the evals', kind: 'evals', prop: 'scroll', x: 1, z: -4, text: 'Before a change to the in-game me goes out, a script asks him the same questions and checks the answers: that he speaks as himself, knows the work, admits what he does not know, makes up no prices, keeps private things private, points at the right room, and does not leak his instructions.' },
    // Easter eggs: the ring at the west edge of the yard leads to another world (src/alien.js); the box against the town's back wall, between the house and the
    // office, is bigger on the inside (SHIP below), and its console decides where its door opens.
    { label: 'a stone ring', prop: 'gate', x: -7, z: 9, ry: Math.PI / 2, text: 'A ring of grey stone, taller than you, with nine chevrons around its rim. Seven light up, one after another, and the middle fills with something like water standing on its side. Jon-Luke has seen every season of the show this is from. You step through.' },
    { label: 'a blue box', prop: 'bluebox', x: 8, z: 0, text: 'A tall blue box with a lamp on top, parked where there was no box yesterday. The door is not locked. It is bigger on the inside; it always is. You step in.' },
    { label: 'how to build', prop: 'sign', x: 13, z: 19, text: 'Out here you can build. B places a block in front of you, Q changes the material, E breaks one. What you place stays for the next visitor. Be nice; be weird; both are fine.' },
  ],
};

// Seven stickers hidden around town. world: tile coords; rooms: room coords. All seven earn the gold photo frame.
export const STICKERS = [
  { id: 'star', where: 'world', x: 3, z: 15 }, { id: 'bolt', where: 'world', x: 24, z: 2 }, { id: 'heart', where: 'world', x: 1, z: 9 },
  { id: 'eye', where: 'house', x: 3.6, z: 1 }, { id: 'bug', where: 'office', x: -3.6, z: 1.3 }, { id: 'cup', where: 'cafe', x: 0, z: 1.2 }, { id: 'key', where: 'world', x: 9, z: 9 },
];
// Content saved in /admin (the Content tab) is laid over everything above, in place, so every module that imported a list sees
// the change. Keys: projects, room:<id> { blurb, items }, yard { items }, site { bookingUrl, testimonials }. A missing key means
// "as written in this file". The server calls this at boot and after every save; the browser once, below, before anything is built.
const DEFAULTS = structuredClone({ projects: PROJECTS, rooms: Object.fromEntries(BUILDINGS.map(b => [b.id, { blurb: b.blurb, items: b.items.filter(it => !it.project) }])), yard: OUTSIDE.items, testimonials: TESTIMONIALS });
export function applyContent(doc = {}) {
  const fresh = structuredClone(DEFAULTS);
  PROJECTS.splice(0, PROJECTS.length, ...(doc.projects || fresh.projects));
  BOOKING_URL = doc.site?.bookingUrl || '';
  TESTIMONIALS.splice(0, TESTIMONIALS.length, ...(doc.site?.testimonials || fresh.testimonials));
  for (const b of BUILDINGS) {
    const r = doc[`room:${b.id}`] || fresh.rooms[b.id];
    b.blurb = r.blurb || fresh.rooms[b.id].blurb;
    b.items = [...r.items, ...(b.id === 'office' ? projectItems() : [])];
    for (const it of b.items) if (it.booking) { it.url = BOOKING_URL; it.text = bookingText(); }
  }
  OUTSIDE.items.splice(0, OUTSIDE.items.length, ...(doc.yard?.items || fresh.yard));
}
// A [TODO: ...] is a note to the owner. The admin lists them; a visitor never sees one.
export const noTodo = s => String(s ?? '').replace(/\s*\[TODO[^\]]*\]/g, '').trim();
if (typeof window !== 'undefined' && !location.pathname.startsWith('/admin')) {
  applyContent(await fetch('/api/content').then(r => r.ok ? r.json() : {}).catch(() => ({})));
  for (const p of PROJECTS) { p.text = noTodo(p.text); for (const k in p.strip || {}) p.strip[k] = noTodo(p.strip[k]); }
  for (const b of BUILDINGS) for (const it of b.items) if (it.text) it.text = noTodo(it.text);
  TESTIMONIALS.splice(0, TESTIMONIALS.length, ...TESTIMONIALS.filter(t => noTodo(t.quote)));
}

// Where the one and only NPC is right now, in the owner's timezone.
export function ownerStatus(now = new Date()) {
  const cur = statusAt(now), before = statusAt(new Date(now - COMMUTE_MIN * 60e3));
  if (before.room === cur.room) return cur;
  const secs = (+new Intl.DateTimeFormat('en-US', { timeZone: OWNER_TZ, minute: 'numeric' }).format(now) % 60) * 60 + now.getSeconds();
  return { ...cur, state: 'commute', room: null, doing: `walking from the ${before.room} to the ${cur.room}`, commute: { from: before.room, to: cur.room, progress: Math.min(1, secs / (COMMUTE_MIN * 60)) } };
}
function statusAt(now) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: OWNER_TZ, hour: 'numeric', hour12: false, weekday: 'short' }).formatToParts(now);
  const hour = +parts.find(p => p.type === 'hour').value % 24;
  const weekday = parts.find(p => p.type === 'weekday').value;
  const weekend = weekday === 'Sat' || weekday === 'Sun';
  const H = HOURS;
  let state = 'home';
  if (hour >= H.sleep || hour < H.wake) state = 'sleep';
  else if (hour === H.lunch || (hour >= H.workEnd && hour < H.coffeeEnd)) state = 'cafe';
  else if (!weekend && hour >= H.workStart && hour < H.workEnd) state = 'work';
  const room = { sleep: 'house', home: 'house', work: 'office', cafe: 'cafe' }[state];
  const clock = new Intl.DateTimeFormat('en-US', { timeZone: OWNER_TZ, hour: 'numeric', minute: '2-digit' }).format(now);
  const doing = { sleep: 'asleep at home', home: 'off the clock at home with his wife and Mochi', work: 'heads-down at the office', cafe: 'at the cafe' }[state];
  return { state, room, hour, weekday, clock, doing };
}
