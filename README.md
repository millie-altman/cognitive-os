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
dump IDs and text. Anything typed into the dump itself is still part of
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
   Sorting is disabled. The demo flag ends when you stop this command.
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
