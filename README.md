# AI PM LAB — AI Project Control for the Built Environment

Premium B2B consulting funnel for **AI PM LAB by Trigosat Consulting**. The site positions Pietro Forestieri as an AI Project Management Consultant for real estate, construction, engineering and architecture.

The experience is built around a scroll-controlled Kling video: the visual remains sticky while normalized scroll progress controls playback. The page then guides qualified visitors through the operational problem, the AI Project Control Core, sector applications, offers, demonstrations, governance, engagement process and assessment form.

## Stack and architecture

- Semantic HTML5, modern CSS and dependency-free JavaScript
- Small Node.js scripts for local preview and deterministic production builds
- Cloudflare Worker-compatible production entry point generated in `dist/server/index.js`
- No UI framework or animation dependency; this keeps the hero lightweight and the deployment portable
- Original PNG and MOV assets are preserved; optimized WebP copies are used on the page

```text
.
├── public/assets/          Original and optimized brand media
├── screenshots/           Verified desktop and mobile captures
├── scripts/
│   ├── build.mjs           Creates the deployable dist directory
│   └── server.mjs          Local server with video byte-range support
├── src/
│   ├── index.html          Content, metadata and structured data
│   ├── styles.css          Visual system and responsive layouts
│   ├── script.js           Hero, menu, analytics and form behavior
│   ├── robots.txt
│   └── sitemap.xml
├── .env.example
└── package.json
```

## Local setup

Requirements: Node.js 20 or newer. There are no packages to install.

```bash
npm run dev
```

Open `http://127.0.0.1:4173`. The custom local server supports HTTP byte-range requests, which are required for reliable video seeking.

Create and preview a production build:

```bash
npm run build
npm run preview
```

The deployable output is written to `dist/`.

## Environment variables

Copy `.env.example` to the environment configuration used by your hosting provider. The build reads values from the process environment; it does not load `.env` automatically.

| Variable | Purpose |
| --- | --- |
| `PUBLIC_SITE_URL` | Production origin used for canonical, sitemap and social metadata |
| `PUBLIC_FORM_ENDPOINT` | Optional public HTTPS webhook or serverless route used by the browser |
| `PUBLIC_ANALYTICS_ID` | Reserved provider ID exposed through `window.AIPMLAB_CONFIG` |
| `FORM_ENDPOINT` | Server-only destination used by the generated Cloudflare Worker proxy |

Never commit credentials. A private API key belongs in the serverless function or webhook service, not in `PUBLIC_FORM_ENDPOINT` or frontend code.

## Hero-video implementation

`src/script.js` calculates normalized progress from the scroll hero’s position and scrollable range. The paused video time target is `progress × duration`. A single `requestAnimationFrame` interpolation loop smooths seeks and stops when the target is reached.

The hero:

- pauses by default, never loops and has no controls;
- moves forward and backward with scrolling;
- holds the assembled poster at the exact start and the expanded frame at completion;
- switches synchronized copy across four stages;
- falls back to the image sequence on loading errors, data-saver connections or low-memory devices;
- shows only the assembled poster when `prefers-reduced-motion` is enabled.

## Replace the hero video

1. Keep the original replacement file in `public/assets/`.
2. Provide an H.264 MP4 named `ai-project-control-core.mp4` for broad browser support.
3. Optionally provide `ai-project-control-core.mov` as the secondary source.
4. Keep the first and last frames stable and avoid scene changes.
5. Run `npm run build` and test forward and reverse seeking.

The current MP4 is a container-compatible copy of the supplied MOV. Before a high-traffic launch, export a dedicated web H.264 MP4 with fast-start metadata from the source editor.

## Replace the four fallback images

Replace these files while preserving the 16:9 aspect ratio:

- `public/assets/aipmlab-scroll-part1.webp` — assembled poster/start
- `public/assets/aipmlab-scroll-part2.webp` — operating modules
- `public/assets/aipmlab-scroll-part3.webp` — intelligence expansion
- `public/assets/aipmlab-scroll-part4.webp` — final asset-intelligence layer

Preserve the matching PNG originals. If dimensions change, update the `width` and `height` attributes in `src/index.html` to prevent layout shift.

## Edit content and CTAs

- All page copy, navigation and CTA labels live in `src/index.html`.
- CTA styling lives under `.button` and `.text-link` in `src/styles.css`.
- Hero stage messages are the four paragraphs inside `.stage-messages`.
- Demo links currently route to the assessment form; replace each `href` when real demonstration URLs are available.
- Privacy and terms links are intentional placeholders marked with `data-placeholder`.

## Connect the form

The form never displays a fake success. It only shows success after an HTTP 2xx response.

### Recommended: server-side proxy

For Sites/Cloudflare, set the secret runtime variable `FORM_ENDPOINT` to a server-side handler such as a CRM webhook, Supabase Edge Function, Resend-backed function or automation endpoint. The generated worker accepts `POST /api/assessment` and forwards the JSON payload. Keep authentication secrets in the destination function or worker environment.

### Direct public endpoint

If the destination safely accepts unauthenticated browser requests, set `PUBLIC_FORM_ENDPOINT` during the build. Configure its CORS policy for the production origin. Do not place private keys in the URL or frontend.

The payload contains the form field names from `src/index.html` plus `source: "aipmlab-website"`.

## Analytics integration

Every tracked action dispatches an `aipmlab:analytics` browser event and pushes the same object to `window.dataLayer` when available. Connect GA4, Plausible or another provider in one listener without rewriting the components.

Events included:

- `cta_header`, `cta_hero_primary`, `cta_hero_secondary`, `cta_final`
- `hero_completion`
- `form_start`, `form_validation_error`
- `form_submission_success`, `form_submission_failure`
- `outbound_link`

## Deployment

### Codex Sites / Cloudflare

1. Set `PUBLIC_SITE_URL` for the production build.
2. Add `FORM_ENDPOINT` as a protected runtime environment variable.
3. Run `npm run build`.
4. Deploy the generated `dist/` output. It includes the Worker entry point and static assets.

### Netlify or another static host

1. Build command: `npm run build`
2. Publish directory: `dist`
3. Set `PUBLIC_SITE_URL` and, if used, `PUBLIC_FORM_ENDPOINT` in the host environment.
4. Ensure the platform serves video byte-range requests.

## Quality verification

The first version was checked at 1920×1080, 1440×900, 768×1024, 430×932 and 390×844. Verification covered forward/reverse scrubbing, sticky behavior, assembled poster, responsive crop, mobile navigation, form errors, overflow and browser console output.

## Known launch dependencies

- A final production domain is needed to replace the placeholder canonical URL at build time.
- The form requires a real server-side destination before it can accept leads.
- Privacy and terms URLs must be supplied.
- Real demo links and social-profile links can replace the current form routes/placeholders.
- The supplied logo has a white background; a transparent official export would improve the navigation lockup.
- A dedicated web-encoded MP4 is recommended before high-traffic production use.
