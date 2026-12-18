"use client";

import { useState } from "react";
import { editRewards } from "../preferences";

export default function Rewards({initial}) {
  const [text,setText] = useState(initial.join("\n"));
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const saved = await editRewards(text);
      setText(saved.join("\n"));
      setMessage(saved.length ? "Treats saved." : "Treats paused.");
    } catch { setMessage("Couldn’t save your treats. Try again."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit}>
    <h2>My rewards</h2>
    <label>One treat per line. Finish the 1 and you might see one.
      <textarea disabled={busy} placeholder="A cup of tea" value={text}
        onChange={event => { setMessage(""); setText(event.target.value); }} />
    </label>
    <footer><small role="status">{message || "Save an empty list to pause treats."}</small>
      <button disabled={busy}>Save rewards</button></footer>
  </form>;
}