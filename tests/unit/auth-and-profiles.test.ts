import { describe, expect, it } from "vitest";
import { sanitizeReturnTo } from "@/lib/redirects";
import { normalizeUsername, profileUpdateSchema } from "@/features/profiles/validation";
import { parseAdminBootstrapEmails } from "@/features/profiles/service";

describe("sanitizeReturnTo (SEC-07)", () => {
  it("allows safe relative same-origin paths", () => {
    expect(sanitizeReturnTo("/settings/profile")).toBe("/settings/profile");
    expect(sanitizeReturnTo("/explore?q=chicken&difficulty=easy")).toBe(
      "/explore?q=chicken&difficulty=easy",
    );
  });

  it("rejects external URLs, protocol-relative URLs, and injection tricks", () => {
    expect(sanitizeReturnTo("https://evil.example/phish")).toBe("/");
    expect(sanitizeReturnTo("//evil.example/phish")).toBe("/");
    expect(sanitizeReturnTo("/\\evil.example")).toBe("/");
    expect(sanitizeReturnTo("javascript:alert(1)")).toBe("/");
    expect(sanitizeReturnTo("/ok\r\nSet-Cookie: bad=1")).toBe("/");
  });
});

describe("profile validation and username normalization", () => {
  it("normalizes display names into safe lowercase usernames", () => {
    expect(normalizeUsername("Sarah's Kitchen!")).toBe("sarah_s_kitchen");
    expect(normalizeUsername("  Café Öl  ")).toBe("cafe_ol");
    expect(normalizeUsername("a")).toBe("cook_a");
  });

  it("rejects reserved usernames and invalid characters", () => {
    const reserved = profileUpdateSchema.safeParse({
      displayName: "Admin Wannabe",
      username: "admin",
      bio: "",
    });
    expect(reserved.success).toBe(false);

    const invalidChars = profileUpdateSchema.safeParse({
      displayName: "Sarah",
      username: "sarah-lim!",
      bio: "",
    });
    expect(invalidChars.success).toBe(false);
  });

  it("parses comma-separated admin bootstrap emails case-insensitively", () => {
    const set = parseAdminBootstrapEmails(" Admin@Example.com , owner@openrecipe.org ");
    expect(set.has("admin@example.com")).toBe(true);
    expect(set.has("owner@openrecipe.org")).toBe(true);
    expect(set.has("member@example.com")).toBe(false);
  });
});
