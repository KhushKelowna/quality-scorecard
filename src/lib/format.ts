/** How numbers are written in the report and the console. */
import type { Unit } from "./catalog.ts";

export function formatValue(unit: Unit, value: number | null): string {
  if (value === null) return "–";
  switch (unit) {
    case "ratio": {
      const percent = Math.round(value * 1000) / 10;
      return `${Number.isInteger(percent) ? percent.toFixed(0) : percent.toFixed(1)}%`;
    }
    case "hours":
      return `${value.toFixed(1)} h`;
    case "count":
      return String(Math.round(value));
    case "score":
      return value.toFixed(2);
  }
}
