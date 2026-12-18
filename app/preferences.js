"use server";

import { revalidatePath } from "next/cache";
import { answerWelcome, recordVisit, saveRewards } from "../lib/dumps";

export async function visit() {
  return recordVisit();
}

export async function welcome(fresh) {
  answerWelcome(fresh === true);
  revalidatePath("/", "layout");
}

export async function editRewards(text) {
  const saved = saveRewards(text);
  revalidatePath("/", "layout");
  return saved;
}