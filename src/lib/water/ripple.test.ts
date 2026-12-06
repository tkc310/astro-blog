import { describe, expect, it } from "vite-plus/test";

import { DROP_COUNT, DROP_SIZE, RING_SECONDS, rippleHeight } from "./ripple";

const drops = (...values: number[]) => {
  const array = new Float32Array(DROP_COUNT * DROP_SIZE);
  array.set(values);
  return array;
};

describe("rippleHeight", () => {
  it("波紋が無ければ、水面は動かない", () => {
    expect(rippleHeight(drops(), 0.5, 0.5, 10)).toBe(0);
  });

  it("輪が届く前の場所は動かない", () => {
    // 1 秒後の輪の半径は 0.35。2 離れた場所にはまだ届かない。
    expect(Math.abs(rippleHeight(drops(0, 0, 0, 1), 2, 0, 1))).toBeLessThan(1e-9);
  });

  it("輪の通っている場所は動く", () => {
    const heights = [0.33, 0.34, 0.35, 0.36, 0.37].map((x) =>
      Math.abs(rippleHeight(drops(0, 0, 0, 1), x, 0, 1)),
    );
    expect(Math.max(...heights)).toBeGreaterThan(0.05);
  });

  it("時間が経つと消える", () => {
    expect(rippleHeight(drops(0, 0, 0, 1), 1, 0, RING_SECONDS + 0.1)).toBe(0);
  });

  it("生まれる前の波紋と、強さ 0 の波紋は数えない", () => {
    expect(rippleHeight(drops(0, 0, 5, 1), 0.35, 0, 1)).toBe(0);
    expect(rippleHeight(drops(0, 0, 0, 0), 0.35, 0, 1)).toBe(0);
  });
});
