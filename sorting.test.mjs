import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Isolate the app database and replace the Next.js server boundary marker.
process.chdir(mkdtempSync(join(tmpdir(), "cognitive-test-")));
registerHooks({ resolve(name, context, next) {
  return name === "server-only" ? { url: "data:text/javascript,", shortCircuit: true } : next(name, context);
}});
delete process.env.COGNITIVE_DEMO;
const db = await import("./lib/dumps.js");
const { sortBrain, sortsLeft } = await import("./lib/ai.js");
const env = process.env;
Object.assign(env, { AI_PROVIDER: "", AI_MODEL: "fake", OLLAMA_BASE_URL: "http://localhost:11434",
  OPENAI_MODEL: "fake", OPENAI_API_KEY: "fake", OPENAI_DAILY_CALL_LIMIT: "2" });
const requests = [];
let reply;
global.fetch = async (url, options) => {
  requests.push({ url: String(url), ...JSON.parse(options.body) });
  if (!reply) throw Error("offline");
  if (reply instanceof Error) throw reply;
  if (reply instanceof Response) return reply;
  const message = { content: JSON.stringify(requests.at(-1).stream ? { items: reply.dumps[0].items } : reply) };
  if (requests.at(-1).stream) {
    return new Response([message.content.slice(0, 8), message.content.slice(8)]
      .map((content, i) => JSON.stringify({ message: { content }, done: i === 1 })).join("\n"));
  }
  return Response.json({ message, choices: [{ message }] });
};

test("no fallback, validate whole batch, preserve raw text and persist edits", async () => {
  const raw = "  Call Pat tomorrow.\nNew blog idea  ";
  const {id} = db.saveDump(raw);
  for (env.AI_PROVIDER of ["", "unknown"]) assert.ok((await sortBrain()).error);
  assert.equal(requests.length, 0);
  env.AI_PROVIDER = "ollama";
  assert.equal(sortsLeft(), null);
  assert.ok((await sortBrain()).error);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "http://localhost:11434/api/chat");
  assert.equal(requests[0].stream, true);
  assert.equal(requests[0].model, "fake");
  reply = new DOMException("deadline", "TimeoutError");
  assert.match((await sortBrain()).error, /too long/);
  reply = new Response("", { status: 500 });
  assert.match((await sortBrain()).error, /500/);
  reply = Response.json({ done: false, message: { content: "{}" } });
  assert.match((await sortBrain()).error, /incomplete/);
  assert.equal(db.pending()[0].text, raw);
  reply = null;
  for (const suffix of ["/v1", "/v1/", "/api", "/api/chat"]) {
    env.OLLAMA_BASE_URL = "http://localhost:11434" + suffix;
    const before = requests.length;
    assert.ok((await sortBrain()).error);
    assert.equal(requests.length, before + 1);
    assert.equal(requests.at(-1).url, "http://localhost:11434/api/chat");
  }
  const task = { text: "Call Pat tomorrow", area: "Career", type: "task", minutes: 5,
    deadline: "tomorrow", first_step: "Find number", smaller: "Send a text" };
  const idea = { text: "New blog idea", area: "Business", type: "idea" };
  reply = Response.json({done:true, done_reason:"length", message:{content:JSON.stringify({items:[task]})}});
  assert.match((await sortBrain()).error, /incomplete/);
  for (const items of [[], [null, {}, {text:1}, {...idea, text:"  "}]]) {
    reply = { dumps: [{items}] };
    assert.ok((await sortBrain()).error);
    assert.equal(db.thoughts().length, 0);
    assert.equal(db.pending()[0].text, raw);
  }
  reply = { dumps: [{id, items: [{...task, text:"Phone Pat tomorrow"}, {...idea, text:"Blog idea"}]}] };
  assert.ok((await sortBrain()).message);
  assert.ok(db.thoughts().some(item => item.text === "Phone Pat tomorrow"));
  assert.equal(db.originals()[0].text, raw);
  assert.equal(db.originals()[0].status, "needs_review");
  assert.equal(db.recentDumps().length,0);
  assert.equal(db.thoughts().length, 2);
  const count = requests.length;
  db.changeLabel(db.thoughts()[0].id, "area", "Research");
  assert.equal(db.thoughts()[0].area, "Research");
  await sortBrain();
  assert.equal(requests.length, count);
  assert.throws(() => db.storeBatch(reply.dumps));
  assert.equal(db.thoughts().length, 2);
});

test("review saves usable items and undo affects only this dump without AI", async () => {
  const previous = db.thoughts();
  const source = db.saveDump("Fix bycicle. Also call home. Make a plan.");
  reply = { dumps: [{ items: [{text:"  "}, {text:"Repair bicycle", area:"unknown", type:"task"},
    {text:"Make plan", area:"Career", type:"unknown"}] }] };
  assert.equal((await sortBrain()).message, "Sorted! Take a quick look in case I missed something.");
  const calls = requests.length;
  const current = () => db.thoughts().filter(item => item.dump_id === source.id);
  const [plan, bike] = current();
  assert.equal(current().length, 2);
  assert.deepEqual([bike.area, bike.type, bike.check_this], ["Adulting","task",1]);
  assert.deepEqual([plan.area, plan.type, plan.check_this], ["Career","idea",1]);
  assert.equal(db.revise("add", source.id, null, "   "), false);
  assert.ok(db.revise("add", source.id, null, "Call home"));
  assert.ok(db.revise("edit", source.id, plan.id, "Make a plan"));
  assert.equal(current().find(i => i.id === plan.id).text, "Make a plan");
  assert.equal(db.revise("delete", source.id, previous[0].id), false);
  assert.ok(db.revise("delete", source.id, bike.id));
  assert.equal(current().length, 2);
  assert.ok(db.revise("undo", source.id));
  assert.equal(db.revise("add", source.id, null, "No"), false);
  assert.deepEqual(db.thoughts().filter(item => item.dump_id !== source.id), previous);
  assert.equal(current().length,0);
  assert.ok(!db.areaRows("Adulting").some(item => item.text === "Call home"));
  assert.equal(db.oldestPending().text, source.text);
  assert.equal(requests.length, calls);
  reply = {dumps:[{items:[{text:"Repair bicycle",area:"Adulting",type:"idea"}]}]};
  assert.match((await sortBrain()).message, /quick look/);
  assert.equal(current().length, 2);
  assert.ok(current().some(item => item.text === "Call home"));
});

test("Ollama keeps only deadlines supported by the matching passage", async () => {
  db.saveDump("Call Pat tomorrow. Water the garden.");
  const task = {area:"Adulting", type:"task", minutes:5, first_step:"Start",
    smaller:"Do a little", deadline:"tomorrow"};
  reply = {dumps:[{items:[{...task,text:"Call Pat tomorrow"}, {...task,text:"Water garden"}]}]};
  assert.ok((await sortBrain()).message);
  assert.equal(db.thoughts()[0].deadline, null);
  assert.equal(db.thoughts()[1].deadline, "tomorrow");
});

test("local cancellation, bad JSON, model errors and oldest first", async () => {
  const first = db.saveDump("First idea");
  const second = db.saveDump("Second idea");
  const controller = new AbortController();
  const fake = global.fetch;
  global.fetch = async (_, options) => {
    controller.abort();
    options.signal.throwIfAborted();
  };
  try {
    assert.match((await sortBrain(controller.signal)).error, /canceled/);
  } finally {
    global.fetch = fake;
  }
  reply = Response.json({ error: "model fake not found" }, {status:404});
  assert.match((await sortBrain()).error, /find the model/);
  reply = Response.json({ done:true, message:{content:"{"} });
  assert.match((await sortBrain()).error, /invalid JSON/);
  assert.equal(db.pendingCount(), 2);
  for (const row of [first, second]) {
    const before = requests.length;
    reply = { dumps:[{items:[{text:row.text, area:"Career", type:"idea"}]}] };
    assert.ok((await sortBrain()).message);
    assert.equal(requests.length, before + 1);
    assert.equal(requests.at(-1).messages[1].content, row.text);
    assert.equal(db.pendingCount(), row === first ? 1 : 0);
  }
});

test("Ollama schema accepts resources and separates personal skill from AI skill", async () => {
  const items = ["prompt","AI skill","tool","agent","skill"].map(type =>
    ({type, text:"Sample " + type, area:type === "skill" ? "Career" : "AI"}));
  const dump = db.saveDump(items.map(item => item.text).join(". "));
  reply = {dumps:[{items}]};
  const before = requests.length;
  assert.deepEqual((await sortBrain()).sortedIds, [dump.id]);
  assert.equal(requests.length, before + 1);
  const request = requests.at(-1);
  const properties = request.format.properties.items.items.anyOf[0].properties;
  assert.ok(properties.area.enum.includes("AI"));
  for (const item of items) assert.ok(properties.type.enum.includes(item.type));
  assert.match(request.messages[0].content, /CyberGradChronicles/);
  assert.ok(db.acceptDump(dump.id));
  assert.equal(db.areaRows("AI").length,4);
  assert.equal(db.areaRows("Career")[0].type,"skill");
});

test("replay the mixed local response with conflicting model labels", async () => {
  const dump = db.saveDump("My reusable AI prompt: summarize meeting notes in three bullets. Prepare for my AI developer job interview on Friday. Write a CyberGradChronicles blog post about AI tools.");
  reply = { dumps: [{items:[
    {text:"Business: Reusable AI prompt (prompt = summarize meeting notes in three bullets); AI skill = None; tool = None; agent = None",area:"Business",type:"AI skill"},
    {text:"Career: Prepare for AI developer job interview on Friday",area:"Career",type:"task"},
    {text:"Portfolio: Write a CyberGradChronicles blog post about AI tools",area:"Portfolio",type:"task"}
  ]}] };
  assert.deepEqual((await sortBrain()).sortedIds,[dump.id]);
  const rows = db.thoughts().filter(row => row.dump_id === dump.id).reverse();
  assert.deepEqual(rows.map(row => [row.area,row.type]), [["AI","prompt"],["Career","task"],["Business","task"]]);
  assert.equal(rows[0].resource_text,"summarize meeting notes in three bullets.");
  assert.equal(rows[1].deadline, "Friday");
  assert.equal(rows[2].text, "Write a CyberGradChronicles blog post about AI tools");
});

test("OpenAI attempts persist, enforce limit and roll over at Chicago midnight", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-07-02T04:59:59Z") });
  env.AI_PROVIDER = "openai";
  for (const [value, expected] of [["bad",15],["0",15],["50",20],["2",2]]) {
    env.OPENAI_DAILY_CALL_LIMIT = value;
    assert.equal(sortsLeft(), expected);
  }
  const row = db.saveDump("Write a note");
  db.saveDump("x".repeat(3100));
  const count = requests.length;
  reply = null;
  assert.ok((await sortBrain()).error);
  assert.equal(sortsLeft(), 1);
  const reopened = await import("./lib/dumps.js?restart");
  assert.equal(reopened.usage("2026-07-01"), 1);
  assert.deepEqual(JSON.parse(requests.at(-1).messages[1].content), [{id: row.id, text: row.text}]);
  assert.match(requests.at(-1).messages[0].content, /2026-07-01, America\/Chicago/);
  await sortBrain();
  assert.equal(sortsLeft(), 0);
  assert.match((await sortBrain()).error, /limit/);
  assert.equal(requests.length, count + 2);
  t.mock.timers.tick(1000);
  assert.equal(sortsLeft(), 2);
  reply = { dumps: [{id: row.id, items:[{text: row.text, area:"Career", type:"idea"}]}] };
  assert.ok((await sortBrain()).message);
  assert.equal(sortsLeft(), 1);
  assert.equal(db.hasPending(), true);
  assert.equal(db.pending().length, 0);
  assert.match((await sortBrain()).error, /too long/);
  assert.equal(sortsLeft(), 1);
  const next = db.saveDump("Another idea");
  assert.equal(db.pending()[0].id, next.id);
});

test("area summaries, dates, finished toggle and type restrictions", async () => {
  const { visibleRows, summary, dueLabel } = await import("./lib/overview.js");
  const { directory, areaName } = await import("./lib/labels.js");
  assert.equal(areaName("Business"), "CyberGradChronicles");
  assert.equal(new Set(directory.map(area => area.href)).size, 7);
  const area = "Dream Sheet";
  const {id} = db.saveDump("Future plans");
  db.storeBatch([{id, items: [
    {area, type:"goal", text:"Explore", deadline:"2032-05-08"},
    {area, type:"task", text:"Pack", deadline:"2032-05-01"},
    {area, type:"win", text:"Arrived"}
  ]}]);
  assert.ok(db.acceptDump(id));
  const rows = db.areaRows(area);
  const task = rows.find(row => row.type === "task");
  assert.equal(summary(rows).tasks, 1);
  assert.equal(summary(rows).goals, 1);
  assert.equal(summary(rows).next.id, task.id);
  assert.equal(dueLabel({captured:"2026-12-18T02:00:00Z",deadline:"tomorrow"}),"Dec 18, 2026");
  assert.equal(db.setDone(rows.find(row => row.type === "win").id, area, true), true);
  assert.equal(db.setDone(task.id, "Career", true), false);
  assert.ok(db.setDone(task.id, area, true));
  const updated = db.areaRows(area);
  assert.equal(visibleRows(updated, "task", false, "deadline").length, 0);
  assert.equal(visibleRows(updated, "", true, "deadline")[0].id, task.id);
  assert.equal(summary(updated).tasks, 0);
  assert.equal(summary(updated).next.type, "goal");
  assert.ok(db.setDone(task.id, area, false));
});

test("standalone items survive undo, move across areas, update and delete without a dump", async () => {
  const calls = requests.length;
  const dumps = db.recentDumps();
  const fields = { text:"Replace bike light", area:"Adulting", type:"task" };
  for (const invalid of [{text:" "}, {type:"misc"}, {area:"Unknown"}, {link:"javascript:bad()"}]) {
    assert.ok(db.saveItem(null, {...fields, ...invalid}).error);
  }
  const { id } = db.saveItem(null, fields);
  assert.ok(id);
  assert.equal(db.areaRows("Adulting").find(row => row.id === id).text, fields.text);
  assert.deepEqual(db.recentDumps(), dumps);
  assert.ok(!db.thoughts().some(row => row.id === id));
  assert.ok(db.setDone(id, fields.area, true));
  const updated = {...fields, area:"Business", type:"idea", notes:"Bring a spare", text:"Bike light idea",
    deadline:"2031-01-07", link:"example.org/light"};
  assert.equal(db.saveItem(id, updated).id, id);
  assert.ok(!db.areaRows("Adulting").some(row => row.id === id));
  const reopened = await import("./lib/dumps.js?stageB");
  const row = reopened.areaRows("Business").find(row => row.id === id);
  assert.equal(row.notes, updated.notes);
  assert.equal(row.deadline, updated.deadline);
  assert.equal(row.link,"https://example.org/light");
  assert.equal(row.done, 1);
  assert.equal(row.type, "idea");
  const source = db.saveDump("Write a note");
  db.storeBatch([{id: source.id, items:[fields]}]);
  assert.ok(db.revise("undo", source.id));
  assert.ok(db.areaRows().some(entry => entry.id === id));
  assert.ok(db.deleteItem(id));
  assert.equal(db.deleteItem(id), false);
  assert.ok(!db.areaRows().some(entry => entry.id === id));
  assert.equal(requests.length, calls);
});

test("AI resources preserve formatting, work across areas and keep personal skills distinct", async () => {
  const { directory, typesFor, resourceTypes } = await import("./lib/labels.js");
  assert.equal(directory[directory.findIndex(area => area.key === "Business") + 1].key, "AI");
  assert.deepEqual(typesFor("AI").slice(0,4), ["prompt","AI skill","tool","agent"]);
  assert.equal(typesFor("Career")[0], "task");
  const before = requests.length;
  const exact = "  # Review\n\n\t- First  \n    - Second\n\n";
  for (const {key} of directory) {
    assert.ok(resourceTypes.every(type => typesFor(key).includes(type)));
    assert.ok(typesFor(key).includes("skill"));
  }
  for (const type of resourceTypes) {
    const fields = {area:"AI", text:"Sample " + type, type};
    const {id} = db.saveItem(null, fields);
    assert.ok(id);
    const details = type === "tool" || type === "agent" ?
      {usage_status:"want to try", link:"example.org"} : {resource_text:exact};
    if (type !== "tool") details.target_model = "Example model";
    assert.equal(db.saveItem(id, {...fields, ...details, area:"Business"}).id,id);
    const row = db.areaRows("Business").find(entry => entry.id === id);
    assert.equal(row.resource_text, details.resource_text ?? null);
    assert.equal(row.target_model, details.target_model ?? null);
    assert.equal(row.usage_status, details.usage_status ?? null);
    assert.equal(row.link, details.link ? "https://example.org" : null);
    assert.ok(db.saveItem(id, {...fields,usage_status:"unknown"}).error);
  }
  assert.equal(requests.length,before);
});

test("goal hierarchy, progress, completion confirmation, ordering and limits", async () => {
  const { hierarchy, childRows, summary } = await import("./lib/overview.js");
  const area = "Adulting";
  const make = (text, type = "task") => db.saveItem(null,{text,type,area}).id;
  const rows = () => db.areaRows(area);
  const kids = id => childRows(rows(),id);
  const row = id => rows().find(entry => entry.id === id);
  const goal = make("Plant a garden","goal");
  const task = make("Prepare soil");
  const other = make("Buy seeds");
  assert.ok(db.arrange(task,"add","Dig"));
  const step = kids(task)[0].id;
  assert.equal(db.arrange(step,"add","Not allowed"),false);
  assert.equal(db.arrange(step,"attach",task),false);
  assert.ok(db.arrange(goal,"attach",task));
  assert.equal(db.arrange(goal,"attach",task),false);
  assert.equal(db.arrange(task,"attach",goal),false);
  assert.equal(db.arrange(goal,"attach",goal),false);
  assert.equal(db.arrange(task,"attach",task),false);
  assert.equal(db.arrange(goal,"attach",make("Idea","idea")),false);
  assert.equal(db.arrange(goal,"attach",db.saveItem(null,{area:"Business",type:"task",text:"Elsewhere"}).id),false);
  assert.ok(db.arrange(goal,"attach",other));
  assert.ok(db.arrange(goal,"up",other));
  assert.deepEqual(kids(goal).map(item => item.id),[other,task]);
  assert.ok(db.arrange(goal,"down",other));
  assert.ok(db.arrange(task,"add","Water"));
  const second = kids(task)[1].id;
  assert.ok(db.arrange(task,"up",second));
  assert.equal(kids(task)[0].id,second);
  assert.equal(db.arrange(second,"add","Fourth level"),false);
  assert.equal(db.changeLabel(task,"area","Business"),false);
  assert.ok(db.saveItem(task,{text:"Prepare soil",area,type:"idea"}).error);
  assert.equal(db.setDone(goal,area,true,true),false);
  assert.equal(db.setDone(task,area,true),false);
  assert.ok(db.setDone(other,area,true));
  assert.equal(db.readyGoal(other),null);
  assert.ok(db.setDone(step,area,true));
  const tree = collapsed => hierarchy(rows(),"goal",false,"newest",collapsed);
  assert.deepEqual(tree([]).filter(item => [goal,task,second].includes(item.id)).map(item=>item.depth),[0,1,2]);
  assert.equal(tree([]).find(item=>item.id===task).completed,1);
  assert.equal(tree([]).find(item=>item.id===goal).completed,1);
  assert.ok(!tree([goal]).some(item => item.id === task));
  assert.equal(summary([row(task),row(second)]).tasks,1);
  assert.ok(db.setDone(second,area,true));
  assert.equal(row(task).done,1);
  assert.equal(db.readyGoal(second),goal);
  assert.equal(row(goal).done,0);
  assert.equal(db.setDone(goal,area,true),false);
  assert.ok(db.setDone(goal,area,true,true));
  assert.equal(row(goal).done,1);
  assert.ok(db.setDone(step,area,false));
  assert.equal(row(task).done,0);
  assert.equal(row(goal).done,0);
  assert.ok(db.arrange(goal,"detach",other));
  assert.equal(row(other).parent_id,null);
  assert.equal(db.deleteItem(goal),false);
  assert.ok(db.deleteItem(goal,"keep"));
  assert.equal(row(task).parent_id,null);
  assert.equal(row(step).parent_id,task);
  assert.ok(db.deleteItem(task,"all"));
  assert.equal(row(step),undefined);
  assert.equal(row(second),undefined);
  assert.ok(row(other));
});

test("undo sort preserves manual branches and nested deletion is scoped", () => {
  const source = db.saveDump("Study for a test");
  const area = "Career";
  db.storeBatch([{id:source.id,items:[{text:source.text,area,type:"goal"}]}]);
  const id = db.thoughts().find(item=>item.dump_id===source.id).id;
  assert.ok(db.acceptDump(source.id));
  assert.ok(db.arrange(id,"add","Read"));
  const task = db.areaRows(area).find(row=>row.parent_id===id).id;
  assert.ok(db.arrange(task,"add","Open book"));
  assert.ok(db.sendBack(source.id));
  assert.ok(!db.areaRows(area).some(row => row.id === task || row.parent_id === task));
  assert.equal(db.revise("delete",source.id,id),false);
  assert.ok(db.revise("undo",source.id));
  assert.equal(db.areaRows(area).find(row=>row.id===task).parent_id,null);
  assert.ok(db.areaRows(area).some(row=>row.parent_id===task));
  const goal = db.saveItem(null,{area,type:"goal",text:"Reattach"}).id;
  assert.ok(db.arrange(goal,"attach",task));
  assert.ok(db.deleteItem(goal,"all"));
  assert.ok(!db.areaRows(area).some(row=>row.id===task || row.parent_id===task));
  assert.ok(db.recentDumps().some(row=>row.id===source.id && row.status==="unsorted"));
});

test("accept is atomic, repeat-safe and preserves edits and steps through a review round trip", () => {
  const calls = requests.length;
  const before = db.reviewCount();
  const source = db.saveDump("Make an origami crane.");
  db.storeBatch([{id:source.id, items:[{text:"Origami",area:"Portfolio",type:"goal"}]}]);
  const linked = () => db.thoughts().filter(row => row.dump_id === source.id);
  const id = linked()[0].id;
  assert.equal(db.reviewCount(),before + 1);
  assert.ok(db.revise("edit",source.id,id,"Fold a crane"));
  assert.ok(db.revise("add",source.id,null,"Buy paper"));
  assert.ok(!db.areaRows().some(row => row.id===id || row.text==="Buy paper"));
  assert.ok(!db.archive().some(row => row.id === source.id));
  assert.throws(() => db.acceptDump(source.id, () => { throw Error("test read failed"); }));
  assert.equal(linked().length,2);
  assert.equal(db.reviewCount(),before + 1);
  assert.equal(db.acceptDump(source.id).count,2);
  assert.equal(db.acceptDump(source.id),null);
  assert.equal(db.reviewCount(),before);
  assert.equal(db.revise("undo",source.id),false);
  assert.equal(db.changeLabel(id,"type","idea"),false);
  assert.equal(db.revise("edit",source.id,id,"stale edit"),false);
  assert.equal(linked().length,0);
  assert.ok(!db.recentDumps().some(row => row.id===source.id));
  const archived = db.archive().find(row => row.id === source.id);
  assert.equal(archived.text, source.text);
  assert.equal(archived.items.length,2);
  assert.equal(archived.items[0].text,"Fold a crane");
  assert.ok(db.arrange(id,"add","Crease paper"));
  const child = db.areaRows().find(row => row.parent_id === id);
  assert.ok(db.arrange(child.id,"add","Find a ruler"));
  const visible = db.areaRows();
  assert.ok(db.sendBack(source.id));
  assert.equal(db.sendBack(source.id),false);
  assert.ok(!db.archive().some(row => row.id === source.id));
  assert.ok(!db.areaRows().some(row => row.id===id || row.id===child.id || row.parent_id===child.id));
  assert.equal(linked().find(item => item.id===id).text,"Fold a crane");
  assert.ok(db.acceptDump(source.id));
  assert.deepEqual(db.areaRows(),visible);
  assert.equal(requests.length,calls);
});

test("legacy sorted dumps migrate once while unsorted text stays intact", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const old = db.saveDump("A legacy example");
  const waiting = db.saveDump("Still waiting");
  db.storeBatch([{id:old.id,items:[{text:"Legacy task",area:"Career",type:"task"}]}]);
  const conn = new DatabaseSync("data/cognitive-os.db");
  conn.prepare("UPDATE dumps SET status='sorted' WHERE user_id=? AND id=?").run("local-user",old.id);
  conn.close();
  const migrated = await import("./lib/dumps.js?migrateReview");
  assert.equal(migrated.archive()[0].id,old.id);
  assert.ok(migrated.areaRows("Career").some(row=>row.text==="Legacy task"));
  assert.equal(migrated.recentDumps()[0].text,waiting.text);
  assert.ok(migrated.sendBack(old.id));
  const reopened = await import("./lib/dumps.js?afterMigration");
  assert.ok(reopened.originals().some(row=>row.id===old.id));
  assert.ok(!reopened.areaRows("Career").some(row=>row.text==="Legacy task"));
});

test("relabeling in review needs explicit permission to detach linked steps", () => {
  const source = db.saveDump("Plan a trip");
  db.storeBatch([{id:source.id,items:[{text:"Plan a trip",area:"Adulting",type:"goal"}]}]);
  const goal = db.thoughts().find(item => item.dump_id === source.id);
  db.acceptDump(source.id);
  assert.ok(db.arrange(goal.id,"add","Pack a bag"));
  const task = db.areaRows().find(item => item.parent_id === goal.id);
  assert.equal(db.changeLabel(goal.id,"area","Research",true),false);
  assert.ok(db.sendBack(source.id));
  assert.equal(db.changeLabel(goal.id,"area","Research"),false);
  assert.equal(db.thoughts().find(item=>item.id===goal.id).has_children,1);
  assert.ok(db.changeLabel(goal.id,"area","Research",true));
  assert.equal(db.areaRows().find(item=>item.id===task.id).parent_id,null);
  assert.ok(db.acceptDump(source.id));
  assert.ok(db.areaRows("Research").some(item=>item.id===goal.id));
});

test("optional local moods survive sorting, undo and acceptance", async () => {
  const { chicagoTime, ranked } = await import("./lib/moods.js");
  assert.equal(chicagoTime(new Date("2026-07-01T04:30:00Z")), "2026-06-30T23:30:00");
  assert.equal(chicagoTime(new Date("2026-01-01T05:30:00Z")), "2025-12-31T23:30:00");
  const before = db.exportData();
  for (const invalid of [["happy","meh","sad"], ["calm","calm"], ["happy","unknown"]])
    assert.throws(() => db.saveDump("Rollback",invalid));
  assert.deepEqual(db.exportData(),before);
  db.saveDump("",["tired"]);
  assert.equal(db.exportData().dumps.length,before.dumps.length);
  const solo = db.moodHistory()[0];
  assert.equal(solo.dump_id,null);
  db.writeMood("happy","2020-02-29T08:00",solo.id);
  db.writeMood("sad","2020-02-29T09:00");
  const past = () => db.moodHistory().filter(row => row.logged_at.startsWith("2020-02-29"));
  assert.equal(ranked(past())[0][0],"sad");
  db.writeMood("happy","2020-02-29T07:00");
  assert.equal(ranked(past())[0][0],"happy");
  db.deleteMood(solo.id);
  assert.equal(past().length,2);
  assert.throws(() => db.writeMood("meh","2020-02-30T02:00"));
  const {id} = db.saveDump("Make paper boats",["calm","proud"]);
  const history = db.moodHistory();
  assert.equal(history.filter(row => row.dump_id===id && row.text==="Make paper boats").length,2);
  for (const row of [...db.pending(),db.oldestPending()]) assert.deepEqual(Object.keys(row),["id","text"]);
  const group = [{id,items:[{text:"Make paper boats",area:"Adulting",type:"task"}]}];
  db.storeBatch(group);
  db.revise("undo",id);
  assert.deepEqual(db.moodHistory(),history);
  db.storeBatch(group);
  db.acceptDump(id);
  assert.deepEqual(db.moodHistory(),history);
  db.deleteMood(history[0].id);
  assert.ok(db.exportData().dumps.some(row => row.id===id));
});

test("verified backups, full restore and local JSON export", async () => {
  const { copyFileSync, readdirSync, writeFileSync, mkdirSync } = await import("node:fs");
  const { DatabaseSync } = await import("node:sqlite");
  delete env.BACKUP_DIR;
  assert.equal(db.lastBackup(), null);
  db.saveDump("  Preserve this\nexactly  ");
  db.saveItem(null, { text: "Standalone", type: "task", area: "Business" });
  const original = new DatabaseSync("data/cognitive-os.db");
  original.exec("INSERT INTO dumps(user_id,text,status,created_at) VALUES ('other','private','unsorted','now')");
  const data = db.exportData();
  assert.equal(data.dumps.at(-1).text, "  Preserve this\nexactly  ");
  assert.equal(data.items.at(-1).text, "Standalone");
  const first = await db.backupData();
  assert.equal(first.dumps, data.dumps.length + 1);
  assert.equal(first.items, data.items.length);
  assert.equal(first.moods, data.moods.length);
  for (const table of ["dumps", "items", "moods"]) {
    const rows = original.prepare("SELECT * FROM " + table + " WHERE user_id='local-user' ORDER BY id").all();
    assert.deepEqual(data[table], rows);
  }
  assert.equal(db.lastBackup(), first.date);
  const file = join("backups", readdirSync("backups")[0]);
  mkdirSync("restore/data", {recursive:true});
  copyFileSync(file, "restore/data/cognitive-os.db");
  const restored = new DatabaseSync("restore/data/cognitive-os.db");
  for (const table of ["dumps", "items", "moods", "sort_usage"]) {
    const sql = "SELECT * FROM " + table + " ORDER BY rowid";
    assert.deepEqual(restored.prepare(sql).all(), original.prepare(sql).all());
  }
  restored.close();
  original.close();
  db.saveDump("Later");
  const second = await db.backupData();
  assert.equal(second.dumps, first.dumps + 1);
  assert.equal(readdirSync("backups").length, 2);
  assert.equal(db.lastBackup(), second.date);
  env.BACKUP_DIR = "custom";
  assert.equal(db.lastBackup(), null);
  assert.equal((await db.backupData()).date, db.lastBackup());
  writeFileSync("custom/incomplete.db.partial", "");
  env.BACKUP_DIR = "custom/incomplete.db.partial";
  await assert.rejects(db.backupData());
  delete env.BACKUP_DIR;
  assert.equal(db.lastBackup(), second.date);
});

test("legacy completed tasks and goals survive upgrade without invented completion dates", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { mkdirSync } = await import("node:fs");
  mkdirSync("data/mood-demo",{recursive:true});
  const old = new DatabaseSync("data/mood-demo/cognitive-os.db");
  old.exec(`CREATE TABLE items(id INTEGER PRIMARY KEY,user_id TEXT,dump_id INTEGER,text TEXT,
    area TEXT,type TEXT,done INTEGER,usage_status TEXT,deadline TEXT,minutes INTEGER,first_step TEXT,smaller TEXT);
    INSERT INTO items(user_id,text,area,type,done,usage_status) VALUES
    ('local-user','A','Career','task',1,NULL),('local-user','B','Career','goal',1,NULL),
    ('local-user','C','Career','tool',0,'stopped'),('local-user','D','Career','agent',0,'using')`);
  old.close();
  env.COGNITIVE_DEMO="1";
  try {
    const upgraded = await import("./lib/dumps.js?legacyStatus");
    const rows = upgraded.exportData().items;
    assert.deepEqual(rows.map(row => row.status),["done","done","archived","active"]);
    assert.equal(rows[0].status_changed_at,null);
    assert.ok(upgraded.changeStatus(rows[0].id,"Career","active"));
    const again = await import("./lib/dumps.js?secondUpgrade");
    assert.equal(again.exportData().items[0].status,"active");
  } finally { delete env.COGNITIVE_DEMO; }
});

test("every type can finish, archive and restore, with explicit Wins and optional reflection", async () => {
  const { types } = await import("./lib/labels.js");
  const { archiveGroups } = await import("./lib/status.js");
  const area = "Research";
  const row = id => db.areaRows(area).find(r => r.id===id);
  const wins = () => db.areaRows(area).filter(r => r.type==="win").length;
  const calls = requests.length;
  for (const type of types) {
    const {id} = db.saveItem(null,{area,type,text:"Test "+type});
    const before = wins();
    assert.equal(row(id).status,"active");
    assert.ok(db.changeStatus(id,area,"done",{confirmed:true}));
    assert.equal(wins(),before);
    assert.equal(row(id).status,"done");
    assert.ok(Date.parse(row(id).status_changed_at));
    assert.ok(db.changeStatus(id,area,"active"));
    assert.ok(db.changeStatus(id,area,"archived"));
    assert.equal(row(id).done,0);
    assert.ok(db.changeStatus(id,area,"active"));
    assert.equal(row(id).status,"active");
  }
  const {id} = db.saveItem(null,{area,type:"research",text:"Study"});
  const before = wins();
  assert.equal(db.changeStatus(id,area,"done",{reflection:"a\nb"}),false);
  assert.ok(db.changeStatus(id,area,"done",{reflection:"Paper folds",win:true}));
  assert.equal(db.changeStatus(id,area,"done",{win:true}),false);
  assert.equal(wins(),before+1);
  const groups = archiveGroups(db.areaRows(),area,"research","FOLDS");
  assert.equal(groups[0][1][0].id,id);
  const exported = db.exportData().items.find(r => r.id===id);
  assert.equal(exported.status,"done");
  assert.equal(exported.reflection,"Paper folds");
  assert.equal(requests.length,calls);
});

test("usage changes, archived parents, progress and mixed-status search", async () => {
  const {hierarchy,summary} = await import("./lib/overview.js");
  const area = "Career";
  const read = id => db.areaRows(area).find(r => r.id===id);
  for (const type of ["agent","tool"]) {
    const fields = {area,type,text:"Tester",usage_status:"using"};
    const {id} = db.saveItem(null,fields);
    db.saveItem(id,{...fields,usage_status:"stopped"});
    assert.equal(read(id).status,"archived");
    db.saveItem(id,fields);
    assert.equal(read(id).status,"active");
    db.changeStatus(id,area,"archived");
    assert.equal(read(id).usage_status,"stopped");
    db.changeStatus(id,area,"active");
    assert.notEqual(read(id).usage_status,"stopped");
  }
  const {id} = db.saveItem(null,{area,type:"goal",text:"Boat"});
  db.arrange(id,"add","Fold paper");
  db.arrange(id,"add","Float boat");
  const rows = () => db.areaRows(area).filter(r => r.id===id || r.parent_id===id);
  const [a,b] = rows().filter(r => r.parent_id===id);
  db.changeStatus(a.id,area,"done");
  assert.equal(db.changeStatus(id,area,"archived"),false);
  assert.ok(db.changeStatus(id,area,"archived",{cascade:false}));
  const view = (status,q="") => hierarchy(rows(),"",status,"newest",[],q);
  assert.equal(view("active")[0].id,b.id);
  assert.equal(view("archived")[0].completed,1);
  assert.equal(view("all",a.text)[0].status,"done");
  assert.equal(summary(rows()).goals,0);
  db.changeStatus(id,area,"active");
  db.changeStatus(id,area,"archived",{cascade:true});
  assert.equal(read(a.id).status,"done");
  assert.equal(read(b.id).status,"archived");
  assert.equal(view("archived")[0].completed,1);
  db.changeStatus(b.id,area,"active");
  assert.equal(read(id).status,"archived");
});

test("Archive groups months in Chicago, newest first, with undated history last", async () => {
  const { archiveGroups } = await import("./lib/status.js");
  const rows = [null,"2026-03-01T04:00:00Z","2026-03-02T12:00:00Z","2026-03-03T00:00:00Z"]
    .map((status_changed_at,id) => ({id,text:"A",status:"done",status_changed_at}));
  const groups = archiveGroups(rows,"","","");
  assert.deepEqual(groups.map(([month]) => month),["March 2026","February 2026","Date unknown"]);
  assert.deepEqual(groups[0][1].map(r => r.id),[3,2]);
});

test("Search finds original dumps and finished steps without mood fields", async () => {
  const { searchLibrary } = await import("./lib/status.js");
  const rows = [{id:1,type:"task",text:"Make a boat"},
    {id:2,parent_id:1,type:"task",text:"Fold paper",status:"done"},
    {id:3,text:"Sketch",notes:"paper",status:"archived"}];
  const dumps = ["unsorted","accepted","needs_review"].map((status,id) =>
    ({status,id,text:"Paper boat",created_at:"2026-01-01"}));
  const result = searchLibrary(rows,dumps," PAPER ");
  assert.equal(result.dumps.length,3);
  assert.deepEqual(result.items.map(row => row.status),["done","archived"]);
  assert.equal(result.items[0].isStep,true);
  assert.equal(searchLibrary(rows,dumps," ").items.length,0);
  assert.equal(searchLibrary(rows,[{text:"Boat",mood:"calm"}],"calm").dumps.length,0);
});

test("Calendar draft uses only title and the one-day date range", async () => {
  const { calendarDraft } = await import("./lib/overview.js");
  const row = {text:"Paper & ink", notes:"private", captured:"2026-12-31T17:00:00Z",deadline:"today"};
  const url = new URL(calendarDraft(row));
  assert.equal(url.hostname,"calendar.google.com");
  assert.deepEqual(Object.fromEntries(url.searchParams),{
    action:"TEMPLATE",text:row.text,dates:"20261231/20270101"
  });
  assert.equal(calendarDraft({...row,deadline:"later"}),null);
});

test("Today chooses deadline, star, age, balanced areas and short extras", async () => {
  const { candidates,pickDay,presentation } = await import("./lib/planner.js");
  const day = "2026-12-17";
  const rows = [30,40,20,11,6,8,60,55].map((minutes,id) => ({
    id:id+1, type:"task",status:"active",area:["Career","Business"][id] || "Research",
    minutes, added:day, captured:day+"T18:00:00Z", text:"Fold paper", first_step:"Find paper",smaller:"Fold one corner"
  }));
  rows[2].starred = 1;
  rows[6].deadline = "2026-12-20";
  rows[7].deadline = "tomorrow";
  const pool = candidates(rows);
  const picks = pickDay(pool,day,"medium");
  assert.deepEqual(picks.map(p=>p.id),[8,1,2,5,6,4]);
  assert.deepEqual(picks.map(p=>p.tier),[1,2,2,3,3,3]);
  assert.equal(presentation(rows[7],"high",1).title,"Fold one corner");
  assert.equal(presentation(rows[7],"low",1).title,"Find paper");
  assert.deepEqual(pickDay(pool,day,"low"),[{id:8,tier:1}]);
  assert.equal(pickDay(pool.slice(0,6),day,"high")[0].id,3);
  assert.equal(pickDay(pool.slice(0,2),day,"high")[0].id,1);
  const future = {...rows[0],scheduled_for:"2026-12-20"};
  assert.equal(candidates([future],day).length,0);
  assert.equal(candidates([future],"2026-12-20").length,1);
  rows[0].parent_id = 8;
  rows[1].status = "archived";
  rows[2].type = "idea";
  assert.deepEqual(pickDay(candidates(rows),day,"low"),[{id:1,tier:1}]);
});

test("SQLite keeps daily picks, one reroll, swaps, skip choice and daily credit", async () => {
  const {localDay} = await import("./lib/planner.js");
  const day = localDay();
  const before = requests.length;
  const view = () => db.todayView();
  const act = (action,id,value) => db.changeDay(day,view().version,action,id,value);
  for (let i=0;i<8;i++) db.saveItem(null,{type:"task",area:"Career",text:"Boat "+i,
    minutes:"45",starred:"on",first_step:"Find a sheet",deadline:day});
  const moods = db.moodHistory().length;
  assert.equal(db.changeDay(day,0,"pick",null,"medium",["calm"]),null);
  assert.equal(db.moodHistory().length,moods+1);
  const first = view();
  assert.deepEqual(view(),first);
  assert.equal(first.picks.length,6);
  assert.equal(act("energy",null,"low"),null);
  assert.deepEqual(view().picks,[first.picks[0]]);
  assert.equal(act("energy",null,"high"),null);
  assert.equal(view().picks.length,6);
  assert.equal(view().picks[0].id,first.picks[0].id);
  assert.equal(view().rerolled,false);
  assert.equal(act("reroll"),null);
  assert.notEqual(first.picks[0].id,view().picks[0].id);
  assert.ok(act("reroll"));
  assert.ok(db.changeDay(day,0,"swap",first.picks[0].id));
  for (let i=0;i<8 && !view().prompts.length;i++) {
    assert.equal(act("swap",view().picks[0].id),null);
  }
  assert.equal(view().prompts.length,1);
  const prompt = view().prompts[0];
  assert.equal(act("shrink",prompt.id,"Pick a color"),null);
  assert.equal(view().prompts.length,0);
  const [one,two] = view().picks;
  assert.equal(act("smaller",one.id,"Pick up the paper"),null);
  assert.equal(view().picks[0].row.first_step,"Pick up the paper");
  assert.equal(act("today",one.id),null);
  assert.equal(view().picks[0].counted,true);
  assert.equal(db.areaRows().find(row=>row.id===one.id).status,"active");
  assert.equal(act("done",two.id),null);
  assert.equal(db.areaRows().find(row=>row.id===two.id).status,"done");
  assert.deepEqual(db.todayView("2099-01-01").picks,[]);
  assert.equal(requests.length,before);
});

test("Make it smaller contacts only Ollama once, including on failure", async () => {
  const {tinyStep} = await import("./lib/ai.js");
  const original = global.fetch;
  const calls = [];
  Object.assign(env,{AI_PROVIDER:"openai",AI_MODEL:"fake",OLLAMA_BASE_URL:"http://localhost:11434/v1"});
  try {
    global.fetch = async (url,options) => {
      calls.push([String(url),JSON.parse(options.body)]);
      if (calls.length>1) throw Error("offline");
      return Response.json({done:true,message:{content:JSON.stringify({step:"Find a sheet"})}});
    };
    assert.deepEqual(await tinyStep("Fold a boat"),{step:"Find a sheet"});
    assert.equal(calls.length,1);
    assert.equal(calls[0][0],"http://localhost:11434/api/chat");
    assert.deepEqual(calls[0][1].messages[1],{role:"user",content:"Fold a boat"});
    assert.ok((await tinyStep("Fold a boat")).error);
    assert.equal(calls.length,2);
  } finally { global.fetch = original; }
});

test("Wins use Chicago weeks, plain text, goal progress and optional rewards", async () => {
  const {weeklyWins,goalProgress,resumeBullet,offerReward} = await import("./lib/overview.js");
  const win = {type:"win",text:"Folded\na boat",added:"2026-12-13T06:00:00Z",status:"done"};
  assert.deepEqual(weeklyWins([win,{...win,added:"2026-12-13T05:59:59Z"}],new Date("2026-12-17T12:00Z")),[win]);
  assert.equal(resumeBullet(win),"• Folded a boat — Dec 13, 2026");
  const goal = {id:1,type:"goal",status:"active"};
  assert.deepEqual(goalProgress([goal]),[]);
  assert.equal(goalProgress([goal,{id:2,parent_id:1,status:"done"}])[0].finished,1);
  assert.equal(offerReward([],()=>0),null);
  assert.equal(offerReward(["Tea"],()=>0.9),null);
  assert.equal(offerReward(["Tea"],()=>0.1),"Tea");
});

test("A finish can become a win once and fresh start preserves data and reroll usage", async () => {
  const {localDay} = await import("./lib/planner.js");
  const day = localDay();
  const view = db.todayView();
  const pick = view.picks.find(p => p.counted);
  assert.ok(pick);
  const count = () => db.areaRows().filter(row => row.type === "win").length;
  const before = count();
  assert.equal(db.changeDay(day,view.version,"win",pick.id),null);
  assert.ok(db.changeDay(day,db.todayView().version,"win",pick.id));
  assert.equal(count(),before+1);
  const data = db.exportData();
  assert.deepEqual(db.saveRewards("Tea\n\n Walk \nTea"),["Tea","Walk"]);
  const ago = n => new Date(Date.parse(day)-86400000*n).toISOString().slice(0,10);
  assert.equal(db.recordVisit(ago(5)),false);
  assert.equal(db.recordVisit(ago(3)),false);
  assert.equal(db.recordVisit(day),true);
  assert.equal(db.recordVisit(day),true);
  db.answerWelcome(true);
  assert.equal(db.recordVisit(day),false);
  assert.deepEqual(db.todayView().picks,[]);
  assert.equal(db.todayView().rerolled,view.rerolled);
  assert.deepEqual(db.exportData(),data);
  assert.deepEqual(db.rewards(),["Tea","Walk"]);
});

test("SQLite restore preserves the full v2 planner alongside captures and steps", async () => {
  const {copyFileSync,readdirSync} = await import("node:fs");
  const {DatabaseSync} = await import("node:sqlite");
  const before = env.BACKUP_DIR;
  env.BACKUP_DIR = mkdtempSync(join(tmpdir(),"planner-backup-"));
  try {
    await db.backupData();
    const snapshot = readdirSync(env.BACKUP_DIR).find(name => name.endsWith(".db"));
    const target = join(mkdtempSync(join(tmpdir(),"planner-restore-")),"cognitive-os.db");
    copyFileSync(join(env.BACKUP_DIR,snapshot),target);
    const original = new DatabaseSync("data/cognitive-os.db",{readOnly:true});
    const copy = new DatabaseSync(target,{readOnly:true});
    try {
      assert.equal(copy.prepare("PRAGMA quick_check").get().quick_check,"ok");
      for (const table of ["dumps","items","moods","sort_usage","daily_plans","preferences","first_step_history"]) {
        const sql = "SELECT * FROM " + table + " ORDER BY rowid";
        assert.deepEqual(copy.prepare(sql).all(),original.prepare(sql).all(),table);
      }
    } finally {
      original.close();
      copy.close();
    }
  } finally {
    if (before === undefined) delete env.BACKUP_DIR;
    else env.BACKUP_DIR = before;
  }
});
