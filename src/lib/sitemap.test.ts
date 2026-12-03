import sitemap from "@astrojs/sitemap";
import { describe, expect, it, vi } from "vitest";
import "../../astro.config.mjs";
import { isNoindexRegionPage } from "~/data/sitemap-config";
import { guideLastmod } from "../../integrations/guide-dates.mjs";

vi.mock("@astrojs/sitemap", () => ({
  default: vi.fn(() => ({ name: "@astrojs/sitemap", hooks: {} })),
}));

const { filter, serialize } = vi.mocked(sitemap).mock.calls[0]?.[0] ?? {};
if (!filter) throw new Error("Missing sitemap filter");
if (!serialize) throw new Error("Missing sitemap serializer");

describe("regional indexing and sitemap inclusion", () => {
  it.each([
    ["/es-es/puentes-2027/galicia/", true],
    ["/es-es/puentes-2028/galicia/", true],
    ["/de-de/brueckentage-2027/bayern/", false],
    ["/de-de/brueckentage-2028/bayern/", true],
    ["/de-ch/brueckentage-2027/bern/", false],
    ["/de-ch/brueckentage-2028/bern/", true],
    ["/de-at/fenstertage-2027/wien/", false],
    ["/de-at/fenstertage-2028/wien/", true],
    ["/es-es/puentes-2027/", false],
    ["/es-es/puentes-2028/", false],
    ["/de-de/brueckentage-2028/", false],
    ["/de/2028/", false],
  ])("checks %s", (path, noindex) => {
    const url = `https://leavemaxxing.com${path}`;
    expect(isNoindexRegionPage(path)).toBe(noindex);
    expect(filter(url)).toBe(!noindex);
  });
});

describe("sitemap lastmod", () => {
  it.each(["/se/2027/", "/sv-se/klamdagar-2027/", "/de-de/brueckentage-2027/bayern/"])(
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
