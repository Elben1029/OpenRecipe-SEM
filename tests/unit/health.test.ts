import { describe, expect, it } from "vitest";
import { buildHealthPayload } from "@/lib/health";

describe("buildHealthPayload", () => {
  it("returns the expected health payload with an ISO timestamp", () => {
    const fixedDate = new Date("2026-12-10T00:00:00.000Z");
    const payload = buildHealthPayload(fixedDate);

    expect(payload).toEqual({
      status: "ok",
      app: "openrecipe",
      version: "1.0.0",
      timestamp: "2026-12-10T00:00:00.000Z",
    });
  });
});
