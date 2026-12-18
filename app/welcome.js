"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { visit, welcome } from "./preferences";

export default function Welcome() {
  const path = usePathname();
  const [show,setShow] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  useEffect(() => {
    let active = true;
    function check() {
      if (!document.hidden) visit().then(value => { if (active) setShow(value); })
        .catch(() => { if (active) setError("Couldn’t check your last visit. Refresh to try again."); });
    }
    check();
    document.addEventListener("visibilitychange",check);
    return () => { active = false; document.removeEventListener("visibilitychange",check); };
  },[path]);
  async function answer(fresh) {
    setBusy(true);
    try {
      await welcome(fresh);
      setShow(false);
      setError("");
    } catch { setError("Couldn’t confirm your choice. Refresh to check."); }
    finally { setBusy(false); }
  }
  return <>
    {show && <section className="returning card">
      <h2>Welcome back. Want a fresh start?</h2>
      <p>Only today’s picks will clear. Your items stay saved.</p>
      <div className="labels">
        <button disabled={busy} onClick={() => answer(true)}>Fresh start</button>
        <button disabled={busy} onClick={() => answer(false)}>Keep my picks</button>
      </div>
    </section>}
    {error && <p role="alert">{error}</p>}
  </>;
}