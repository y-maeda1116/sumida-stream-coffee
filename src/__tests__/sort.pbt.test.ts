// プロパティベーステスト（fast-check）。
// 性質は、別途の検証で確かめたものと同じ:
//  1. 駅を選ぶと、残る店はどれもその駅を持つ（持たない店は必ず除かれる）
//  2. 並びは「選んだ駅の徒歩分の昇順」で、同じ徒歩分では元の順を保つ
//     （駅の無い店の比較は Infinity - Infinity = NaN になるが、sort は 0 として扱い壊れない）
//  3. 駅を選ばないときは、全店が残り、駅の中で最短の徒歩分の昇順
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { sortShops } from "../utils/sort";
import { STATION_NAMES, type Shop, type StationName } from "../types/shop";

const stationName = fc.constantFrom(...STATION_NAMES);

// 徒歩分: 0 以上の整数。境界（0、同値が出やすい小さな値）を多めに混ぜる
const walkMin = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 3 }) },
  { weight: 1, arbitrary: fc.constant(0) },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 60 }) }
);

// スキーマどおりの駅リスト: 1 つ以上、同じ駅は重複しない
const validStations = fc
  .uniqueArray(stationName, { minLength: 1, maxLength: 4 })
  .chain((names) =>
    fc
      .tuple(...names.map(() => walkMin))
      .map((mins) => names.map((s, i) => ({ station: s, exitElevatorWalkMin: mins[i] })))
  );

const makeShop = (id: string, stations: Shop["stations"]): Shop => ({
  id,
  name: `shop-${id}`,
  address: "東京都",
  stations,
  brewMethods: [],
  beansAvailable: false,
  selfRoasted: false,
  atmosphere: [],
  babyStrollerAccess: "easy",
  hasPower: false,
  hasWifi: false,
  lat: 35.7,
  lng: 139.8,
  sourceUrl: "https://example.com/",
});

const shopsFrom = (arb: fc.Arbitrary<Shop["stations"]>) =>
  fc.array(arb, { maxLength: 12 }).map((list) => list.map((st, i) => makeShop(String(i), st)));

const validShops = shopsFrom(validStations);

// スキーマ外の入力（NaN・undefined・空の駅リスト・重複した駅）も混ぜる
const weirdMin = fc.oneof(
  walkMin,
  fc.constant(NaN),
  fc.constant(undefined as unknown as number),
  fc.constant(Infinity)
);
const weirdStations = fc.oneof(
  validStations,
  fc.constant([] as Shop["stations"]),
  fc.array(fc.record({ station: stationName, exitElevatorWalkMin: weirdMin }), { maxLength: 4 })
);
const weirdShops = shopsFrom(weirdStations);

const selectedStation = fc.oneof(stationName, fc.constant(null));

/** モデル: 選んだ駅の徒歩分（無ければ Infinity）。駅を選ばないときは最短 */
const keyOf = (shop: Shop, station: StationName | null): number =>
  station
    ? (shop.stations.find((s) => s.station === station)?.exitElevatorWalkMin ?? Infinity)
    : Math.min(...shop.stations.map((s) => s.exitElevatorWalkMin));

/** モデル: 先に除いてから、キーで安定ソート（id は元の位置） */
const model = (shops: Shop[], station: StationName | null): string[] => {
  const kept = station ? shops.filter((s) => s.stations.some((w) => w.station === station)) : shops;
  return kept
    .map((s, i) => ({ id: s.id, key: keyOf(s, station), i }))
    .sort((a, b) => a.key - b.key || a.i - b.i)
    .map((x) => x.id);
};

describe("sortShops (property-based)", () => {
  it("駅を選ぶと、残る店はどれもその駅を持ち、持つ店はすべて残る", () => {
    fc.assert(
      fc.property(validShops, stationName, (shops, station) => {
        const out = sortShops(shops, station);
        const expected = shops
          .filter((s) => s.stations.some((w) => w.station === station))
          .map((s) => s.id);
        expect(out.every((s) => s.stations.some((w) => w.station === station))).toBe(true);
        expect(out.map((s) => s.id).sort()).toEqual([...expected].sort());
      }),
      { numRuns: 500 }
    );
  });

  it("駅を選ぶと、その駅の徒歩分の昇順に並び、同じ徒歩分では元の順を保つ", () => {
    fc.assert(
      fc.property(validShops, stationName, (shops, station) => {
        const out = sortShops(shops, station);
        expect(out.map((s) => s.id)).toEqual(model(shops, station));
        const keys = out.map((s) => keyOf(s, station));
        expect(keys.every((k) => Number.isFinite(k))).toBe(true);
        expect(keys.every((k, i) => i === 0 || keys[i - 1] <= k)).toBe(true);
      }),
      { numRuns: 500 }
    );
  });

  it("駅を選ばないと、全店が残り、最短の徒歩分の昇順に並ぶ", () => {
    fc.assert(
      fc.property(validShops, (shops) => {
        const out = sortShops(shops, null);
        expect(out.map((s) => s.id)).toEqual(model(shops, null));
        expect(out).toHaveLength(shops.length);
        const keys = out.map((s) => keyOf(s, null));
        expect(keys.every((k, i) => i === 0 || keys[i - 1] <= k)).toBe(true);
      }),
      { numRuns: 500 }
    );
  });

  it("駅の無い店が多数あっても（NaN 比較）、並びは壊れない", () => {
    // 選んだ駅を持つ店 1 つと、持たない店を大量に混ぜる。持つ店は必ず残り、持たない店は残らない
    const other = (s: StationName) => STATION_NAMES.find((n) => n !== s)!;
    fc.assert(
      fc.property(
        stationName,
        fc.array(fc.integer({ min: 0, max: 5 }), { minLength: 1, maxLength: 10 }),
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 5 }),
        (station, mins, noStationCount, at) => {
          const has = mins.map((m, i) => makeShop(`h${i}`, [{ station, exitElevatorWalkMin: m }]));
          const lacks = Array.from({ length: noStationCount }, (_, i) =>
            makeShop(`n${i}`, [{ station: other(station), exitElevatorWalkMin: 1 }])
          );
          const mixed = [...has];
          mixed.splice(Math.min(at, mixed.length), 0, ...lacks);
          const out = sortShops(mixed, station);
          expect(out.map((s) => s.id)).toEqual(model(mixed, station));
          expect(out.every((s) => s.id.startsWith("h"))).toBe(true);
          expect(out).toHaveLength(has.length);
        }
      ),
      { numRuns: 300 }
    );
  });

  it("スキーマ外の入力（NaN・undefined・空の駅・Infinity）でも、例外を出さず、入力を変えず、店を増やさない", () => {
    fc.assert(
      fc.property(weirdShops, selectedStation, (shops, station) => {
        const before = shops.map((s) => s.id);
        const out = sortShops(shops, station);
        expect(shops.map((s) => s.id)).toEqual(before);
        const ids = new Set(before);
        expect(out.every((s) => ids.has(s.id))).toBe(true);
        expect(new Set(out.map((s) => s.id)).size).toBe(out.length);
        if (station) {
          expect(out.every((s) => s.stations.some((w) => w.station === station))).toBe(true);
          expect(out).toHaveLength(
            shops.filter((s) => s.stations.some((w) => w.station === station)).length
          );
        } else {
          expect(out).toHaveLength(shops.length);
        }
      }),
      { numRuns: 500 }
    );
  });
});
