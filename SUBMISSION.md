# Hackathon submission text

**Name:** Reelcode

**Tagline:** Turn viral ideas into your content. One line in, a directed story short out.

**Short description (280 characters):**
Reelcode turns one line into a 60-second vertical story short. Gemini writes the story and directs every shot; a deterministic three.js engine renders flat ink stickmen in painted 3D worlds, live in your browser. No timeline, no editing, no upload.

**The problem:** Short-form video takes hours: script, storyboard, animation, edit. Most people with good ideas never make the video.

**What we built:** A story engine, not a template. Gemini follows a tested viral structure (hook, rule, skeptic, action, consequence, pivot, mechanism, button), then acts as director, picking sets, lighting, camera moves, poses and expressions for every clause. A code-only renderer turns that shot list into video in the browser.

**How AI is used:**
1. Gemini writes the script from a one-line idea, following a beat structure and filmability rules.
2. Gemini turns the script into a shot list from fixed vocabularies (it never writes raw 3D coordinates), which keeps output reliable.
3. A validator clamps every field and an offline planner takes over if the model fails, so the demo never breaks.

**Tech:** Next.js 16, TypeScript, three.js (procedural geometry, painted canvas textures, post-processing), Gemini API, Cloudflare Workers via OpenNext.

**What is original:** Every character, set, texture and sign is generated in code. No downloaded assets. Every frame is a pure function of its index, so seeking is exact and export is ready to build.

**Honest status:** Working end to end in the browser. Narration audio, MP4 export and five more styles are next.

## 90-second demo flow

1. (0:00) Home page. "One line in, a directed story short out."
2. (0:10) Create. Point at the style row: one live style, five coming soon.
3. (0:20) Type "a bank that hires burglars". Click Write script. Show the beat table (hook, setup, skeptic...).
4. (0:35) Edit one line to show it is editable. Click Create video.
5. (0:45) The four progress steps, then the player. Press play with the voice on.
6. (0:50-1:15) Let it play. Call out: new camera angle every two seconds, faces changing on key words, lighting going red on the alarm, one caption word at a time.
7. (1:15) Toggle Shot labels to show each shot is a set, a size and a move. Open film.json to show the AI's shot list.
8. (1:25) Close: "Five more styles are coming. Next: recorded narration and MP4 export."

Tip: run the demo once with your key beforehand, and have a second browser tab open on a finished film in case Wi-Fi fails.
