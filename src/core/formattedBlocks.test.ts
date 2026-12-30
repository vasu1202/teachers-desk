import { describe, expect, it } from "vitest";
import { parseDocBlocks } from "./formattedBlocks";
import { shouldUseShareSheet } from "./saveFile";

describe("formatted documents", () => {
  it("turns a pipe table into a real table with its rows", () => {
    const blocks = parseDocBlocks(
      "Learning outcomes\n| Item | Explanation |\n| --- | --- |\n| 1 | Explain one idea |\n| 2 | Give a new example |\n\nNext steps",
    );
    expect(blocks).toEqual([
      { kind: "text", lines: ["Learning outcomes"] },
      {
        kind: "table",
        headers: ["Item", "Explanation"],
        rows: [
          ["1", "Explain one idea"],
          ["2", "Give a new example"],
        ],
      },
      { kind: "text", lines: ["", "Next steps"] },
    ]);
  });
  it("leaves ordinary text with a pipe alone", () => {
    expect(parseDocBlocks("Subject: Science | Class 8")).toEqual([
      { kind: "text", lines: ["Subject: Science | Class 8"] },
    ]);
  });
});

describe("saving files", () => {
  it("uses the share sheet only on touch devices that can share files", () => {
    expect(shouldUseShareSheet(true, true)).toBe(true);
    expect(shouldUseShareSheet(true, false)).toBe(false);
    expect(shouldUseShareSheet(false, true)).toBe(false);
  });
});
