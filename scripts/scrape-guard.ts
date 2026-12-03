/**
 * スクレイピング結果の健全性チェック。
 * 取得 0 件、または前回から極端に減った場合は既存データを上書きしない。
 */

/** 前回件数に対して、この割合を下回ったら異常とみなす */
export const MIN_RATIO_OF_PREVIOUS = 0.5;

export type ScrapeCheck = { ok: true } | { ok: false; reason: string };

export function checkScrapeResult(
  newCount: number,
  previousCount: number,
  minRatio: number = MIN_RATIO_OF_PREVIOUS,
): ScrapeCheck {
  if (newCount === 0) {
    return {
      ok: false,
      reason: `取得件数が 0 件でした（前回 ${previousCount} 件）。アクセス拒否（HTTP 403 など）の可能性があります`,
    };
  }
  if (previousCount > 0 && newCount < previousCount * minRatio) {
    return {
      ok: false,
      reason: `取得件数が前回 ${previousCount} 件から ${newCount} 件へ極端に減少しました（しきい値 ${Math.round(minRatio * 100)}%）`,
    };
  }
  return { ok: true };
}
