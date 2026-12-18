"use server";

import { revalidatePath } from "next/cache";
import { changeStatus, arrange, deleteItem, readyGoal, saveItem } from "../lib/dumps";

export async function mark(area, id, status, options) {
  if (!changeStatus(id,area,status,options)) return false;
  revalidatePath("/", "layout");
  return { goal: status === "done" ? readyGoal(id) : null };
}

export async function submitItem(id, fields) {
  try {
    const result = saveItem(id, fields);
    if (!result.error) revalidatePath("/", "layout");
    return result;
  } catch {
    return { error: "Couldn’t save. Your changes are still here." };
  }
}

export async function organize(parentId, action, value) {
  try {
    if (!arrange(parentId, action, value)) return { error: "Couldn’t make that change. Refresh and try again." };
    revalidatePath("/", "layout");
    return { goal: ["add","attach","detach"].includes(action) ? readyGoal(parentId) : null };
  } catch {
    return { error: "Couldn’t save the steps. Try again." };
  }
}

export async function removeItem(id, choice) {
  try {
    if (!deleteItem(id, choice)) return { error: "The item or its steps changed. Refresh and try again." };
    revalidatePath("/", "layout");
    return {};
  } catch {
    return { error: "Couldn’t delete this item. Try again." };
  }
}
