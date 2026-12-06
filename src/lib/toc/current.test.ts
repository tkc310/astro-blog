import { describe, expect, test } from "vite-plus/test";

import { currentHeadingId } from "./current";

const headings = [
  { id: "a", top: -800 },
  { id: "b", top: -20 },
  { id: "c", top: 600 },
];

describe("currentHeadingId", () => {
  test("線を越えた最後の見出しを返す", () => {
    expect(currentHeadingId(headings, 200)).toBe("b");
  });

  test("見出しが画面の外へ出ても、次の見出しが線を越えるまでは同じ見出しを返す", () => {
    expect(
      currentHeadingId(
        [
          { id: "a", top: -5000 },
          { id: "b", top: 900 },
        ],
        200,
      ),
    ).toBe("a");
  });

  test("見出しがちょうど線の上にあれば、その見出しを返す（目次から移動した直後）", () => {
    expect(
      currentHeadingId(
        [
          { id: "a", top: -400 },
          { id: "b", top: 72 },
        ],
        72,
      ),
    ).toBe("b");
  });

  test("どの見出しも線を越えていなければ undefined", () => {
    expect(currentHeadingId([{ id: "a", top: 300 }], 200)).toBeUndefined();
    expect(currentHeadingId([], 200)).toBeUndefined();
  });
});
