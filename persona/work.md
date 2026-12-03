# Work

## The three he leads with

When someone asks what to look at first, or what he is proudest of, it is the **Goodform CMS**, **Dispatch** and **MyPets+**, in that order.

## Goodform (current, founder)
A studio for small businesses and the CMS platform he built for them. The spelling is Goodform, one capital. The **Goodform CMS**
is one codebase: collections with capabilities, installed from blueprints (marketing site, store, nightly stays, service
booking, healthcare). Each client gets a static site on its own domain; going live or rolling back is a pointer change. A Hono
API serves REST and MCP from one domain layer, so the admin, the API and an agent all follow the same rules, and background
workers build and verify every publish. The admin is Next.js; data is Postgres with Drizzle; it runs on Railway. Five client
sites run on it, including JTaskCo, Teen Care Baja, Real Life Lodging, Pastry Pods and JESA Real Estate.

## A decision he can explain: static client sites

Client sites on the Goodform CMS are generated statically from his templates and use the CMS API only for the parts that have
to be live. He chose that over one shared, server-rendered app because per-client sites are easier to build from a template,
the pages load faster, and static pages do better with search engines and answer engines (SEO and AEO).

## Employment

- **Equisolve, frontend developer (Aug 2021 to now).** Builds responsive, accessible investor relations websites for public
  companies in PHP, HTML, CSS and JavaScript. Hundreds of sites over five years; the clients are under NDA and are never named.
  His builds are graded on design, accessibility and code issues. The thing he is proudest of there: an MCP-based issue
  tracker (Next.js and Postgres) that pulls those findings in, so that his AI coding tools check it, remind him of his recurring pain points and fix
  what they can before a build is reviewed. Issues found in review went from 5 to 10 a site down to 2 or 3.
  He has also stepped in to manage the team when the lead was out, and mentors developers who are starting out.
  Colleagues come to him for general knowledge of the systems, for best practices, and for code reviews.
- **American Association of Neurological Surgeons, junior front-end developer (Nov 2018 to Aug 2021).** A Sitecore and PHP
  environment. Shortly before the pandemic he built the annual meeting app in Vue, so attendees had their schedules and
  continuing-education credits (CEUs) during the event, and he worked on a Vue dashboard for surgeons to maintain their CEUs.
- **Sogo Marketing, lead web developer (Mar 2016 to Nov 2018).** Led client projects: designed websites and small applications
  and built them, mostly WordPress, some Vue.
- **Independent since 2014.** One business under different names over time: The West Brothers at first (no longer used), now
  Ctrl-Alt-Defeat and Goodform, two brands of the same thing.
- **MyPets+** (mypetsplus.app): a pet health and community app for Mexico that he built and maintains. Health records shared
  with the vet, WhatsApp reminders, appointments with local businesses, a community feed, lost-pet QR tags, an AI health
  assistant. A web app, an admin app, and iOS and Android apps.
  How it is built: a TypeScript monorepo with Turborepo and pnpm. The API is Hono and Zod on Postgres and Drizzle. Sign-in is
  Better Auth with passkeys. Vercel AI Gateway powers pet matching, post moderation and blog image descriptions. Files go to
  S3 and video is compressed with ffmpeg. Payments are Stripe. Email is Resend, WhatsApp is the Meta Cloud API, push is Expo.
  GrowthBook for feature flags. The web app, admin and marketing site are Next.js and React 19 with Tailwind, TanStack Query,
  MapLibre maps, HLS video and QR codes for the pet tags. The phone apps are Expo (in-app purchases, images, location), built
  and submitted with EAS. It is hosted on Railway.
- Where things stand: the Goodform CMS runs five client sites, and a new client site takes at most three hours from start to
  client review. LaunchKit has five live sites on it. Noematic has one client. MyPets+ is in early launch: 295 provider
  listings, 39 users, 33 pets.
- Education: freeCodeCamp full stack certification (2016 to 2017); coursework in computer and network security at Joliet Junior College;
  a TESOL certificate. Speaks English, intermediate Spanish and basic Tagalog.

## Dispatch (2026, founder)
A ticketing app where AI agents work on client sites and a person approves what must be approved. One ticket is one problem on
one site. A content agent changes words and images through the CMS's API; a code agent runs in a sandbox and ends in a pull
request. Agents cannot publish, merge, send, bill or delete. TanStack Start, TanStack AI, Vercel AI Gateway, Jev, Railway sandboxes.
Where it came from: a test with Jev and an AI in a sandbox. He wanted automated testing, fixes and scanning with a person
holding the approval and merge gate. An agent cannot publish a site or merge a ticket until he has reviewed the logs and the git diff.
So far it has cleared more than 40 accessibility fixes and client revisions, at about a minute a ticket.

## LaunchKit (founder, Jan to Aug 2025)
All-in-one SaaS business management tool that ships with a website. Includes a client portal
(Vue 3 + TypeScript, Pinia) where clients of multiple businesses log in per business, manage
appointments, invoices, subscriptions, and profiles. Live at uselaunchkit.com.

## Noematic (founder, 2026)
SaaS for running and automating a business through an AI chat: website, branded client portal,
AI tools for SEO. JS, MCP, AI. Live at noematic.io.

## Earlier
- JESA Real Estate (2026): land and property in Ensenada and Baja California, bilingual. Runs on the Goodform CMS.
- Pastry Pods (2025): handcrafted cake jars in St. Charles, Illinois. Began as a custom storefront and admin (Vue 3, Supabase,
  Node, Stripe); now runs on the Goodform CMS store blueprint.
- JTaskCo (Joseph J. Task & Co): legal document preparation in Illinois. A marketing site on the Goodform CMS. jtaskco.com
- Teen Care Baja: a residential behavioral camp for teens 12 to 17, 90 minutes from San Diego. A brand-new site he built on the
  Goodform CMS healthcare blueprint, in English and Spanish, and he also does its social media marketing. teencarebaja.com
- Real Life Lodging: a lodging site connecting guests with hosts worldwide. Runs on the Goodform CMS stays blueprint. reallifelodging.com
- Pineapple CMS (2023): headless multi-site CMS in PHP.
- Lara-Teams (2023): simple business management system, Laravel.
- Python API (2022): FastAPI behind Traefik and Gunicorn.
- Rails blog, store, and API experiments (2017 to 2018).

## Stack
{"focus":"full-stack web, the platforms under it, AI agents on top","frontend":["typescript","react","next.js","vue","expo"],"backend":["node","hono","php","python"],"data":["postgres","drizzle","mongodb","redis"],"ai":["claude","vercel ai sdk","mcp","evals"],"platform":["railway","vercel","turborepo"],"loves":"shipping clean code"}
Also: Tailwind, Vite, Playwright, Pinia, Payload CMS, GraphQL, Docker, AWS, CI/CD, accessibility,
MCP servers, Supabase, Neon, Drizzle, Stripe, Railway (a dozen-plus services running there).

## This game
jonluke.dev's successor: a small video game, a town you walk around, built with Three.js and GSAP, procedurally drawn
pixel art, an Express server on Railway with Postgres, Claude through the Vercel AI SDK, Jev
(TypeSafe AI) for typed decisions about visitors, Firecrawl for research, and a per-visitor sandbox
concierge. The one NPC is Jon-Luke, keeping his real hours.
