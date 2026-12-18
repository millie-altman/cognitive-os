import "server-only";
import { candidates, pickDay, localDay } from "./planner.js";
import { canWin } from "./status.js";
import { chicagoTime, moods } from "./moods.js";
import { DatabaseSync, backup } from "node:sqlite";
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { areas, types, usageStatuses } from "./labels.js";

const user = "local-user";
let db;

function database() {
  if (db) return db;
  const dir = path.join(process.cwd(), "data", process.env.COGNITIVE_DEMO === "1" ? "mood-demo" : "");
  mkdirSync(dir, { recursive: true });
  const connection = new DatabaseSync(path.join(dir, "cognitive-os.db"));
  try {
    connection.exec(`CREATE TABLE IF NOT EXISTS dumps (
      id INTEGER PRIMARY KEY,
      user_id TEXT NOT NULL,
      text TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS moods (
      id INTEGER PRIMARY KEY, user_id TEXT NOT NULL,
      mood TEXT NOT NULL, logged_at TEXT NOT NULL,
      dump_id INTEGER REFERENCES dumps(id)
    );
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY, user_id TEXT NOT NULL,
      dump_id INTEGER REFERENCES dumps(id), text TEXT NOT NULL,
      area TEXT NOT NULL, type TEXT NOT NULL, deadline TEXT,
      minutes INTEGER, first_step TEXT, smaller TEXT
    );
    CREATE TABLE IF NOT EXISTS sort_usage (
      user_id TEXT NOT NULL, day TEXT NOT NULL, calls INTEGER NOT NULL,
      PRIMARY KEY(user_id, day)
    )`);
    connection.exec("BEGIN IMMEDIATE");
    connection.exec(`CREATE TABLE IF NOT EXISTS daily_plans (
      user_id TEXT NOT NULL, day TEXT NOT NULL, state TEXT NOT NULL,
      PRIMARY KEY(user_id,day));
      CREATE TABLE IF NOT EXISTS preferences (
        user_id TEXT PRIMARY KEY, rewards TEXT NOT NULL DEFAULT '[]', last_visit TEXT, welcome_day TEXT
      );
      CREATE TABLE IF NOT EXISTS first_step_history (
        user_id TEXT NOT NULL, item_id INTEGER NOT NULL, step TEXT NOT NULL, saved_at TEXT NOT NULL
      )`);
    const columns = connection.prepare("PRAGMA table_info(items)").all();
    // Standalone items have no source dump. Preserve existing links and keys.
    if (columns.some(column => column.name === "dump_id" && column.notnull)) {
      connection.exec("ALTER TABLE items ALTER COLUMN dump_id DROP NOT NULL");
    }
    const fields = new Set(columns.map(row => row.name));
    const additions = {
      scheduled_for: "TEXT", starred: "INTEGER NOT NULL DEFAULT 0", skips: "INTEGER NOT NULL DEFAULT 0",
      skip_asked: "INTEGER NOT NULL DEFAULT 0",
      status: "TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','done','archived'))",
      status_changed_at: "TEXT", reflection: "TEXT",
      check_this: "INTEGER NOT NULL DEFAULT 0", done: "INTEGER NOT NULL DEFAULT 0",
      origin: "TEXT NOT NULL DEFAULT 'legacy'", created_at: "TEXT",
      parent_id: "INTEGER REFERENCES items(id)", sort_order: "INTEGER NOT NULL DEFAULT 0",
      notes: "TEXT", link: "TEXT", resource_text: "TEXT", target_model: "TEXT", usage_status: "TEXT"
    };
    for (const [name, definition] of Object.entries(additions)) {
      if (!fields.has(name)) connection.exec(`ALTER TABLE items ADD COLUMN ${name} ${definition}`);
    }
    if (!fields.has("status")) {
      connection.prepare(`UPDATE items SET status=CASE WHEN done=1 THEN 'done'
        WHEN type IN ('agent','tool') AND usage_status='stopped' THEN 'archived'
        ELSE 'active' END WHERE user_id=?`).run(user);
    }
    // All insertion paths, including manual steps and accepted suggestions, share this default.
    connection.exec(`CREATE TRIGGER IF NOT EXISTS initial_item_status AFTER INSERT ON items
      WHEN NEW.status_changed_at IS NULL BEGIN
        UPDATE items SET status_changed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
          status=CASE WHEN NEW.done=1 THEN 'done'
            WHEN NEW.type IN ('tool','agent') AND NEW.usage_status='stopped' THEN 'archived'
            ELSE NEW.status END WHERE id=NEW.id AND user_id=NEW.user_id;
      END`);
    connection.exec(`CREATE TRIGGER IF NOT EXISTS remove_deleted_pick AFTER DELETE ON items BEGIN
      UPDATE daily_plans SET state=json_set(state,'$.version',json_extract(state,'$.version')+1,
        '$.picks', (SELECT json_group_array(json(value)) FROM json_each(state,'$.picks')
          WHERE json_extract(value,'$.id')!=OLD.id))
        WHERE user_id=OLD.user_id AND day=(SELECT max(day) FROM daily_plans WHERE user_id=OLD.user_id);
    END`);
    connection.prepare("UPDATE dumps SET status='accepted' WHERE user_id=? AND status='sorted'").run(user);
    connection.exec("COMMIT");
    db = connection;
    return db;
  } catch (error) {
    connection.close();
    throw error;
  }
}

export function recentDumps(status = "unsorted") {
  return database().prepare(`
    SELECT id, text, status, created_at FROM dumps
    WHERE user_id=? AND status=? ORDER BY created_at DESC, id DESC
  `).all(user,status).map(row => ({ ...row }));
}

export function saveDump(text, choices = []) {
  if (!Array.isArray(choices) || choices.length > 2 || new Set(choices).size !== choices.length)
    throw Error("Invalid selection");
  if (!text.trim() && !choices.length) throw Error("Empty entry");
  return transaction(() => {
    const now = new Date();
    const dump = text.trim() ? insertDump(text, now) : null;
    for (const mood of choices) writeMood(mood, chicagoTime(now), null, dump?.id ?? null);
    return dump || { moodOnly: true };
  });
}

export function writeMood(mood, when, id = null, dumpId = null) {
  const date = new Date(when + "Z");
  if (!Object.hasOwn(moods, mood) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(when)
      || !Number.isFinite(+date) || !date.toISOString().startsWith(when)
      || when.slice(0,10) > chicagoTime().slice(0,10)) throw Error("Invalid mood or date");
  const stamp = date.toISOString().slice(0,19);
  if (id !== null) return database().prepare(
    "UPDATE moods SET mood=?, logged_at=? WHERE id=? AND user_id=?"
  ).run(mood, stamp, id, user).changes;
  return database().prepare(
    "INSERT INTO moods(user_id,mood,logged_at,dump_id) VALUES(?,?,?,?)"
  ).run(user,mood,stamp,dumpId).changes;
}

export function deleteMood(id) {
  return database().prepare("DELETE FROM moods WHERE id=? AND user_id=?").run(id,user).changes;
}

export function moodHistory() {
  return database().prepare(`SELECT m.id,m.mood,m.logged_at,m.dump_id,d.text
    FROM moods m LEFT JOIN dumps d ON d.id=m.dump_id AND d.user_id=m.user_id
    WHERE m.user_id=? ORDER BY m.logged_at DESC,m.id DESC`).all(user).map(row => ({...row}));
}

function insertDump(text, now) {
  const row = database().prepare(`
    INSERT INTO dumps (user_id, text, status, created_at)
    VALUES (?, ?, 'unsorted', ?)
    RETURNING id, text, status, created_at
  `).get(user, text, now.toISOString());
  return { ...row };
}

export function pending(maxBytes = 3000) {
  return database().prepare(`SELECT id, text FROM dumps
    WHERE user_id=? AND status='unsorted'
    AND length(CAST(json_object('id', id, 'text', text) AS BLOB)) <= ?
    ORDER BY created_at, id LIMIT 9`).all(user, maxBytes);
}

export function hasPending() {
  return !!database().prepare("SELECT 1 FROM dumps WHERE user_id=? AND status='unsorted' LIMIT 1").get(user);
}

export function pendingCount() {
  return database().prepare("SELECT count(*) AS n FROM dumps WHERE user_id=? AND status='unsorted'").get(user).n;
}

export function oldestPending() {
  return database().prepare(`SELECT id, text FROM dumps WHERE user_id=? AND status='unsorted'
    ORDER BY created_at, id LIMIT 1`).get(user);
}

export function thoughts() {
  return database().prepare(`SELECT i.*, EXISTS(SELECT 1 FROM items child
    WHERE child.user_id=i.user_id AND child.parent_id=i.id) AS has_children
    FROM items i JOIN dumps d ON d.id=i.dump_id AND i.user_id=d.user_id
    WHERE i.user_id=? AND d.status='needs_review' ORDER BY i.id DESC`)
    .all(user).map(({user_id, ...item}) => item);
}

export function areaRows(area = null) {
  // Keep manual descendants with their hidden parent, without changing any links.
  return database().prepare(`WITH RECURSIVE hidden(id) AS (
    SELECT i.id FROM items i JOIN dumps d ON d.id=i.dump_id AND i.user_id=d.user_id
    WHERE i.user_id=? AND d.status!='accepted'
    UNION SELECT child.id FROM items child JOIN hidden h ON h.id=child.parent_id
    WHERE child.user_id=? AND child.dump_id IS NULL
  )
    SELECT i.id,i.area,i.type,i.text,i.deadline,i.done,i.status,i.status_changed_at,i.reflection,i.notes,i.link,
    i.resource_text,i.target_model,i.usage_status,i.parent_id,i.sort_order,
    i.scheduled_for,i.starred,i.skips,i.skip_asked,i.minutes,i.first_step,i.smaller,coalesce(i.created_at,d.created_at) AS added,
    coalesce(d.created_at,i.created_at) AS captured
    FROM items i LEFT JOIN dumps d ON d.id=i.dump_id AND d.user_id=i.user_id
    WHERE i.user_id=? AND (? IS NULL OR i.area=?) AND i.id NOT IN (SELECT id FROM hidden)
    ORDER BY added DESC, i.id DESC`).all(user, user, user, area, area).map(row => ({ ...row }));
}

export function saveItem(id, fields) {
  const { area, type, text, notes, link, deadline, resource_text, target_model, usage_status } = fields;
  if (!areas.includes(area) || !types.includes(type) || typeof text !== "string" || !text.trim()) {
    return { error: "Please check the title, area and type." };
  }
  if ([notes, link, deadline, resource_text, target_model, usage_status].some(value => value != null && typeof value !== "string")) {
    return { error: "Please check the optional fields." };
  }
  if (usage_status && !usageStatuses.includes(usage_status)) return { error: "Please choose a listed status." };
  let url = link?.trim() || null;
  if (url) {
    if (!/^[a-z][a-z\d+.-]*:/i.test(url)) url = "https://" + url;
    if (!URL.canParse(url) || !["https:", "http:"].includes(new URL(url).protocol)) {
      return { error: "Please use a web link starting with https:// or http://." };
    }
  }
  // Keep indentation, blank lines and trailing spaces in reusable instructions.
  const minutes = fields.minutes ? Number(fields.minutes) : null;
  if (minutes !== null && (!Number.isSafeInteger(minutes) || minutes < 1))
    return {error:"Enter whole minutes or leave it blank."};
  const prior = id && database().prepare("SELECT starred,minutes,first_step,smaller FROM items WHERE user_id=? AND id=?").get(user,id);
  const planning = Object.hasOwn(fields,"minutes") || !prior
    ? [Number(!!fields.starred),minutes,fields.first_step?.trim() || null,fields.smaller?.trim() || null]
    : [prior.starred,prior.minutes,prior.first_step,prior.smaller];
  const values = [...planning,text.trim(), area, type, notes?.trim() || null, url, deadline?.trim() || null,
    resource_text || null, target_model?.trim() || null, usage_status || null];
  if (id === null) {
    const inserted = database().prepare(`INSERT INTO items
      (starred,minutes,first_step,smaller,text,area,type,notes,link,deadline,resource_text,target_model,usage_status,user_id,created_at,origin)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'manual')`).run(...values, user, new Date().toISOString());
    return { id: inserted.lastInsertRowid };
  }
  if (Number.isSafeInteger(id)) {
    const original = node(id);
    if (original && (area !== original.area || type !== original.type) &&
        (original.parent_id || children(id).length)) {
      return { error: "Detach related steps before changing the area or type." };
    }
    if (!original) return { error: "Item unavailable." };
    let status = original.status;
    if (["tool","agent"].includes(type)) {
      if (usage_status === "stopped") status = "archived";
      if (usage_status === "using") status = "active";
    }
    const updated = database().prepare(`UPDATE items SET starred=?,minutes=?,first_step=?,smaller=?,text=?, area=?, type=?, notes=?, link=?,
      deadline=?, resource_text=?, target_model=?, usage_status=?,
      status_changed_at=CASE WHEN status<>? THEN ? ELSE status_changed_at END,
      status=?, done=?, check_this=0
      WHERE user_id=? AND id=?`).run(...values, status, new Date().toISOString(), status, Number(status === "done"), user, id);
    if (updated.changes) return { id };
  }
  return { error: "That item is no longer available. Refresh to check." };
}

function transaction(work) {
  const conn = database();
  conn.exec("BEGIN IMMEDIATE");
  try {
    const result = work(conn);
    conn.exec("COMMIT");
    return result;
  } catch (error) {
    conn.exec("ROLLBACK");
    throw error;
  }
}

function node(id) {
  return Number.isSafeInteger(id) && database().prepare(
    "SELECT id,area,type,done,parent_id,status,text FROM items WHERE user_id=? AND id=?"
  ).get(user,id);
}

function children(id) {
  return database().prepare(`SELECT id,done,status,sort_order FROM items
    WHERE user_id=? AND parent_id=? ORDER BY sort_order,id`).all(user,id);
}

function writeDone(id, done) {
  writeStatus(id, done ? "done" : "active");
}

function writeStatus(id, status) {
  database().prepare(`UPDATE items SET status=?,done=?,status_changed_at=?,
    usage_status=CASE
      WHEN type IN ('agent','tool') AND ?='archived' THEN 'stopped'
      WHEN usage_status='stopped' OR (?='done' AND usage_status='using') THEN NULL
      ELSE usage_status END
    WHERE user_id=? AND id=? AND status<>?`)
    .run(status, Number(status==="done"), new Date().toISOString(), status, status, user, id, status);
}

function archiveSteps(id) {
  for (const child of children(id)) {
    if (child.status === "active") writeStatus(child.id, "archived");
    archiveSteps(child.id);
  }
}

// Tasks follow their steps. Goals can reopen automatically but only finish by confirmation.
function syncParents(id) {
  const parent = node(id);
  if (!parent || parent.status === "archived") return;
  const list = children(id);
  if (list.length) {
    const complete = list.every(child => child.done);
    if (!complete || parent.type === "task") writeDone(id,complete);
  }
  if (parent.parent_id) syncParents(parent.parent_id);
}

export function readyGoal(id) {
  let row = node(id);
  while (row?.parent_id) row = node(row.parent_id);
  if (row?.type !== "goal" || row.status !== "active") return null;
  const tasks = children(row.id);
  return tasks.length && tasks.every(task => task.done) ? row.id : null;
}

export function setDone(id, area, done, confirmed = false) {
  if (typeof done !== "boolean") return false;
  return changeStatus(id, area, done ? "done" : "active", { confirmed });
}

export function changeStatus(id, area, status, options = {}) {
  if (!["active","done","archived"].includes(status)) return false;
  const { confirmed, cascade, reflection, win } = options;
  if (reflection != null && (typeof reflection !== "string" || /[\r\n]/.test(reflection))) return false;
  return transaction(conn => {
    const row = node(id);
    if (!row || row.area !== area || row.status === status) return false;
    if (status !== "active" && row.status !== "active") return false;
    if (status === "archived") {
      if (children(id).length && typeof cascade !== "boolean") return false;
      if (cascade) archiveSteps(id);
      writeStatus(id, status);
      return true;
    }
    const done = status === "done";
    if (row.type === "goal" && done && confirmed !== true) return false;
    const list = children(id);
    if (done && list.some(child => !child.done)) return false;
    writeDone(id, done);
    if (done && row.type === "research" && typeof reflection === "string") {
      conn.prepare("UPDATE items SET reflection=? WHERE user_id=? AND id=?").run(reflection.trim() || null,user,id);
    }
    if (done && win === true && canWin(row.type)) {
      conn.prepare(`INSERT INTO items(user_id,area,type,text,created_at,origin)
        VALUES (?,?,'win',?,?,'manual')`).run(user,area,row.text,new Date().toISOString());
    }
    syncParents(row.parent_id);
    return true;
  });
}

export function arrange(parentId, action, value) {
  return transaction(conn => {
    const parent = node(parentId);
    if (!parent || !["goal","task"].includes(parent.type) ||
        node(parent.parent_id)?.type === "task") return false;
    const siblings = children(parentId);
    const order = (siblings.at(-1)?.sort_order ?? 0) + 1;
    if (action === "add") {
      if (typeof value !== "string" || !value.trim()) return false;
      conn.prepare(`INSERT INTO items (user_id,area,type,text,created_at,origin,parent_id,sort_order)
        VALUES (?,?,'task',?,?,'manual',?,?)`)
        .run(user,parent.area,value.trim(),new Date().toISOString(),parentId,order);
    } else if (action === "attach") {
      const child = node(value);
      if (!child || child.id === parentId || child.type !== "task" || child.parent_id ||
          child.area !== parent.area || (parent.type === "task" && children(value).length)) return false;
      conn.prepare("UPDATE items SET parent_id=?,sort_order=? WHERE user_id=? AND id=?")
        .run(parentId,order,user,value);
    } else {
      const index = siblings.findIndex(row => row.id === value);
      if (index === -1) return false;
      if (action === "detach") {
        conn.prepare("UPDATE items SET parent_id=NULL,sort_order=0 WHERE user_id=? AND id=?").run(user,value);
      } else {
        const next = action === "up" ? index - 1 : action === "down" ? index + 1 : -1;
        if (!siblings[next]) return false;
        const update = conn.prepare("UPDATE items SET sort_order=? WHERE user_id=? AND id=?");
        update.run(siblings[next].sort_order,user,value);
        update.run(siblings[index].sort_order,user,siblings[next].id);
        return true;
      }
    }
    syncParents(parentId);
    return true;
  });
}

export function deleteItem(id, choice) {
  return transaction(conn => {
    const row = node(id);
    if (!row) return false;
    const list = children(id);
    if (list.length && !["keep","all"].includes(choice)) return false;
    const remove = conn.prepare("DELETE FROM items WHERE user_id=? AND id=?");
    if (choice === "all") {
      for (const child of list) {
        for (const step of children(child.id)) remove.run(user,step.id);
        remove.run(user,child.id);
      }
    } else if (list.length) {
      conn.prepare("UPDATE items SET parent_id=NULL,sort_order=0 WHERE user_id=? AND parent_id=?").run(user,id);
    }
    remove.run(user,id);
    syncParents(row.parent_id);
    return true;
  });
}

export function originals() {
  return recentDumps("needs_review");
}

export function reviewCount() {
  return database().prepare("SELECT count(*) AS n FROM dumps WHERE user_id=? AND status='needs_review'").get(user).n;
}

export function archive() {
  const dumps = recentDumps("accepted");
  const byId = new Map(dumps.map(dump => [dump.id, { ...dump, items: [] }]));
  for (const {dump_id, ...item} of database().prepare(`SELECT i.dump_id,i.id,i.area,i.text,i.status
    FROM items i JOIN dumps d ON d.id=i.dump_id AND i.user_id=d.user_id
    WHERE i.user_id=? AND d.status='accepted' ORDER BY i.id`).all(user)) {
    byId.get(dump_id)?.items.push(item);
  }
  return [...byId.values()];
}

// Publishing changes visibility only. Build the response before committing, so a
// failed read also rolls back the transition. A repeated click cannot copy items.
export function acceptDump(id, snapshot = () => ({})) {
  if (!Number.isSafeInteger(id)) return null;
  return transaction(conn => {
    const changed = conn.prepare(`UPDATE dumps SET status='accepted'
      WHERE user_id=? AND id=? AND status='needs_review'`).run(user,id);
    if (!changed.changes) return null;
    const {count} = conn.prepare("SELECT count(*) AS count FROM items WHERE user_id=? AND dump_id=?").get(user,id);
    return { ...snapshot(), count };
  });
}

export function sendBack(id) {
  return Number.isSafeInteger(id) && database().prepare(`UPDATE dumps SET status='needs_review'
    WHERE user_id=? AND id=? AND status='accepted'`).run(user,id).changes === 1;
}

export function revise(action, dumpId, itemId, value) {
  if (!Number.isSafeInteger(dumpId)) return false;
  const conn = database();
  if (action === "undo") {
    conn.exec("BEGIN IMMEDIATE");
    try {
      const changed = conn.prepare(`UPDATE dumps SET status='unsorted'
        WHERE user_id=? AND id=? AND status='needs_review'`).run(user, dumpId).changes;
      if (changed) {
        const removed = conn.prepare("SELECT id,parent_id FROM items WHERE user_id=? AND dump_id=? AND origin='sort'").all(user,dumpId);
        const detach = conn.prepare("UPDATE items SET parent_id=NULL,sort_order=0 WHERE user_id=? AND parent_id=?");
        for (const row of removed) detach.run(user,row.id);
        conn.prepare("DELETE FROM items WHERE user_id=? AND dump_id=? AND origin='sort'").run(user, dumpId);
        for (const row of removed) syncParents(row.parent_id);
      }
      conn.exec("COMMIT");
      return changed === 1;
    } catch (error) {
      conn.exec("ROLLBACK");
      throw error;
    }
  }
  const text = typeof value === "string" ? value.trim() : "";
  if (action === "add" && text) {
    return conn.prepare(`INSERT INTO items (user_id,dump_id,text,area,type,origin,created_at)
      SELECT user_id,id,?,'Adulting','idea','manual',? FROM dumps WHERE user_id=? AND id=? AND status='needs_review'`)
      .run(text, new Date().toISOString(), user, dumpId).changes === 1;
  }
  if (!Number.isSafeInteger(itemId)) return false;
  if (action === "delete") return !!conn.prepare(`SELECT i.id FROM items i JOIN dumps d ON i.dump_id=d.id AND i.user_id=d.user_id
    WHERE i.user_id=? AND i.dump_id=? AND i.id=? AND d.status='needs_review'`)
    .get(user, dumpId, itemId) && deleteItem(itemId, value);
  if (action === "edit" && text) return conn.prepare(`UPDATE items SET text=?, check_this=0
    WHERE user_id=? AND dump_id=? AND id=? AND dump_id IN
    (SELECT id FROM dumps WHERE user_id=? AND status='needs_review')`).run(text, user, dumpId, itemId,user).changes === 1;
  return false;
}

export function changeLabel(id, field, value, detach = false) {
  const choices = field === "area" ? areas : field === "type" ? types : [];
  if (!Number.isSafeInteger(id) || !choices.includes(value)) return false;
  return transaction(conn => {
    const row = node(id);
    if (!row || ((row.parent_id || children(id).length) && detach !== true)) return false;
    const sql = field === "area" ? "UPDATE items SET area=?" : "UPDATE items SET type=?";
    const changed = conn.prepare(sql + `, check_this=0, parent_id=NULL, sort_order=0
      WHERE user_id=? AND id=? AND dump_id IN
      (SELECT id FROM dumps WHERE user_id=? AND status='needs_review')`).run(value,user,id,user);
    if (!changed.changes) return false;
    if (detach) {
      conn.prepare("UPDATE items SET parent_id=NULL,sort_order=0 WHERE user_id=? AND parent_id=?").run(user,id);
      syncParents(row.parent_id);
    }
    return true;
  });
}

export function usage(day) {
  return database().prepare("SELECT calls FROM sort_usage WHERE user_id=? AND day=?")
    .get(user, day)?.calls ?? 0;
}

export function reserve(day, limit) {
  return database().prepare(`INSERT INTO sort_usage VALUES (?, ?, 1)
    ON CONFLICT(user_id, day) DO UPDATE SET calls=calls+1 WHERE calls < ?`)
    .run(user, day, limit).changes === 1;
}

export function storeBatch(groups) {
  const conn = database();
  const insert = conn.prepare(`INSERT INTO items
    (user_id,dump_id,text,area,type,deadline,minutes,first_step,smaller,check_this,origin,created_at,resource_text)
    VALUES (?,?,?,?,?,?,?,?,?,?,'sort',?,?)`);
  const mark = conn.prepare(`UPDATE dumps SET status='needs_review'
    WHERE user_id=? AND id=? AND status='unsorted'`);
  conn.exec("BEGIN IMMEDIATE");
  try {
    for (const {id, items} of groups) {
      if (!items.length) throw Error("No thoughts");
      for (const item of items) {
        insert.run(user, id, item.text, item.area, item.type, item.deadline ?? null,
          item.minutes ?? null, item.first_step ?? null, item.smaller ?? null, item.check_this ? 1 : 0,
          new Date().toISOString(), item.resource_text ?? null);
      }
      if (!mark.run(user, id).changes) throw Error("Batch changed");
    }
    conn.exec("COMMIT");
  } catch (error) {
    conn.exec("ROLLBACK");
    throw error;
  }
}

function backupDir() {
  if (process.env.COGNITIVE_DEMO === "1") return path.join(process.cwd(), "data", "mood-demo", "backups");
  return path.resolve(/* turbopackIgnore: true */ process.env.BACKUP_DIR?.trim() || "backups");
}

function counts(conn) {
  return conn.prepare("SELECT (SELECT count(*) FROM dumps) AS dumps, (SELECT count(*) FROM items) AS items, (SELECT count(*) FROM moods) AS moods").get();
}

export function lastBackup() {
  try {
    const latest = readdirSync(/* turbopackIgnore: true */ backupDir()).filter(name =>
      /^cognitive-os-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z-[a-f0-9-]{36}\.db$/.test(name)
    ).sort().pop();
    return latest?.slice(13, 37).replace(/T(\d\d)-(\d\d)-/, "T$1:$2:") ?? null;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function backupData() {
  const dir = backupDir();
  mkdirSync(dir, { recursive: true });
  const date = new Date().toISOString();
  const file = path.join(dir, `cognitive-os-${date.replaceAll(":", "-")}-${crypto.randomUUID()}.db`);
  const temp = file + ".partial";
  // Pin the counts and online backup to one snapshot without sharing the app connection.
  const source = new DatabaseSync(database().location(), { readOnly: true });
  try {
    source.exec("BEGIN");
    const expected = counts(source);
    await backup(source, temp);
    source.exec("COMMIT");
    const copy = new DatabaseSync(temp, { readOnly: true });
    try {
      const actual = counts(copy);
      if (copy.prepare("PRAGMA quick_check").get().quick_check !== "ok" ||
          actual.dumps !== expected.dumps || actual.items !== expected.items || actual.moods !== expected.moods) {
        throw Error("Backup verification failed");
      }
    } finally {
      copy.close();
    }
    renameSync(temp, file);
    return { date, ...expected };
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  } finally {
    source.close();
  }
}

export function exportData() {
  return transaction(conn => ({
    moods: conn.prepare("SELECT * FROM moods WHERE user_id=? ORDER BY id").all(user),
    dumps: conn.prepare("SELECT * FROM dumps WHERE user_id=? ORDER BY id").all(user),
    items: conn.prepare("SELECT * FROM items WHERE user_id=? ORDER BY id").all(user)
  }));
}

function readPlan(day) {
  const record = database().prepare("SELECT state FROM daily_plans WHERE user_id=? AND day=?").get(user,day);
  return record ? JSON.parse(record.state) : {day, version:0, picks:[], prompts:[], rerolled:false};
}

function savePlan(conn, plan) {
  plan.version++;
  conn.prepare("INSERT OR REPLACE INTO daily_plans(user_id,day,state) VALUES (?,?,?)")
    .run(user,plan.day,JSON.stringify(plan));
}

function currentPlan(day, pool) {
  const plan = readPlan(day);
  const active = new Set(pool.map(row => row.id));
  plan.picks = plan.picks.filter(p => p.counted || active.has(p.id) || node(p.id)?.status === "done");
  for (const p of plan.picks) if (!active.has(p.id)) p.counted = true;
  if (plan.picks.length && !plan.picks.some(p => p.tier === 1)) plan.picks[0].tier = 1;
  plan.prompts = plan.prompts.filter(id => active.has(id));
  return plan;
}

export function todayView(day = localDay()) {
  const pool = candidates(areaRows(),day);
  const plan = currentPlan(day,pool);
  const find = id => pool.find(row => row.id === id);
  return {...plan, available:pool.length, picks:plan.picks.map(p => ({
    ...p, title:p.counted ? node(p.id)?.text : null, row:p.counted ? null : find(p.id)
  })), prompts:plan.prompts.map(find)};
}

export function changeDay(day, version, action, id, value, choices = []) {
  if (day !== localDay()) return "A new day is here. Refresh for today.";
  return transaction(conn => {
    const pool = candidates(areaRows(),day);
    const plan = currentPlan(day,pool);
    const {picks,prompts} = plan;
    const stale = "Your picks changed. Refresh to see them.";
    if (version !== plan.version) return stale;
    const pick = picks.find(p => p.id === id && !p.counted);
    const row = pool.find(r => r.id === id);
    function skip(key) {
      const item = pool.find(r => r.id === key);
      if (!item || item.skip_asked) return;
      conn.prepare("UPDATE items SET skips=skips+1 WHERE user_id=? AND id=?").run(user,key);
      if (item.skips >= 2) {
        prompts.push(key);
        conn.prepare("UPDATE items SET skip_asked=1 WHERE user_id=? AND id=?").run(user,key);
      }
    }
    if (action === "win") {
      const finished = picks.find(p => p.id === id && p.counted && !p.win);
      const source = areaRows().find(r => r.id === id && r.type === "task");
      if (!finished || !source) return stale;
      const result = saveItem(null,{type:"win",area:source.area,text:source.text});
      if (!result.id) return "Couldn’t save this win. Try again.";
      finished.win = result.id;
    } else if (action === "pick") {
      if (picks.length || !pool.length || !["low","medium","high"].includes(value)) return stale;
      const last = conn.prepare("SELECT state FROM daily_plans WHERE user_id=? AND day<? ORDER BY day DESC LIMIT 1").get(user,day);
      if (last && !plan.energy) {
        const previous = JSON.parse(last.state);
        const unlocked = previous.picks.some(p => p.tier === 1 && p.counted);
        for (const p of previous.picks) if (!p.counted && (p.tier === 1 || (unlocked && p.tier === 2))) skip(p.id);
      }
      if (!Array.isArray(choices) || choices.length > 2 || new Set(choices).size !== choices.length) return stale;
      for (const mood of choices) writeMood(mood,chicagoTime());
      plan.energy = value;
      plan.picks = pickDay(pool,day,value);
    } else if (action === "energy") {
      if (!["low","medium","high"].includes(value) || !picks.length || picks.some(p => p.counted)) return stale;
      // Changing energy keeps the current first pick and the daily reroll.
      if (value === "low") plan.picks = [picks[0]];
      else if (plan.energy === "low") {
        const rest = pool.filter(r => r.id !== picks[0].id);
        plan.picks = pickDay(pool,day,value,rest.map(r => r.id));
      }
      plan.energy = value;
    } else if (action === "reroll") {
      if (plan.rerolled || !picks.length || picks.some(p => p.counted)) return stale;
      const next = pickDay(pool,day,plan.energy,[picks[0].id]);
      if (next[0]?.id === picks[0].id) return "There’s just one choice today. Your reroll is still here.";
      skip(picks[0].id);
      plan.picks = next;
      plan.rerolled = true;
    } else if (action === "swap") {
      if (!pick || !row) return stale;
      const outside = pool.filter(r => !picks.some(p => p.id === r.id));
      const other = picks.find(p => !p.counted && p.id !== id);
      if (!outside.length && !other) return "That’s the only task left. Try five minutes or come back later.";
      if (outside.length) pick.id = pickDay(outside,day,"low")[0].id;
      else [pick.id,other.id] = [other.id,id];
      skip(id);
    } else if (action === "done" || action === "today") {
      if (!pick || !row) return stale;
      if (action === "done") {
        if (children(id).some(child => !child.done)) return stale;
        writeDone(id,true);
        syncParents(row.parent_id);
      }
      pick.counted = true;
      plan.prompts = prompts.filter(key => key !== id);
      conn.prepare("UPDATE items SET skips=0 WHERE user_id=? AND id=?").run(user,id);
    } else if (action === "smaller" || action === "shrink") {
      if (!row || (action === "smaller" ? !pick : !prompts.includes(id))) return stale;
      if (typeof value !== "string" || !value.trim()) return "Write one small step to save.";
      if (row.first_step) conn.prepare("INSERT INTO first_step_history VALUES (?,?,?,?)")
        .run(user,id,row.first_step,new Date().toISOString());
      conn.prepare("UPDATE items SET first_step=? WHERE user_id=? AND id=?").run(value.trim(),user,id);
      plan.prompts = prompts.filter(key => key !== id);
    } else if (row && prompts.includes(id)) {
      if (action === "schedule") {
        if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value) || value < day)
          return "Choose today or a later date.";
        const date = new Date(value);
        if (!Number.isFinite(+date) || date.toISOString().slice(0,10) !== value) return "Choose a calendar date.";
        conn.prepare("UPDATE items SET scheduled_for=? WHERE user_id=? AND id=?").run(value,user,id);
      } else if (action === "release") writeStatus(id,"archived");
      else if (action !== "dismiss") return stale;
      plan.prompts = prompts.filter(key => key !== id);
      if (action === "release" || (action === "schedule" && value > day)) plan.picks = picks.filter(p => p.id !== id);
    } else return stale;
    savePlan(conn,plan);
    return null;
  });
}

export function rewards() {
  const row = database().prepare("SELECT rewards FROM preferences WHERE user_id=?").get(user);
  return row ? JSON.parse(row.rewards) : [];
}

export function saveRewards(text) {
  if (typeof text !== "string") throw Error("Invalid rewards");
  const treats = [...new Set(text.split("\n").map(line => line.trim()).filter(Boolean))];
  database().prepare(`INSERT INTO preferences(user_id,rewards) VALUES (?,?)
    ON CONFLICT(user_id) DO UPDATE SET rewards=excluded.rewards`).run(user,JSON.stringify(treats));
  return treats;
}

export function recordVisit(day = localDay()) {
  return transaction(conn => {
    const row = conn.prepare("SELECT last_visit,welcome_day FROM preferences WHERE user_id=?").get(user);
    if (row?.last_visit === day) return row.welcome_day === day;
    const welcome = !!row?.last_visit && Date.parse(day)-Date.parse(row.last_visit) >= 3*86400000;
    conn.prepare(`INSERT INTO preferences(user_id,last_visit,welcome_day) VALUES (?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET last_visit=excluded.last_visit,welcome_day=excluded.welcome_day`)
      .run(user,day,welcome ? day : null);
    return welcome;
  });
}

export function answerWelcome(fresh, day = localDay()) {
  return transaction(conn => {
    const changed = conn.prepare("UPDATE preferences SET welcome_day=NULL WHERE user_id=? AND welcome_day=?")
      .run(user,day).changes;
    if (changed && fresh) {
      const plan = readPlan(day);
      plan.picks = [];
      savePlan(conn,plan);
    }
  });
}
