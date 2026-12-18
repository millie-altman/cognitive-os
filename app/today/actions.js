"use server";

import { revalidatePath } from "next/cache";
import { todayView, changeDay, readyGoal, areaRows, rewards } from "../../lib/dumps";
import { offerReward } from "../../lib/overview";
import { tinyStep } from "../../lib/ai";

export async function updateDay(day, version, action, id, value, moods) {
  try {
    if (action === "smaller") {
      const view = todayView();
      const task = view.picks.find(p => p.id === id)?.row;
      if (!task || view.day !== day || version !== view.version) return "Refresh to see your current task.";
      const result = await tinyStep(task.text);
      if (result.error) return result.error;
      value = result.step;
    }
    const error = changeDay(day,version,action,id,value,moods);
    if (!error) revalidatePath("/", "layout");
    if (error || !["done","today"].includes(action)) return error;
    const goal = action === "done" && readyGoal(id);
    const first = todayView().picks.some(p => p.id === id && p.tier === 1);
    return {goal:goal ? areaRows().find(row => row.id === goal) : null,
      reward:first ? offerReward(rewards()) : null};
  } catch {
    return "Couldn’t update your day. Refresh and try again.";
  }
}