# Cognitive OS: product notes

**Dump everything. Let the app sort it. Do one thing.**

Cognitive OS is a personal operating system for anyone with a million tabs open. You get thoughts out of your head, AI organizes them, and the app picks a small, doable day for you.

It is being built for one person first, with a possible public app later.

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

- Overview at /overview shows open tasks, active goals and the next deadline in each area, five recent wins and a quick capture box. Brain Dump stays at /. Saving never sorts.
- The sidebar collapses on desktop. On mobile, open the menu at the top. Set area names, icons and routes in lib/labels.js. Keep stored keys stable when changing display labels. Business displays as CyberGradChronicles.
- Area tables at /areas/[slug] start with unfinished items, newest first. Filter by type, sort by deadline or date added, and use Show finished to reopen completed tasks or goals. Only tasks and goals have checkboxes. Progress shows completed children out of the total, even when finished rows are hidden.
- Existing items use the original capture date when the date added is unknown. Relative day names use the capture day in America/Chicago. Unrecognized deadline phrases stay visible and sort after known dates, before blank deadlines.
- Back up SQLite before schema changes. Keep backups in ignored data/. The existing items table gains origin, created_at, done, parent_id, sort_order, notes and link. Keep the existing deadline column. Never remove manual or unknown-origin items on Undo sort.
- Pause after each stage for testing. Commit only after confirmation. No AI calls for these stages.

## Stage B

- Use **+ Add** on Overview or an area page. Only the title is required. The area page selects its own area and the active type filter, with task for All. Overview defaults to Adulting and task.
- Press Enter in the title to save or Shift+Enter for another line. Notes, a web link and a deadline are optional. Notes support multiple lines.
- Select an item row to view, edit, move or delete it. Save changes after choosing another area. Deleting an item asks for confirmation and preserves the raw dump. Changing to a type without completion clears the done flag.
- Standalone items use the existing items table with origin manual and a null dump_id. No fake dumps or AI calls. Upgrade an existing Stage A database using Node 24 with SQLite 3.53 or newer (tested with Node 24.20.0). The migration makes dump_id optional in place. Back up first and keep prior links intact.

## Stage C

- Open a saved goal and enter a new task or attach an existing standalone task from the same area. Open a task to add smaller steps or attach a standalone task without children. Steps are task records under another task. The server enforces a maximum of goal > task > step.
- Expand or collapse a branch with the arrow beside the title. Show finished reveals completed rows. A goal counts its direct tasks. A task counts its own steps. The Overview task count excludes smaller steps.
- In a parent panel, use the arrows to reorder siblings or Detach to make a child independent. These actions save immediately, separately from the item form. Detach related items before changing their area or type.
- Completing the final small step completes its task. Finishing a goal requires confirmation, including when all its tasks are done. Decline to leave the goal open. Reopening a child reopens its parents.
- When deleting a parent, Keep steps promotes its immediate children to standalone items with their own steps intact. Delete with steps deletes the whole branch. Cancel leaves everything in place. Undo sort preserves manual and legacy items, detaching them from any removed parents.
- No AI calls are involved. Pick my day remains on hold.

## AI area

- Open AI under CyberGradChronicles or visit /areas/ai. After All, the first filters are Prompts, AI skills, Tools and Agents. These types also work in every other area. The Add menu prioritizes them in AI. Only the title is required.
- For prompts and AI skills, paste the reusable text or skill file contents in the large field. Copy from the panel or table. Preserve spaces, tabs and blank lines. Copy uses the local clipboard and never runs the instructions.
- Prompts, AI skills and agents can name a tool or model. Tools and agents can have a web link and a usage status of want to try, using or stopped. Changing types hides irrelevant fields and keeps their contents. Don't save API keys or passwords here.
- The new optional SQLite fields are resource_text, target_model and usage_status. Never move or re-sort existing items during migration. Only the saved raw dump goes to the sorter. Resource details entered in the panel stay local.
- Classify by purpose. CyberGradChronicles always belongs to Business. Career includes interviews, jobs, certifications and skills the user is learning, even about AI. Use AI skill for instructions for an assistant. Showcase projects belong to Portfolio. Articles, papers and topics to investigate belong to Research. Use AI for reusable prompts, assistant skills, tools, agents and experiments.

- For a matching one-to-one Ollama reply, use explicit source cues such as CyberGradChronicles, job interviews and a labeled reusable prompt to correct conflicting model labels. Word overlap only gates these corrections. It never blocks saving a usable item. Review ambiguous labels manually.

## Current v2 scope

- Keep capture and ✨ Sort my brain together at /. Keep the charcoal background, soft gold accents, serif heading, sans-serif body and generous spacing. Use the responsive sidebar for Overview, Brain Dump and the seven areas. Pick my day is on hold.
- Keep SQLite access server-side in `lib/dumps.js`. Use `data/cognitive-os.db` and fields `id`, `user_id`, `text`, `status`, `created_at`. Assign `local-user` on the server and scope every data query to that user. Preserve text exactly and start with `unsorted`.
- Ask before deleting or resetting the database. Keep data/, .env files and node_modules/ ignored.
- Bind the local app to 127.0.0.1. Use Node 24 with built-in SQLite.
- Use local Git. Commit only after the user confirms a feature works. Push only on explicit request.

## How it works (product roadmap)

1. **Dump:** type or talk into one box. No categories, tags, or required fields.
2. **Sort:** tap **Sort my brain** and AI splits your dumps into separate thoughts and labels each one.
3. **Pick my day:** the app chooses your 1-2-3.
4. **Celebrate:** finished tasks become wins, and wins become career proof.

## Sorting

Every thought gets two labels.

| Label | Options |
|---|---|
| **Where** (area) | Career, Business, AI, Portfolio, Research, Adulting, Dream Sheet |
| **What** (type) | task, idea, goal, skill, research, content, win, person, event, feeling, prompt, AI skill, tool, agent |

Example: *"ugh need to renew my cert, also a post about prompt injection would be cool, and I finally fixed my lab"*

| Thought | Where | What |
|---|---|---|
| Renew cert | Career | task |
| Prompt injection post | Business | content |
| Fixed my lab | Portfolio | win |

- When unsure, the AI makes its best guess, and one tap fixes it.
- Only tasks can ask something of you. Ideas are parked, and feelings never become to-dos.
- Each item lives in one area. Other areas link to it.

## The 1-2-3 day

Choose low, medium, or high energy, then tap **Pick my day**.

| Slot | Meaning | How it is chosen |
|---|---|---|
| **1** | Non-negotiable | Worst real consequence if skipped today; if nothing is urgent, the biggest mental relief |
| **2** | I really should | One for Career and one for Business; urgent Adulting can take a slot |
| **3** | Bonus, only if I feel like it | Quick, fun, or easy; ideally under 15 minutes |

- Only the 1 shows at first. The 2s appear once it is done, and the 3s stay folded.
- The 1 takes about 30 minutes or less. Bigger tasks get cut down.
- Every task comes with a tiny first step.
- Low energy means just the 1, in its tiniest version. Everything else is a bonus.
- One reroll a day. Swapping a task you truly can't do is always free.
- Finishing the 1 means the day counts.
- Unfinished 2s and 3s quietly return to the pool. After three skips, the app asks: shrink it, schedule it, or let it go?

**I'm stuck** is always available. It shrinks the step, swaps the task, or starts a 5-minute timer.

## Areas

| Area | What lives there |
|---|---|
| **Career** | Roadmap, skills, certs, wins, opportunities, network |
| **Business** | CyberGradChronicles: content, website, business ideas |
| **AI** | Prompts, assistant skills, tools, agents and experiments |
| **Portfolio** | Projects, labs, write-ups |
| **Research** | Papers, articles, notes |
| **Adulting** | Home, health, money, errands |
| **Dream Sheet** | Long-term goals and someday dreams |

**Navigation** includes Overview, Brain Dump and seven area pages.

## AI and API costs

**No click, no cost.** AI and other paid APIs run only when you press a button that says so.

| Action | Uses AI? |
|---|---|
| Save a dump | No |
| **Sort my brain** | One call per click for one local dump or one OpenAI batch |
| Pick my day, reroll, swap | No: plain code using saved labels |
| **I'm stuck** → shrink the step | Yes: one call |
| **I'm stuck** → swap or 5-minute timer | No |
| Open pages, search, finish tasks | No |

- Sorting also saves each task's deadline, effort, tiny first step, and smaller version, so picking a day is free.
- Buttons that use AI are marked with ✨.
- Nothing paid runs on page load, while typing, on a schedule, or in the background.
- Failed calls never retry on their own. You get a "Try again" button.
- An OpenAI daily call limit in the app is the backup. Also set a spending limit with your AI provider, if it offers one.

## Design principles

- **Capture first.** Never make someone organize a thought to save it.
- **Show less.** One clear next step beats a full list.
- **No shame.** No breakable streaks, red overdue badges, or guilt after a gap.
- **Reward starting,** not only finishing.
- **Private by default.** Dumps can hold very personal thoughts.

## Roadmap

### First version
- [x] Dump box (text)
- [x] Sort my brain button, with one-tap fixes
- [x] Daily OpenAI call limit
- [ ] Pick my day (1-2-3)
- [ ] I'm stuck button
- [ ] Celebration and Wins

Use it for two weeks before adding more.

### Next
- [ ] Voice dumps
- [x] Area pages and Overview
- [ ] Search
- [ ] Surprise rewards from a personal list
- [ ] Wins to resume bullets

### If it goes public
- [ ] Custom area names
- [ ] Career packs for other fields
- [ ] Accounts, export, and full data deletion
- [ ] Security and privacy review

## Getting started

Use Node.js 24 and npm. Run these commands from the project folder.

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000. Capture works without API keys. Use **Save dump**, Ctrl+Enter or Cmd+Enter. Unsorted dumps appear newest first. Use View sorted dumps for accepted originals. Anyone with access to the local app can see the same dumps.

To restart, press Ctrl+C in the server terminal and run `npm run dev` again from the same folder. Refresh the page to verify your saved text. Run `npm run build` to check the production build.
