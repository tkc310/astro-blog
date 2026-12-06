// 水面の波紋（docs/specs/water-surface.md）。シェーダー（shader.ts）とサイト名の揺れが同じ式を使う。
// 位置は水面の高さを 1 とした座標（左下が原点、x は 0〜横幅/高さ）、時刻は秒。

/** シェーダーに渡す波紋の数。新しいものから数える。 */
export const DROP_COUNT = 8;
/** 波紋 1 つの値の数（x, y, 生まれた時刻, 強さ）。 */
export const DROP_SIZE = 4;
/** 波紋の輪が消えるまでの秒数。 */
export const RING_SECONDS = 7;
/** 輪のあとに残る揺らめきが静まるまでの秒数。これを過ぎたら描くのを止める。 */
export const SETTLE_SECONDS = 9.5;

/** (x, y) の時刻 t での、波紋による水面の高さ。 */
export function rippleHeight(drops: ArrayLike<number>, x: number, y: number, t: number): number {
  let height = 0;
  for (let i = 0; i < DROP_COUNT; i++) {
    const o = i * DROP_SIZE;
    const strength = drops[o + 3] ?? 0;
    const age = t - (drops[o + 2] ?? 0);
    if (!(strength > 0 && age > 0 && age < RING_SECONDS)) continue;
    const r = Math.hypot(x - (drops[o] ?? 0), y - (drops[o + 1] ?? 0));
    const radius = 0.34 * age + 0.01;
    const width = 0.035 + 0.05 * age;
    const k = 95 / (1 + age * 1.1);
    const u = r - radius;
    height +=
      ((strength * Math.exp(-(u * u) / (width * width)) * Math.exp(-age * 0.75)) /
        (0.25 + radius * 2.2)) *
      Math.sin(k * u);
  }
  return height;
}
