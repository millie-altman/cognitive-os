# Cognitive OS

> 📖 **Write-up on Cyber Grad Chronicles:** [Cognitive OS Engineering Journal](https://cybergradchronicles.com/research/cognitive-os-engineering-journal)

**Dump everything. Sort it when you’re ready. Do one thing.**

Cognitive OS v2 is a single-user planner that runs on your computer. It uses Next.js, React and Node’s built-in SQLite. Today is the home page. Capturing, reviewing, planning, timers, search, mood tracking, wins and backups all work without AI.

## Set up and run

Use Node.js 24 with SQLite 3.53 or later. The project was tested with Node 24.20.0. Open PowerShell in the project folder.

```powershell
node --version
npm.cmd ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run dev
```

Open [Today](http://127.0.0.1:3000). The server binds to the loopback address. Keep it private. Stop it with Ctrl+C. The first visit creates or upgrades `data/cognitive-os.db`. Before running a newer version against existing data, make a verified backup with the previous version.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd start
```

Tests use made-up data, isolated SQLite files and mocked providers. Stop the development server before starting the production server on the same port.

## Use the app

- **Brain Dump** at `/brain-dump` saves the original immediately. Choose ✨ Sort my brain to request suggestions. Edit, relabel or add missed thoughts, then choose **Looks good, put it away**. Sorted dumps lets you reopen an original for review. The sidebar number counts pending reviews.
- **Overview** shows wins since Sunday in Chicago, goal progress, area shortcuts and quick capture. Use **+ Add** to enter an item yourself. Only the title is required.
- **Areas** include Career, CyberGradChronicles (Business), AI, Portfolio, Research, Adulting and Dream Sheet. Add tasks to a saved goal and smaller steps to a saved task. Reorder or detach them in the editor. Finishing the last step completes the task. Goals ask for confirmation.
- **AI** stores reusable prompts, AI skills, tools and agents. Copying a prompt never runs it. Keep keys and passwords out of items.
- **Deadlines** can be dates or phrases. Relative words use the original capture day. For a saved, recognized date, **Google Calendar** opens an all-day draft with the title and date. Clicking it shares those details with Google. Save the draft there if you want the event.
- **Search** covers original dumps, visible items, notes, reflections and steps, including finished items. Unaccepted suggestions stay in review. **Archive** lets you restore finished items.

## Choose my day for me

Add active tasks first. In a task editor you can star a task, estimate minutes and write a tiny first step or smaller version. Choose low, medium or high energy on Today. A mood is optional. The planner uses local rules.

1. **The 1** prioritizes the nearest deadline from today through three days ahead, then stars, then the oldest task. An active step can inherit its parent task’s priority. For long tasks, start with the smaller version.
2. **The 2s** appear after the 1 counts. They favor a Career task and a Business task, filling gaps from other areas.
3. **The 3s** stay folded. They’re the shortest remaining tasks with known estimates first.

Low energy selects just the smallest version of the 1. Medium and high use the full plan when enough tasks exist. Picks persist across refreshes. Change energy keeps the 1. Reroll once before finishing the 1, or swap whenever an alternative exists. **Done** completes the underlying item, even when a smaller version is displayed. **Done for today** gives daily credit and leaves it active.

Use the five-minute timer at the top or enter Focus mode. **I’m stuck** offers a swap, timer or ✨ Make it smaller. Unfinished tasks stay available. After three skips you can shrink, schedule, archive or keep the task. Scheduling keeps its original deadline.

## Wins and rewards

Add wins directly or save one from a finish. Wins shows newest first across statuses. Filter by area or copy the title and date as a plain-text résumé bullet. In Settings, enter one treat per line. After the 1 counts there’s a one-in-three chance of a treat. Save an empty list to pause rewards.

After three or more calendar days away, the welcome prompt offers a fresh start. It clears today’s picks only. It keeps your tasks, steps, dumps, moods, wins, rewards and reroll usage. Celebrations respect reduced motion.

## Optional AI setup

Edit your own ignored `.env.local` and restart the server after changing settings. Leave the provider blank to work manually.

### Ollama

Install and start Ollama locally. Choose a model that supports structured JSON output. For example, to download a model and check its name, run these commands in a separate terminal.

```powershell
ollama pull qwen2.5:7b
ollama list
```

Set the exact installed name and server root in `.env.local`.

```dotenv
AI_PROVIDER=ollama
AI_MODEL=qwen2.5:7b
OLLAMA_BASE_URL=http://127.0.0.1:11434
```

Ollama sorts one oldest unsorted dump per click. Cancel stops the local sort. A five-minute timeout or incomplete reply leaves the original unsorted. If the model can’t be found, check the name against `ollama list` and restart the app. Keep the server address local to keep requests on your computer.

**✨ Make it smaller always uses Ollama**, even when sorting uses OpenAI. It sends the task title and saves a new first-step suggestion. It never falls back to a paid model.

### Optional paid sorting

For OpenAI sorting, set `AI_PROVIDER=openai`, `OPENAI_MODEL` to a model supporting structured JSON, and `OPENAI_API_KEY` locally. `OPENAI_DAILY_CALL_LIMIT` defaults to 15 attempts and is capped at 20. Failed calls count. The day resets at midnight Chicago time. A click sends up to eight eligible saved dumps within the batch size limit to OpenAI.

Each ✨ click makes at most one provider request. There are no automatic retries. Mood selections, mood history and energy are excluded. Anything typed directly in a dump or task title is part of that text.

## Known limits

- Local storage is unencrypted. There’s no login, device sync or automatic backup schedule. Protect your computer, exports and backup folder.
- AI can miss or mislabel thoughts. Review before accepting. A very long oldest dump can block Ollama’s queue. OpenAI skips oversized dumps. You can always add items manually.
- A task with unfinished children is left out of picks until its steps are resolved. Archived steps can still block the parent. Restore or detach them if needed.
- The timer runs in the current page. Reloading or leaving Today ends it. Saved picks remain.
- Calendar opens a draft only. There’s no two-way sync. Unrecognized dates need a calendar date before the button appears.
- JSON is for reading or transferring content. Use a SQLite backup to restore the complete planner, including plans, first-step history, rewards and last visit.

See [AGENTS.md](AGENTS.md) for development rules and [product notes](docs/product-notes.md) for earlier design decisions.

## Backups and JSON export

Open **Settings → Back up my data** while the app is running. SQLite saves a
complete database snapshot, including review states, links and sort usage.
The app reopens the copy, runs SQLite quick_check and compares dump, item and mood
counts with the source snapshot. Only verified copies get a final dated
.db filename (UTC). Settings shows the latest verified date in Central time
for the selected folder. Older backups stay until you remove them yourself.

The default folder is backups/ in the project. To change it, set
`BACKUP_DIR=D:/Private/CognitiveOS` in .env.local and restart the app.
Relative paths start at the project root. Keep the folder private and outside
public/. A separate drive protects against loss of the original drive.

**Export as JSON** downloads your dumps, moods and items, including all statuses,
standalone items and steps. Use the SQLite backup for full restoration.
Both formats contain private data in plain text. Neither action calls AI.

### Restore a SQLite backup

1. Stop the app with Ctrl+C and close any other SQLite clients. For a trial,
   use a separate project copy without the original data folder or .env.local.
2. If the target has a data folder, rename the entire folder to a unique name
   such as data-before-restore-2026-12-17. Keep it intact, including any SQLite
   sidecar files. Create a fresh data folder.
3. Copy the chosen verified .db file into that folder and name the copy
   `data/cognitive-os.db`. Leave the backup itself untouched.
4. Start the target with `npm run dev` and check familiar dumps, items and
   steps. To roll back, stop the app, move the restored folder aside and
   rename the saved original folder back to data.

Run `npm test` to exercise backup and restore with temporary test data.

## Optional moods

In Brain Dump, open **How are you feeling?** to choose up to two moods.
Save dump links them to the original. **Just log my mood** saves only the
selection and leaves any draft in place. Skip the picker to save as usual.
Each selection has its own row in moods. Sorting providers receive only
dump text and, for paid batches, dump IDs. Anything typed into the dump itself is still part of
that text. Sorting, undo and acceptance leave mood records alone.

Open **Mood** for Sunday through Saturday weeks, monthly calendars and
yearly grids. Times are Chicago local time. The day color represents the
most frequent mood, with the latest entry breaking ties. The period summary
shows all moods tied for first. Select a day for times, labels, linked
originals and edit or delete controls. Use the date and time field to add
an entry for a past day. Edit lib/moods.js to customize the choices, emoji
and colors. Keep existing keys stable for saved history.

### Try moods with made-up data (PowerShell)

1. Stop the normal server. From the project folder run
   `cmd.exe /c "set COGNITIVE_DEMO=1&& npm run dev -- --port 3100"`.
   Open http://127.0.0.1:3100 and check for the Demo database banner.
   This uses data/mood-demo/cognitive-os.db and data/mood-demo/backups/.
   Sorting and shrinking are disabled. Open Brain Dump from the sidebar. The demo flag ends when you stop this command.
2. Save "Fold a paper boat" with calm and proud. Check the picker clears.
   Log happy with Just log my mood. Check only one dump was added.
3. In Mood, open the linked original, add a mood for yesterday, edit and
   delete that entry, then check Month and Year. In Settings, back up and
   export JSON. Check the moods array and dump_id links. Stop with Ctrl+C.

## Finish, archive and restore

Every item starts **Active**. Open its editor to mark it **Done**
when finished, or **Archive** to set it aside. Save panel edits first.
Switch between Active, Done, Archived and All in any area. Searching an
area includes every status and checks titles, notes and reflections.

- Research offers **Read it** and an optional one-line reflection. Agents
  use **Built it**, tools **Tried it**, ideas **Did it**, and skills **Learned
  it**. Other types use **Done**.
- For research, agents, skills and goals, select **Add to Wins?** to create
  a separate win in the same area. This starts unchecked. Restoring the
  original keeps any win. The celebration respects reduced motion.
- For tools and agents, choosing **using** activates the item and **stopped**
  archives it. Restoring a stopped item clears that usage selection.
- When archiving a goal or task, choose whether to include unfinished
  steps. Finished steps still count. Restore individual items separately.
  Active steps stay visible even if their parent is archived.
- Open **Archive** to search done and archived items, filter by area or type,
  and restore them. Changes appear newest first by Chicago month. Earlier
  completions remain done under **Date unknown** because the original
  database did not record when they were finished.

SQLite backups and JSON exports include item status, the status change
timestamp and research reflections. Status changes never delete an item
or contact an AI provider.
