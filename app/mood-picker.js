import { moods } from "../lib/moods";

export function MoodLabel({ name }) {
  const [emoji, color] = moods[name] || ["", "#aaa"];
  return <span className="mood-label" style={{borderColor:color}}>{emoji} {name}</span>;
}

export default function MoodPicker({ choices, change, locked, label = "How are you feeling?" }) {
  return <details className="mood-picker">
    <summary>{choices.length ? choices.map(name => <MoodLabel key={name} name={name} />) : label}</summary>
    <div>
      {Object.entries(moods).map(([name]) => {
        const checked = choices.includes(name);
        return <label key={name}>
          <input type="checkbox" checked={checked} disabled={locked || (!checked && choices.length === 2)}
            onChange={() => change(checked ? choices.filter(m => m !== name) : [...choices,name])} />
          <MoodLabel name={name} />
        </label>;
      })}
    </div>
  </details>;
}
