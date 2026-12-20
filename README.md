# Reelcode

**One line in, a directed story short out.** Gemini writes the story and directs the shots. A deterministic
three.js engine then renders flat ink stickmen in painted 3D sets, live in your browser, with one-word pop captions.

![Home](docs/img/home.png)

## What it does

1. Type an idea ("a bank that hires burglars") or paste your own script.
2. Gemini writes a beat-by-beat story: hook, rule, skeptic, action, consequence, pivot, mechanism, button.
3. Gemini directs it: cast, sets, lighting, camera moves, faces and poses for every clause.
4. The engine plays it as a 1080x1920 look, 30 fps story short. Scrub it, hear a browser voice, or record a WebM.

![Player](docs/img/player.png)

Five more styles are on the roadmap and shown as "Coming soon".

![Styles](docs/img/styles.png)

## Run it

    npm install
    cp .env.example .env.local      # add GEMINI_API_KEY (free key: https://aistudio.google.com/apikey)
    npm run dev                     # http://localhost:3000

No key? The app still runs. The script button returns a sample script (it ignores your idea) and the shots are planned offline.

| Variable | Required | Notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | for AI | Server only. Never prefix it with `NEXT_PUBLIC_`. |
| `GEMINI_MODEL` | no | Defaults to `gemini-flash-lite-latest`. |
| `FALLBACK_API_KEY` | recommended | Backup model. Any OpenAI-compatible API; defaults to Groq (`openai/gpt-oss-120b`). Change `FALLBACK_BASE_URL` and `FALLBACK_MODEL` to use OpenRouter or another provider. |
| `WORKERS_AI_MODEL` | no | Second backup on Cloudflare, no key needed. |
| `NEXT_PUBLIC_SITE_URL` | no | Your public URL, used for social preview images. |

## Static demo (no server needed)

The `demo/` folder is a ready-to-host static copy with `index.html`. Upload the folder to Cloudflare Pages, Netlify or GitHub Pages and share the link. Everything plays in the browser. Without a server there are no AI keys, so scripts and shots come from the built-in sample and offline planner. Deploy the full app for live AI.

## Reliability

Free models fail, so every AI call goes through a chain: **Gemini, then a backup model (Groq by default), then Cloudflare Workers AI, then an offline planner.**
A provider that fails is skipped for a minute so a dead one does not slow every request. The offline planner always answers, so the demo never breaks.
The UI tells the user when a backup model answered. Tested against a mock that fails Gemini and then the backup.

## Deploy

### Cloudflare Workers (configured, tested)

    npm run preview                 # build and run in the local Workers runtime
    npx wrangler login
    npx wrangler secret put GEMINI_API_KEY
    npx wrangler secret put FALLBACK_API_KEY
    npm run deploy

Uses `@opennextjs/cloudflare`. The Worker is about 0.9 MB compressed, inside the free plan limit.
For Cloudflare Workers Builds from GitHub, set the build command to `npx opennextjs-cloudflare build` and the deploy command to `npx opennextjs-cloudflare deploy`, and add `GEMINI_API_KEY` as a secret on the Worker.

### Vercel

Import the repo, add `GEMINI_API_KEY`, deploy. Nothing else to configure.

## How it works

- `docs/stickman-spec.md` is the original art and story brief. `src/lib/prompts.ts` distils it into the two Gemini system prompts.
- `/api/script` turns an idea into a beat-table script. `/api/film` turns a script into a film (cast and shots).
- The model never writes 3D coordinates. It chooses sets, poses, faces, lighting and camera moves from fixed lists in `src/lib/film.ts`,
  and `sanitizeFilm` clamps everything it returns, so bad model output cannot crash the engine. If the AI fails, an offline planner takes over.
- `src/engine/` is the renderer. `renderFrame(i)` is a pure function of the frame index (no `Math.random`, no `Date.now`),
  so seeking anywhere gives the identical image. Characters are drawn as flat vector art onto billboards that cast real shadows into
  painted 3D sets, then pass through bloom, colour grade, vignette and grain. Captions are drawn after post-processing.

## Limits today

- No recorded narration yet. Timing is estimated at 2.7 words per second and the preview uses the browser voice.
- No MP4 export. The player records WebM in real time. The engine is deterministic, so a frame-by-frame exporter is the next step.
- No sound effects or music, no depth of field or ambient occlusion, and only a subset of the transitions in the spec.
- The rate limiter is in memory per instance. Use a shared store before real traffic.
- Free Gemini tiers have low daily limits and may log prompts. Do not send private data.

## License

MIT
