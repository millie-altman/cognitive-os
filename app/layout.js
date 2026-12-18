import Welcome from "./welcome";
import Sidebar from "./sidebar";
import { connection } from "next/server";
import { reviewCount } from "../lib/dumps";
import "./globals.css";

export const metadata = { title: "Cognitive OS" };

export default async function Layout({ children }) {
  await connection();
  let count = 0;
  try { count = reviewCount(); } catch { /* Keep capture available during storage failures. */ }
  return <html lang="en"><body><Sidebar count={count} /><div className="content">{process.env.COGNITIVE_DEMO === "1" && <p role="status">Demo database · Sorting off</p>}<Welcome />{children}</div></body></html>;
}
