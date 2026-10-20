import { expect, test } from "bun:test";

import { LineIndex } from "../src/index.ts";

test("line starts for LF, CRLF and CR", () => {
  const idx = new LineIndex("a\nb\r\nc\rd");
  expect([...idx.lineStarts]).toEqual([0, 2, 5, 7]);
  expect(idx.point(0)).toEqual({ line: 1, column: 1, offset: 0 });
  expect(idx.point(3)).toEqual({ line: 2, column: 2, offset: 3 }); // the \r of \r\n
  expect(idx.point(5)).toEqual({ line: 3, column: 1, offset: 5 });
  expect(idx.point(8)).toEqual({ line: 4, column: 2, offset: 8 }); // end of input
});

test("offsets are clamped and round-trip", () => {
  const src = "one\ntwo\n\nfour 😀 x\n";
  const idx = new LineIndex(src);
  expect(idx.point(-5).offset).toBe(0);
  expect(idx.point(1e9).offset).toBe(src.length);
  for (let o = 0; o <= src.length; o++) {
    const p = idx.point(o);
    expect(idx.offset(p.line, p.column)).toBe(o);
  }
  expect(idx.point(src.indexOf("x")).column).toBe(9); // astral char counts as 2 UTF-16 units
});

test("empty source", () => {
  const idx = new LineIndex("");
  expect(idx.lineCount).toBe(1);
  expect(idx.point(0)).toEqual({ line: 1, column: 1, offset: 0 });
});
