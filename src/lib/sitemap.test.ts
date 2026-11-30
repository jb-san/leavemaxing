import sitemap from "@astrojs/sitemap";
import { describe, expect, it, vi } from "vitest";
import "../../astro.config.mjs";
import { guideLastmod } from "../../integrations/guide-dates.mjs";

vi.mock("@astrojs/sitemap", () => ({
  default: vi.fn(() => ({ name: "@astrojs/sitemap", hooks: {} })),
}));

const serialize = vi.mocked(sitemap).mock.calls[0]?.[0]?.serialize;
if (!serialize) throw new Error("Missing sitemap serializer");

describe("sitemap lastmod", () => {
  it.each(["/se/2027/", "/sv-se/klamdagar-2027/", "/de-de/brueckentage-2028/bayern/"])(
    "omits a build date for %s",
    async (path) => {
      const url = `https://leavemaxxing.com${path}`;
      expect(await serialize({ url })).toEqual({ url });
    },
  );

  it("uses the guide's updated date", async () => {
    const url = "https://leavemaxxing.com/guides/midsummer-2027-sweden/";
    const lastmod = guideLastmod(url);
    expect(lastmod).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(await serialize({ url })).toEqual({ url, lastmod });
  });
});
