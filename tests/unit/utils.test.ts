import { describe, expect, it } from "vitest";
import { cn, formatDifficultyLabel, formatDurationMinutes, formatServings } from "@/lib/utils";

describe("UI formatting utilities", () => {
  it("merges Tailwind classes cleanly", () => {
    expect(cn("px-4 py-2", "px-6")).toBe("py-2 px-6");
  });

  it("formats recipe durations in minutes and hours", () => {
    expect(formatDurationMinutes(20)).toBe("20 min");
    expect(formatDurationMinutes(60)).toBe("1 hr");
    expect(formatDurationMinutes(95)).toBe("1 hr 35 min");
    expect(formatDurationMinutes(null)).toBeNull();
    expect(formatDurationMinutes(-5)).toBeNull();
  });

  it("formats recipe difficulty labels", () => {
    expect(formatDifficultyLabel("easy")).toBe("Easy");
    expect(formatDifficultyLabel("medium")).toBe("Medium");
    expect(formatDifficultyLabel("hard")).toBe("Hard");
    expect(formatDifficultyLabel(null)).toBeNull();
  });

  it("formats serving counts with singular and plural grammar", () => {
    expect(formatServings(1)).toBe("1 serving");
    expect(formatServings(4)).toBe("4 servings");
    expect(formatServings(0)).toBeNull();
  });
});
