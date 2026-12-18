"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { directory } from "../lib/labels";
import Icon from "./icon-set";

function Navigation({ close, count }) {
  const pathname = usePathname();
  function link({ href, icon, label }) {
    const badge = href === "/brain-dump" && count > 0;
    const title = badge ? `${label}, ${count} to review` : label;
    return <Link key={href} href={href} onClick={close} title={title} aria-label={title}
      aria-current={pathname === href ? "page" : undefined}>
      <Icon name={icon} /><span>{label}</span>
      {badge && <b className="review-badge">{count}</b>}
    </Link>;
  }
  return <nav aria-label="Main navigation">
    <div className="brand"><Icon name="compass" /><span>Cognitive OS</span></div>
    {link({href:"/", icon:"calendar", label:"Today"})}
    {link({href:"/brain-dump", icon:"dump", label:"Brain Dump"})}
    {link({href:"/overview", icon:"overview", label:"Overview"})}
    <div className="kicker"><span>Areas</span></div>
    {directory.map(link)}
    <div className="kicker"><span>Personal</span></div>
    {link({href:"/wins", icon:"win", label:"Wins"})}
    {link({href:"/mood", icon:"mood", label:"Mood"})}
    {link({href:"/archive", icon:"archive", label:"Archive"})}
    {link({href:"/search", icon:"search", label:"Search"})}
    {link({href:"/settings", icon:"settings", label:"Settings"})}
  </nav>;
}

export default function Sidebar({ count }) {
  const [compact, setCompact] = useState(false);
  const drawer = useRef(null);
  return <>
    <aside className={compact ? "compact" : ""}>
      <Navigation count={count} />
      <button aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!compact} onClick={() => setCompact(!compact)}><Icon name="panel" /></button>
    </aside>
    <div className="mobile-bar">
      <button aria-label="Open navigation" onClick={() => drawer.current.showModal()}><Icon name="menu" /></button>
      Cognitive OS
    </div>
    <dialog aria-label="Navigation" ref={drawer} onClick={event => {
      if (event.target === drawer.current) drawer.current.close();
    }}>
      <Navigation count={count} close={() => drawer.current.close()} />
      <button aria-label="Close navigation" onClick={() => drawer.current.close()}>Close</button>
    </dialog>
  </>;
}
