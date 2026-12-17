# Cognitive OS

**Dump everything. Let the app sort it. Do one thing.**

Cognitive OS is a personal planning app for people with too many tabs open. You type whatever is on your mind into one box. AI splits it into separate thoughts and sorts each one into an area of your life, and you approve the result.

**Status:** in development. Capture, sorting, review and area pages work. Choosing a small plan for your day is next.

## What it does

- **Capture first.** Saving a thought takes one step, with no tags or categories to fill in.
- **AI sorting you control.** Nothing is filed until you approve it, and your original text is always kept.
- **Goals, tasks and steps.** Break a goal into tasks, and a task into smaller steps.
- **An area for AI resources.** Save reusable prompts, skills, tools and agents.
- **No surprise costs.** AI runs only when you press a button, with a daily limit on paid calls.

## Privacy by design

- Runs on your computer and stores everything in a local SQLite file.
- Can sort with a local Ollama model, so your thoughts never leave your machine.
- API keys stay on the server and are never sent to the browser.

## Built with

Next.js, React, Node.js built-in SQLite, and Ollama or OpenAI.

## Run it

You need Node.js 24.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://127.0.0.1:3000. Capturing thoughts works without any AI setup. To use sorting, fill in `.env.local`.

```bash
npm test
```

The tests use made-up data and never call a real AI service.

## More detail

- [Product notes and roadmap](docs/product-notes.md)
- [Instructions for coding agents](AGENTS.md)
