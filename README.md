<div align="center">

<img src="public/wacko_studios_logo.png" alt="Wacko Studios" width="220" />

# Wacko Studios

**The website for Wacko Studios, a creative agency for reels, ads, AI automation and websites.**

[wackostudios.in](https://wackostudios.in)

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React_19-20232a?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_4-0f172a?logo=tailwindcss)
![Three.js](https://img.shields.io/badge/three.js-000?logo=threedotjs)
![Vercel](https://img.shields.io/badge/Deployed_on_Vercel-000?logo=vercel)

</div>

---

## What is in the site

| Area | What it does |
| --- | --- |
| **Intro and scroll story** | Animated intro film, then a scroll-driven tour of services, clients and work (`ScrollEngine`). |
| **Services** | Twelve services shown as glass cards with their own artwork. |
| **Reels** | Full-screen vertical reels player with a gallery that works on phones. |
| **Templates** (`/templates`) | Three website packages (Starter, Growth, Custom) with live sample sites. Phones get screenshots instead of live iframes to save memory. |
| **Book a free call** | Date and time picker with real rules (IST, 60-day window, Sundays closed, 3 hours notice for same-day), validated on the server. |
| **Branded emails** | Booking requests go to the team and the visitor gets a branded confirmation, through Resend with a Web3Forms backup. |
| **Wacky, the chatbot** | An animated mascot that chats, answers questions, and can book a call. Gemini models first, optional Claude as the last resort. |
| **Thank-you receipt** (`/thank-you`) | A WebGL cloth-simulated paper receipt that prints out of a slot. You can pull it, tear it along the perforation and drag the piece around. Falls back to a flat receipt on weak devices or with reduced motion. |
| **SEO** | Metadata, Open Graph images, JSON-LD, sitemap, robots, `llms.txt` for AI crawlers. |

## Set up with an AI assistant

Use Claude Code, Cursor, Codex or any coding AI that can run terminal commands. Open an empty folder in it and paste the prompt below. It will clone, install, configure and start the site for you.

````text
Set up the Wacko Studios website on this machine and get it running. Work step by step and tell me what you are doing.

1. Check that Node.js 20 or newer and git are installed. If not, tell me how to install them and stop.
2. Clone https://github.com/wackostudiosindia/wacko_editor.git into a folder called wacko_editor, then cd into it.
3. Read README.md and AGENTS.md first. This Next.js version has breaking changes, so read the relevant guide in node_modules/next/dist/docs/ before changing any framework-level code.
4. Run `npm install`.
5. Copy .env.example to .env.local. Do not invent any keys. Ask me for these one by one, and tell me each one is optional and I can skip it:
   - NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY (booking form backup, free at web3forms.com)
   - RESEND_API_KEY and BOOKING_TO_EMAIL (branded booking emails)
   - GEMINI_API_KEY (chatbot, free at aistudio.google.com/apikey)
   Put whatever I give you in .env.local only. Never commit .env.local and never print my keys back to me.
6. If my shell has NODE_ENV=development exported, run builds as `NODE_ENV=production npm run build`.
7. Run `npm run build` to confirm it compiles, and fix any setup problem you find (not the site's design or content).
8. Start `npm run dev` and open http://localhost:3000. Check that the home page, /templates and /thank-you load without errors in the console.
9. Finish by telling me: the local URL, which keys are set and which are missing, and what each missing key switches off.

Do not change any site code, design or copy unless I ask. Do not push anything to GitHub.
````

When the AI finishes it will tell you which keys are still missing. The site works without them, only the booking emails and the chatbot need them.

## Getting started

Needs Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local     # then fill in the keys you have
npm run dev                    # http://localhost:3000
```

Production build:

```bash
npm run build && npm start
```

> If your shell exports `NODE_ENV=development`, run the build as `NODE_ENV=production npm run build`.

## Environment variables

All optional for local work. Without them the site still runs, and the forms and chat fall back gracefully.

| Variable | Used for |
| --- | --- |
| `NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY` | Backup delivery of booking requests (safe to expose). |
| `RESEND_API_KEY` | Branded booking emails. Server-side secret. |
| `BOOKING_TO_EMAIL` | Inbox that receives requests. |
| `BOOKING_FROM_EMAIL` | Sender address (needs a verified domain in production). |
| `BOOKING_CONFIRM_FROM` | If set, visitors also get a confirmation email. |
| `GEMINI_API_KEY` | Wacky chatbot (free key from Google AI Studio). |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_THIRD_MODEL` | Override the models tried in order. |
| `ANTHROPIC_API_KEY`, `CHAT_MODEL` | Optional paid last-resort model. |

Never prefix secrets with `NEXT_PUBLIC_`. Details and comments are in [`.env.example`](.env.example).

## Project layout

```
app/
  page.tsx            Home page
  templates/          Website packages page
  thank-you/          Receipt page after booking
  api/book/           Booking endpoint (validation, rate limit, email)
  api/chat/           Chatbot endpoint
components/           Sections and widgets (ReceiptCloth, Chatbot, Waz, Reels, ScrollEngine, ...)
lib/
  data.ts             Services, clients, time slots, contact details
  templates.ts        Website packages, prices and sample sites
  chatbot.ts          Wacky's lines, starters and settings
  booking*.ts         Booking rules, server logic and email
public/               Logos, reels, template screenshots, email images
```

## Editing content

- **Services, clients, time slots, contact details:** `lib/data.ts`
- **Website packages and prices:** `lib/templates.ts` (the page and the teaser both follow)
- **Chatbot personality and lines:** `lib/chatbot.ts`
- **Show or hide the chatbot:** `SHOW_CHATBOT` in `lib/chatbot.ts`
- **Show or hide the Work section:** `SHOW_WORK_SECTION` in `lib/data.ts`
- **Colours and animation CSS:** `app/globals.css`

## Deployment

The `main` branch deploys to Vercel automatically on every push. Add the environment variables above in the Vercel project settings.

## Notes

- This version of Next.js has breaking changes from older releases. See [`AGENTS.md`](AGENTS.md) and `node_modules/next/dist/docs/` before changing framework-level code.
- The local dev server can serve stale CSS after big edits. If styles look wrong, stop it, delete `.next`, and start it again.

---

<div align="center">Made loud by Wacko Studios.</div>
