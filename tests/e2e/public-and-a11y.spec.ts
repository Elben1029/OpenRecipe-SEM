import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const VIEWPORTS = [
  { name: "320px", width: 320, height: 640 },
  { name: "375px", width: 375, height: 812 },
  { name: "390px", width: 390, height: 844 },
  { name: "768px", width: 768, height: 1024 },
  { name: "1024px", width: 1024, height: 768 },
  { name: "1440px", width: 1440, height: 900 },
] as const;

const PUBLIC_ROUTES = ["/", "/explore", "/recipes/ayam-masak-kicap", "/categories", "/login"];

test.describe("OpenRecipe MVP End-to-End, Responsive & Accessibility QA (D10)", () => {
  test("guest discovery journey: home -> search -> detail (with JSON-LD) -> contributor profile", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Good food is meant to be shared/i }),
    ).toBeVisible();
    await expect(page.getByText("Ayam Masak Kicap").first()).toBeVisible();
    // Private draft & hidden recipes must never appear publicly
    await expect(page.getByText("Grandma's Sambal")).toHaveCount(0);
    await expect(page.getByText("Hidden Moderation Sample")).toHaveCount(0);

    // Search on /explore
    await page.goto("/explore?q=mackerel");
    await expect(page.getByText("Traditional Hinava").first()).toBeVisible();

    // Open recipe detail & verify ingredients, steps, and Schema.org Recipe JSON-LD
    await page.goto("/recipes/ayam-masak-kicap");
    await expect(page.getByRole("heading", { level: 1, name: "Ayam Masak Kicap" })).toBeVisible();
    await expect(page.getByText("Sweet Soy Sauce").first()).toBeVisible();
    const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
    expect(jsonLd).toContain('"@type":"Recipe"');
    expect(jsonLd).toContain("Ayam Masak Kicap");

    // Contributor profile shows published recipes and never leaks email or drafts
    await page.goto("/users/sarahskitchen");
    await expect(page.getByRole("heading", { level: 1, name: "Sarah's Kitchen" })).toBeVisible();
    await expect(page.getByText("sarah@example.local")).toHaveCount(0);
    await expect(page.getByText("Grandma's Sambal")).toHaveCount(0);

    // SEO endpoints
    const sitemapRes = await page.request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    expect(await sitemapRes.text()).toContain("ayam-masak-kicap");

    const robotsRes = await page.request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    expect(await robotsRes.text()).toContain("/admin");
  });

  test("protected routes redirect unauthenticated guests to /login (AUTH-05, MOD-03)", async ({
    page,
  }) => {
    for (const protectedPath of [
      "/settings/profile",
      "/cookbook",
      "/my-recipes",
      "/create-recipe",
      "/admin",
    ]) {
      await page.goto(protectedPath);
      await page.waitForURL(/\/login/, { timeout: 10000 });
      await expect(page.getByRole("heading", { name: /Welcome to our kitchen/i })).toBeVisible();
    }
  });

  test("keyboard accessibility: skip link is first focusable control on homepage", async ({
    page,
  }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const focusedText = await page.evaluate(() => document.activeElement?.textContent?.trim());
    expect(focusedText).toBe("Skip to main content");
  });

  test("responsive layout: zero horizontal overflow across 320, 375, 390, 768, 1024, and 1440px (NFR-01)", async ({
    page,
  }) => {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of PUBLIC_ROUTES) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(
          overflow,
          `Unexpected horizontal overflow (${overflow}px) on ${route} at ${vp.name}`,
        ).toBeLessThanOrEqual(1);
      }
    }
  });

  test("WCAG 2.2 AA accessibility audit via axe-core passes with zero serious/critical violations (NFR-03)", async ({
    page,
  }) => {
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();

      const blocking = results.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious",
      );
      expect(
        blocking,
        `Accessibility violations on ${route}: ${JSON.stringify(
          blocking.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            nodes: v.nodes.length,
          })),
          null,
          2,
        )}`,
      ).toEqual([]);
    }
  });
});
