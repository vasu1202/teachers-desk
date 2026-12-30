import { describe, expect, it } from "vitest";
import { boxesToText, clampBox, PAGE_WIDTH, textToBoxes, tidyBoxes } from "./pageCanvasLayout";

describe("pageCanvasLayout", () => {
  it("splits a question paper into movable boxes and attaches options to their question", () => {
    const sample = [
      "ACHIEVEMENT TEST",
      "Class: 8   Total Marks: 25",
      "Section A — Objective (5 x 1 = 5 Marks)",
      "1. Which gas is released during photosynthesis?",
      "(a) Oxygen   (b) Nitrogen",
      "(c) Carbon dioxide   (d) Hydrogen",
      "2. Name the green pigment in leaves.",
    ].join("\n");

    const boxes = textToBoxes(sample);
    expect(boxes.map((b) => b.kind)).toEqual(["title", "meta", "section", "question", "question"]);
    expect(boxes[3]?.text).toContain("1. Which gas is released");
    expect(boxes[3]?.text).toContain("(a) Oxygen");
    expect(boxes[3]?.text).toContain("(c) Carbon dioxide");
  });

  it("serializes boxes in visual top-to-bottom order after dragging", () => {
    const boxes = textToBoxes("TITLE\n1. First question\n2. Second question");
    const moved = boxes.map((box, index) =>
      index === 2 ? { ...box, y: (boxes[1]?.y ?? 80) - 40 } : box,
    );
    const out = boxesToText(moved);
    expect(out.indexOf("2. Second question")).toBeLessThan(out.indexOf("1. First question"));
  });

  it("tidies overlapping boxes into clean non-overlapping vertical positions", () => {
    const overlapping = [
      { id: "a", kind: "title" as const, x: 120, y: 50, w: 300, h: 40, text: "Exam Paper" },
      { id: "b", kind: "question" as const, x: 130, y: 60, w: 300, h: 60, text: "1. Explain osmosis." },
    ];
    const tidied = tidyBoxes(overlapping);
    const first = tidied[0];
    const second = tidied[1];
    expect(first && second && second.y >= first.y + first.h).toBe(true);
  });

  it("clamps boxes inside the A4 page width", () => {
    const clamped = clampBox({
      id: "x",
      kind: "text",
      x: PAGE_WIDTH + 200,
      y: -50,
      w: 200,
      h: 40,
      text: "Note",
    });
    expect(clamped.x + clamped.w).toBeLessThanOrEqual(PAGE_WIDTH);
    expect(clamped.y).toBeGreaterThanOrEqual(12);
  });
});