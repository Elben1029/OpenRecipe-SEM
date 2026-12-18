import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDurationMinutes(totalMinutes: number | null | undefined): string | null {
  if (totalMinutes == null || !Number.isFinite(totalMinutes) || totalMinutes < 0) {
    return null;
  }
  const rounded = Math.round(totalMinutes);
  if (rounded < 60) {
    return `${rounded} min`;
  }
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return mins === 0 ? `${hours} hr` : `${hours} hr ${mins} min`;
}

export function formatDifficultyLabel(
  difficulty: "easy" | "medium" | "hard" | null | undefined,
): string | null {
  if (!difficulty) return null;
  switch (difficulty) {
    case "easy":
      return "Easy";
    case "medium":
      return "Medium";
    case "hard":
      return "Hard";
  }
}

export function formatServings(servings: number | null | undefined): string | null {
  if (servings == null || !Number.isFinite(servings) || servings <= 0) {
    return null;
  }
  const rounded = Math.round(servings);
  return rounded === 1 ? "1 serving" : `${rounded} servings`;
}
