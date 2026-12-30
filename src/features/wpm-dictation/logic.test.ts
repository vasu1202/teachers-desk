import { describe, expect, it } from "vitest";
import { chunkText, DICTATION_LIMITS, phraseGapMs, withCues } from "./logic";
import { wordGapMs, letterCount, splitWords, splitWordPairs, dictationGapMs, adaptiveGapMs, smartReaderChunks } from "./logic";
describe("Write-along rules", () => {
  it("has the requested 10–35 WPM speed range", () => {
    expect(DICTATION_LIMITS.minWpm).toBe(10);
    expect(DICTATION_LIMITS.maxWpm).toBe(35);
  });
  it("has the requested 1–8 second pause range", () => {
    expect(DICTATION_LIMITS.minPause).toBe(1);
    expect(DICTATION_LIMITS.maxPause).toBe(8);
  });
  it("balances phrases into five to eight words without dropping text", () => {
    for (let n = 10; n <= 100; n++) {
      const words = Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
      const chunks = chunkText(words);
      expect(chunks.join(" ")).toBe(words);
      for (const chunk of chunks) {
        expect(chunk.split(" ").length).toBeGreaterThanOrEqual(5);
        expect(chunk.split(" ").length).toBeLessThanOrEqual(8);
      }
    }
  });
  it("keeps short notes intact and handles blank notes", () => {
    expect(chunkText("one two three")).toEqual(["one two three"]);
    expect(chunkText(" ")).toEqual([]);
  });
  it("speaks punctuation in both languages", () => {
    expect(withCues("Cell, nucleus.", false)).toBe("Cell comma  nucleus period ");
    expect(withCues("കോശം.", true)).toContain("പൂർണ്ണവിരാമം");
  });
  it("waits exactly the chosen pause between phrases", () => {
    expect(phraseGapMs(3)).toBe(3000);
    expect(phraseGapMs(1)).toBe(1000);
    expect(phraseGapMs(8)).toBe(8000);
  });
});

describe("word-by-word dictation", () => {
  it("reads one word at a time", () => {
    expect(splitWords("The  cat sat.")).toEqual(["The", "cat", "sat."]);
  });
  it("waits the base 2 seconds plus 0.1 s per letter", () => {
    expect(wordGapMs("cat", 2)).toBe(2300);
    expect(wordGapMs("photosynthesis,", 2)).toBe(3400);
    expect(letterCount("പഠനം")).toBeGreaterThan(0);
  });
});

describe("two-word dictation", () => {
  it("keeps pairs and the last single word", () => {
    expect(splitWordPairs("one two three four five")).toEqual(["one two", "three four", "five"]);
    expect(splitWordPairs(" ")).toEqual([]);
  });
  it("adds half a second per writing character after the base 2 seconds", () => {
    expect(dictationGapMs("pair", "photosynthesis happens", 2)).toBe(12500);
    expect(dictationGapMs("pair", "a cat", 2)).toBe(4000);
  });
});

describe("smart reader", () => {
  it("counts writing characters without spaces or punctuation", () => {
    expect(adaptiveGapMs("at once")).toBe(5000);
    expect(adaptiveGapMs("cat!")).toBe(3500);
  });
  it("announces four columns and reads each row by header", () => {
    const chunks = smartReaderChunks("| A | B | C | D |\n| --- | --- | --- | --- |\n| 1 | 2 | 3 | 4 |");
    expect(chunks[0]).toBe("There is a table with 4 columns.");
    expect(chunks).toContain("Column 1: A.");
    expect(chunks).toContain("Row 1.");
    expect(chunks).toContain("D: 4.");
    expect(chunks.join(" ")).not.toContain("|");
  });
  it("reads flowcharts in sequence", () => { expect(smartReaderChunks("Input → Process → Output")).toEqual(["1. Input", "2. Process", "3. Output"]); });
});

import { boundaryChunks } from "./logic";
describe("adjustable smart dictation", () => {
  it("keeps sentences and new lines separate", () => {
    expect(boundaryChunks("One. Two three\nFour five six", 3)).toEqual(["One.", "Two three", "Four five six"]);
  });
  it("uses the chosen word count without losing the final words", () => {
    expect(smartReaderChunks("one two three four five", "en", 3)).toEqual(["one two three", "four five"]);
  });
  it("uses the chosen base gap plus two characters per second", () => {
    expect(adaptiveGapMs("a cat!", 3)).toBe(5000);
    expect(dictationGapMs("pair", "photosynthesis happens", 4)).toBe(14500);
  });
});
