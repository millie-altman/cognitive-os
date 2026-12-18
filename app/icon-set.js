const paths = {
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM16 16l6 6",
  task: "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM7 12l3 3 7-7",
  step: "M5 4v10q0 2 2 2h13m-5-5 5 5-5 5",
  goal: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z",
  research: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6",
  idea: "M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM9 20h6m-5 2h4",
  person: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2q0-5 8-5t8 5v2",
  prompt: "M3 4h18v13H9l-6 4ZM7 8l3 3-3 3m6-1h4",
  tool: "M21 6l-5 5-3-3 5-5a6 6 0 0 0-8 7l-7 7a3 3 0 0 0 4 4l7-7a6 6 0 0 0 7-8Z",
  agent: "M12 3v4M10 3h4M4 7h16v13H4zM8 11v2m8-2v2m-6 4h4M2 12v3m20-3v3",
  archive: "M3 4h18v5H3zM5 9v11h14V9M10 13h4",
  mood: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 14q4 5 8 0M9 9v1m6-1v1",
  settings: "M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z",
  compass: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16 8l-2 6-6 2 2-6Z",
  overview: "M3 3h7v8H3zM14 3h7v5h-7zM3 15h7v6H3zM14 12h7v9h-7z",
  dump: "M2 13l4-9h12l4 9v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 13h6l2 3h4l2-3h6",
  case: "M2 8q0-2 2-2h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2zM8 6V3h8v3M2 11q10 5 20 0M12 12v3",
  shield: "M12 2q4 3 8 3v7q0 6-8 10-8-4-8-10V5q4 0 8-3Z",
  chip: "M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3",
  code: "M7 7l-5 5 5 5M17 7l5 5-5 5M14 3l-4 18",
  cap: "M1 9l11-5 11 5-11 5zM6 12v5q6 5 12 0v-5M22 10v7",
  home: "M3 10l9-8 9 8v10q0 1-1 1h-5v-7H9v7H4q-1 0-1-1Z",
  feather: "M3 21L16 8M6 18v-6l8-8a5 5 0 0 1 7 7l-7 7H6M11 13h7",
  panel: "M2 4h20v16H2zM8 4v16M15 9l-3 3 3 3",
  menu: "M3 6h18M3 12h18M3 18h18",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  calendar: "M3 5h18v16H3zM7 3v4M17 3v4M3 10h18",
  win: "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"
};

const typeIcons = { skill: "cap", content: "feather", event: "calendar", feeling: "mood", "AI skill": "chip" };

export function TypeIcon({ type }) {
  const label = type[0].toUpperCase() + type.slice(1);
  return <span className="type-icon" role="img" aria-label={label} title={label}>
    <Icon name={typeIcons[type] ?? type} />
  </span>;
}

export default function Icon({ name }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name] ?? paths.compass} />
  </svg>;
}
