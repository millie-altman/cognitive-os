# AGENTS.md

Cognitive OS is a low-friction planning app: dump thoughts, AI sorts them, the app picks a 1-2-3 day. Read `docs/product-notes.md` for the full product rules.

## Sorting in v2

- Next.js supplies server settings from .env.local. Never inspect, print, edit or commit that file. Keep provider code in server-only lib/ai.js and SQLite code in lib/dumps.js.
- AI_PROVIDER=ollama uses AI_MODEL and OLLAMA_BASE_URL (server root) without a daily cap. AI_PROVIDER=openai uses OPENAI_MODEL and OPENAI_API_KEY. Choose models that support JSON schema output. Missing or unknown providers stop sorting. Never switch providers automatically.
- OPENAI_DAILY_CALL_LIMIT defaults to 15 for missing or invalid values and caps at 20. Reserve each attempt including failures in SQLite before sending. The day changes at midnight America/Chicago. Refresh for the latest count after midnight.
- Each Sort or Try again click makes at most one call. Ollama sorts only the oldest unsorted dump. The count includes all unsorted dumps. The app streams JSON on the server, shows elapsed time and cancels on Cancel, page exit or five minutes. Failed or incomplete replies leave the dump unsorted.
- Local Qwen uses the native /api/chat endpoint without /v1 or a key. Reserve 1,536 output tokens (about 12 thoughts) and 256 template tokens within a 6,144-token context. A conservative input size check blocks an oversized oldest dump without sending it. Later dumps wait behind it.
- OpenAI sends one oldest-first batch of up to eight eligible dumps within 3,000 serialized UTF-8 bytes. Output is capped at 4,096 tokens. Skip individually oversized dumps and leave them saved and unsorted.
- For each dump, accept a complete JSON reply with at least one nonblank thought. Drop empty rows. Invalid areas default to Adulting and invalid types to idea. Flag those items with check_this until edited or relabeled. Word overlap is a review hint only. Broken or truncated replies and dumps with no usable thoughts stay unsorted.
- Save linked thoughts and mark the dump needs_review in one transaction. Keep the original above its thoughts, grouped by area. Task details are hidden for other types. Changing a non-task to a task does not generate estimates.
- Add a missed thought manually (defaults to Adulting and idea), edit its text or labels, or delete an individual thought in one tap. These actions use no AI. Confirmed Undo sort removes only items created by sorting with known origin. Keep linked manual and legacy suggestions for the next review. Preserve independent manual steps when their sorted parent is removed. Sorting the same legacy dump again can create duplicates. Undo does not refund a paid attempt.
- Run npm test with fake responses and isolated SQLite databases. Only probe local Ollama with explicit permission, made-up input and isolated storage. Never test live paid APIs.

## Review and acceptance

- Brain Dump shows capture first, then one Needs review card when available, then Unsorted and a link to /sorted-dumps. The sidebar count tracks dumps waiting for review. Previous and next controls switch between cards.
- Save starts at unsorted. Sorting saves suggestions with needs_review. Review the original, edit or delete suggestions, change labels or add missed thoughts. Confirm Undo sort to return the original to Unsorted. Never delete a raw dump.
- Choose Looks good, put it away to transition to accepted. Only a pending review can be accepted. The transaction updates visibility without copying items. If it fails, keep the card in review. No AI is involved in review, acceptance, search or reopening.
- Area tables and Overview show standalone items and accepted thoughts. Hide unaccepted thoughts and their standalone descendants. Migrate older sorted dumps to accepted in place, preserving every item and link.
- Search accepted originals and thought titles in Sorted dumps. Expand a row to follow its item links. Send back to review keeps edits, IDs, completion and steps. Relabeling a linked thought requires confirmation before detaching it and separating its direct children. Reaccept to restore visibility.
- Run npm test against isolated data. Verify acceptance rollback, repeat clicks, archive visibility and reopening under the same local user.

## Stage A

- Today opens at /. Brain Dump lives at /brain-dump. Overview shows Chicago-week wins, positive goal progress, area links and quick capture. Saving never sorts.
- The sidebar collapses on desktop. On mobile, open the menu at the top. Set area names, icons and routes in lib/labels.js. Keep stored keys stable when changing display labels. Business displays as CyberGradChronicles.
- Area tables at /areas/[slug] start with active items, newest first. All item types use active, done or archived. Keep done synchronized for compatibility. Preserve progress, links and history on restore.
- Existing items use the original capture date when the date added is unknown. Relative day names use the capture day in America/Chicago. Unrecognized deadline phrases stay visible and sort after known dates, before blank deadlines.
- Back up SQLite before schema changes. Keep backups in ignored data/. The existing items table gains origin, created_at, done, parent_id, sort_order, notes and link. Keep the existing deadline column. Never remove manual or unknown-origin items on Undo sort.
- Pause after each stage for testing. Commit only after confirmation. No AI calls for these stages.

## Stage B

- Use **+ Add** on Overview or an area page. Only the title is required. The area page selects its own area and the active type filter, with task for All. Overview defaults to Adulting and task.
- Press Enter in the title to save or Shift+Enter for another line. Notes, a web link and a deadline are optional. Notes support multiple lines.
- Select an item row to view, edit, move or delete it. Save changes after choosing another area. Deleting an item asks for confirmation and preserves the raw dump. Retain status when changing types.
- Standalone items use the existing items table with origin manual and a null dump_id. No fake dumps or AI calls. Upgrade an existing Stage A database using Node 24 with SQLite 3.53 or newer (tested with Node 24.20.0). The migration makes dump_id optional in place. Back up first and keep prior links intact.

## Stage C

- Open a saved goal and enter a new task or attach an existing standalone task from the same area. Open a task to add smaller steps or attach a standalone task without children. Steps are task records under another task. The server enforces a maximum of goal > task > step.
- Expand or collapse a branch with the arrow beside the title. Done and All reveal completed rows. A goal counts its direct tasks. A task counts its own steps.
- In a parent panel, use the arrows to reorder siblings or Detach to make a child independent. These actions save immediately, separately from the item form. Detach related items before changing their area or type.
- Completing the final small step completes its task. Finishing a goal requires confirmation, including when all its tasks are done. Decline to leave the goal open. Reopening a child reopens its parents.
- When deleting a parent, Keep steps promotes its immediate children to standalone items with their own steps intact. Delete with steps deletes the whole branch. Cancel leaves everything in place. Undo sort preserves manual and legacy items, detaching them from any removed parents.
- Goal and step editing uses no AI.

## AI area

- Open AI under CyberGradChronicles or visit /areas/ai. After All, the first filters are Prompts, AI skills, Tools and Agents. These types also work in every other area. The Add menu prioritizes them in AI. Only the title is required.
- For prompts and AI skills, paste the reusable text or skill file contents in the large field. Copy from the panel or table. Preserve spaces, tabs and blank lines. Copy uses the local clipboard and never runs the instructions.
- Prompts, AI skills and agents can name a tool or model. Tools and agents can have a web link and a usage status of want to try, using or stopped. Changing types hides irrelevant fields and keeps their contents. Don't save API keys or passwords here.
- The new optional SQLite fields are resource_text, target_model and usage_status. Never move or re-sort existing items during migration. Only the saved raw dump goes to the sorter. Resource details entered in the panel stay local.
- Classify by purpose. CyberGradChronicles always belongs to Business. Career includes interviews, jobs, certifications and skills the user is learning, even about AI. Use AI skill for instructions for an assistant. Showcase projects belong to Portfolio. Articles, papers and topics to investigate belong to Research. Use AI for reusable prompts, assistant skills, tools, agents and experiments.

- For a matching one-to-one Ollama reply, use explicit source cues such as CyberGradChronicles, job interviews and a labeled reusable prompt to correct conflicting model labels. Word overlap only gates these corrections. It never blocks saving a usable item. Review ambiguous labels manually.

## Current v2 scope

- Keep capture and ✨ Sort my brain together at /brain-dump. Keep the approved Today landscape, energy cards, compact timer and responsive sidebar. Respect reduced motion. Use warm, short language without streaks, scores, red badges or overdue labels.
- Choose my day for me, energy changes, swaps, the daily reroll and search run locally. Use Chicago calendar days and persist picks in SQLite. Done for today leaves the task active. Keep the 2s hidden until the 1 counts and the 3s folded.
- ✨ Make it smaller is Ollama-only. Send only the selected task title. Save the first step and preserve the old suggestion. Never send mood selections, mood history or energy to any provider. Demo mode disables both AI features.
- Keep wins, rewards and return visits local. Fresh start clears today’s picks only. No AI for résumé bullets or celebrations.
- Back up data/cognitive-os.db before any data change. Verify the snapshot and keep all dumps, moods, items and steps. Use isolated fake data for testing. Never use the personal database for a walkthrough.
- Keep SQLite access server-side in `lib/dumps.js`. Use `data/cognitive-os.db` and fields `id`, `user_id`, `text`, `status`, `created_at`. Assign `local-user` on the server and scope every data query to that user. Preserve text exactly and start with `unsorted`.
- Ask before deleting or resetting the database. Keep data/, .env files and node_modules/ ignored.
- Bind the local app to 127.0.0.1. Use Node 24 with built-in SQLite.
- Use local Git. Commit only after the user confirms a feature works. Push only on explicit request.

## Product rules

- Capturing a thought takes one step. Never add required fields.
- Save the raw dump before any AI runs. Never lose or overwrite it.
- Every item has one area and one type. The user can change both.
- Only items of type `task` can appear in the 1-2-3.
- Show the 1 first. Never open on a full task list.
- No streaks, overdue badges, or guilt in the copy. Keep it warm and short.

## AI and API costs: no click, no cost

- Call AI or any paid API only from a direct button click. One click makes at most one call.
- Never call them from `useEffect`, page render, page load, typing, timers, scheduled jobs, or webhooks.
- Keep paid calls in server-side `POST` routes. Never expose keys to the browser.
- Disable the button while a call runs. Set SDK retries to 0, and let the user retry.
- Check the daily limit before each OpenAI call. Ollama has no daily limit. Set a max output size.
- Save every result. Never re-sort a dump that is already sorted unless asked.
- Pick my day, reroll, swap, and search use plain code, not AI.
- Mock all paid APIs in tests and development checks.
- Ask before adding a new paid call.

## Working rules

- Stack: Next.js, React, Node.js. Use Python only when Node is a poor fit, and ask first.

- Make small changes, and stick to what was asked.
- Follow the existing stack and patterns. Ask before adding a dependency.
- The older roadmap in docs/product-notes.md is historical. Follow the current v2 scope here.
- Test sorting and 1-2-3 logic whenever you change it.
- Ask before deleting data or changing how it is stored.

## Privacy

- Treat every dump as sensitive. Never log its contents.
- Keep secrets out of the code and the repo.
- Use made-up data in tests and examples.
- Send the AI only the text it needs.

## Commands

```bash
npm install
npm run dev
npm run build
```

Check `package.json` for lint and test scripts. Use the lockfile's package manager if it isn't npm.
