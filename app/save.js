"use server";

import { saveDump } from "../lib/dumps";

export async function save(text) {
  if (typeof text !== "string" || !text.trim()) return null;
  try {
    return saveDump(text);
  } catch {
    return null;
  }
}
