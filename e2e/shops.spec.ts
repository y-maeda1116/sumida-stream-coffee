import { test, expect, type Page } from "@playwright/test";
import shops from "../data/shops.json" with { type: "json" };

type Shop = (typeof shops)[number];

// 1x1 の透明 PNG（地図タイルの代わり）
const BLANK_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

type Flags = Partial<Record<"hasWifi" | "hasPower" | "beansAvailable" | "selfRoasted", boolean>>;

/** アプリとは別に書いた絞り込みと並べ替え（駅を選ぶと、その駅の徒歩分数が短い順） */
function expected(station: string | null, flags: Flags = {}): Shop[] {
  const hit = shops.filter(
    (s) =>
      (!station || s.stations.some((x) => x.station === station)) &&
      Object.entries(flags).every(([k, on]) => !on || s[k as keyof Flags])
  );
  const min = (s: Shop) =>
    station
      ? s.stations.find((x) => x.station === station)!.exitElevatorWalkMin
      : Math.min(...s.stations.map((x) => x.exitElevatorWalkMin));
  return [...hit].sort((a, b) => min(a) - min(b));
}

const cards = (page: Page) =>
  page.locator("a[href^='https://tabelog.com/']").filter({ has: page.locator("h2") });
const shopCount = (page: Page) => page.getByText(/^\d+件$/);
const stationButton = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).first();

test.beforeEach(async ({ page }) => {
  // 外のサイトにはつながない: 地図タイルは空の画像を返す
  await page.route("https://*.tile.openstreetmap.org/**", (r) =>
    r.fulfill({ contentType: "image/png", body: BLANK_PNG })
  );
  await page.goto("./");
});

test("全店が一覧と地図に出る", async ({ page }) => {
  await expect(shopCount(page)).toHaveText(`${shops.length}件`);
  await expect(cards(page)).toHaveCount(shops.length);
  await expect(page.locator(".leaflet-marker-icon")).toHaveCount(shops.length);
});

test("駅を選ぶと、その駅の店だけが徒歩分数の短い順に出る", async ({ page }) => {
  for (const station of ["蔵前", "両国"]) {
    await stationButton(page, station).click();
    const want = expected(station);
    await expect(shopCount(page)).toHaveText(`${want.length}件`);
    await expect(cards(page).locator("h2")).toHaveText(want.map((s) => s.name));
    // 徒歩分数は選んだ駅のぶんだけ出る
    const first = want[0]!;
    const walk = first.stations.find((x) => x.station === station)!.exitElevatorWalkMin;
    await expect(cards(page).first()).toContainText(`${station} ${walk}分`);
  }
  await stationButton(page, "すべて").click();
  await expect(cards(page)).toHaveCount(shops.length);
});

test("Wi-Fi・電源のフィルタで絞り込み、クリアで戻る", async ({ page }) => {
  await expect(page.getByRole("button", { name: "クリア" })).toHaveCount(0);
  await page.getByRole("button", { name: "Wi-Fi", exact: true }).click();
  await expect(cards(page)).toHaveCount(expected(null, { hasWifi: true }).length);
  await page.getByRole("button", { name: "電源", exact: true }).click();
  await expect(cards(page)).toHaveCount(expected(null, { hasWifi: true, hasPower: true }).length);

  await stationButton(page, "浅草").click();
  const want = expected("浅草", { hasWifi: true, hasPower: true });
  await expect(cards(page).locator("h2")).toHaveText(want.map((s) => s.name));

  await page.getByRole("button", { name: "クリア" }).click();
  await expect(page.getByRole("button", { name: "クリア" })).toHaveCount(0);
  await expect(cards(page)).toHaveCount(expected("浅草").length);
});

test("豆販売・自家焙煎のフィルタは、データどおりの件数になる", async ({ page }) => {
  await page.getByRole("button", { name: "豆販売", exact: true }).click();
  await expect(shopCount(page)).toHaveText(`${expected(null, { beansAvailable: true }).length}件`);
  await page.getByRole("button", { name: "クリア" }).click();
  await page.getByRole("button", { name: "自家焙煎", exact: true }).click();
  const n = expected(null, { selfRoasted: true }).length;
  await expect(shopCount(page)).toHaveText(`${n}件`);
  if (n === 0) await expect(page.getByText("条件に一致する店舗がありません")).toBeVisible();
});

test("マーカーを押すと、ポップアップが出て、リストの店がハイライトされて見える位置に来る", async ({
  page,
}) => {
  // 一覧のいちばん下の店（スクロールしないと見えない）を選ぶ
  const list = expected(null);
  const target = list.at(-1)!;
  // マーカーは一覧と同じ順（並べ替えたあと）で作られる
  const marker = page.locator(".leaflet-marker-icon").nth(list.length - 1);
  // 近くの店のマーカーが重なることがあるので、要素に直接クリックを送る
  await marker.dispatchEvent("click");
  const popup = page.locator(".leaflet-popup-content");
  await expect(popup.locator("strong")).toHaveText(target.name);
  await expect(popup.getByRole("link", { name: "食べログで見る" })).toHaveAttribute(
    "href",
    target.sourceUrl
  );

  const card = cards(page)
    .filter({ has: page.locator("h2", { hasText: target.name }) })
    .first();
  await expect(card).toHaveClass(/highlighted/);
  await expect(card).toBeInViewport();
});

test("店のカードは食べログを新しいタブで開く", async ({ page }) => {
  const first = cards(page).first();
  await expect(first).toHaveAttribute("target", "_blank");
  await expect(first).toHaveAttribute("rel", "noopener noreferrer");
});
