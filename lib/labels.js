export const directory = [
  { key: "Career", slug: "career", icon: "case" },
  { key: "Business", label: "CyberGradChronicles", slug: "business", icon: "shield" },
  { key: "AI", slug: "ai", icon: "chip" },
  { key: "Portfolio", slug: "portfolio", icon: "code" },
  { key: "Research", slug: "research", icon: "cap" },
  { key: "Adulting", slug: "adulting", icon: "home" },
  { key: "Dream Sheet", slug: "dream-sheet", icon: "feather" },
].map(area => ({ ...area, label: area.label ?? area.key, href: "/areas/" + area.slug }));

export const areas = directory.map(area => area.key);
export const areaName = key => directory.find(area => area.key === key)?.label ?? key;
const resourceFilters = { prompt: "Prompts", "AI skill": "AI skills", tool: "Tools", agent: "Agents" };
export const filters = {
  task: "Tasks", idea: "Ideas", goal: "Goals", research: "Research", skill: "Skills",
  content: "Content", win: "Wins", person: "People", event: "Events", feeling: "Feelings",
  ...resourceFilters
};
export const types = Object.keys(filters);
export const resourceTypes = Object.keys(resourceFilters);
export const usageStatuses = ["want to try", "using", "stopped"];
export const hasInstructions = type => type === "prompt" || type === "AI skill";
export const hasStatus = type => type === "tool" || type === "agent";
export function typesFor(area) {
  return area === "AI" ? [...resourceTypes, ...types.filter(type => !resourceTypes.includes(type))] : types;
}
