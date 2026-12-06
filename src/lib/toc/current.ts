// 目次の「今読んでいる見出し」を決める。Toc.astro のスクリプトから使う。

export interface HeadingPosition {
  id: string;
  /** 画面の上端からの見出しの上端の位置（px）。 */
  top: number;
}

/**
 * 読む位置の線（画面の上端から line px）より上に来た見出しのうち、最後のものを返す。
 * 次の見出しが線を越えるまで同じ見出しを返すので、セクションを読んでいるあいだは名前が消えない。
 * どの見出しも線を越えていなければ（ページの冒頭）undefined。
 */
export function currentHeadingId(
  headings: readonly HeadingPosition[],
  line: number,
): string | undefined {
  let current: string | undefined;
  for (const heading of headings) {
    if (heading.top > line) break;
    current = heading.id;
  }
  return current;
}
