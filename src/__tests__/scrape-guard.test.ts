import { describe, expect, it } from "vitest";
import { checkScrapeResult } from "../../scripts/scrape-guard";

describe("checkScrapeResult", () => {
  it("0 件は前回が 0 件でも失敗とする", () => {
    expect(checkScrapeResult(0, 0).ok).toBe(false);
    expect(checkScrapeResult(0, 80).ok).toBe(false);
  });

  it("前回の半分未満への減少は失敗とする", () => {
    expect(checkScrapeResult(39, 80).ok).toBe(false);
  });

  it("前回の半分以上なら成功とする", () => {
    expect(checkScrapeResult(40, 80).ok).toBe(true);
    expect(checkScrapeResult(95, 80).ok).toBe(true);
  });

  it("前回が空（初回・復旧）でも 1 件以上あれば成功とする", () => {
    expect(checkScrapeResult(3, 0).ok).toBe(true);
  });
});
