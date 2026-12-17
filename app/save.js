"use server";

import { saveDump } from "../lib/dumps";

export async function save(text, choices = []) {
  if (typeof text !== "string") return null;
  try {
    return saveDump(text, choices);
  } catch {
    return null;
  }
}
