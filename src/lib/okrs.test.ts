import { describe, expect, it } from "vitest";
import { checkOkrs } from "./okrs.ts";

const METRICS = ["flaky-rate", "automation-coverage"];

type Raw = Record<string, unknown>;

function hold(): Raw {
  return { id: "KR1.1", title: "Flaky rate stays under 5%", metric: "flaky-rate", kind: "hold", target: 0.05, direction: "atMost" };
}

function move(): Raw {
  return { id: "KR1.2", title: "Automate 80 of 130 cases", metric: "automation-coverage", kind: "move", baseline: 0.323, target: 0.615 };
}

function okrsWith(keyResults: Raw[], extraObjectives: Raw[] = []): Raw {
  return {
    quarter: "2027-Q1",
    objectives: [{ id: "O1", title: "Trust our test signal", keyResults }, ...extraObjectives],
  };
}

function valid(): Raw {
  return okrsWith([hold(), move()]);
}

describe("checkOkrs", () => {
  it("REQ-OKR-001: accepts move and hold key results", () => {
    const { okrs, problems } = checkOkrs(valid(), METRICS);
    expect(problems).toEqual([]);
    expect(okrs?.objectives[0]?.keyResults).toHaveLength(2);
  });

  it("REQ-OKR-001: rejects a quarter that is not YYYY-Qn", () => {
    const raw = { ...valid(), quarter: "Q1 2027" };
    expect(checkOkrs(raw, METRICS).problems).toEqual([expect.stringMatching(/^quarter: /)]);
  });

  it("REQ-OKR-001: rejects a key result that names an unknown metric", () => {
    const raw = okrsWith([{ ...hold(), metric: "happiness" }, move()]);
    expect(checkOkrs(raw, METRICS).problems).toEqual(['KR1.1: unknown metric "happiness"']);
  });

  it("REQ-OKR-001: needs a direction for a hold and a baseline for a move", () => {
    const holdWithoutDirection = hold();
    delete holdWithoutDirection.direction;
    const moveWithoutBaseline = move();
    delete moveWithoutBaseline.baseline;
    const raw = okrsWith([holdWithoutDirection, moveWithoutBaseline]);
    const { problems } = checkOkrs(raw, METRICS);
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^objectives\.0\.keyResults\.0\.direction: /),
        expect.stringMatching(/^objectives\.0\.keyResults\.1\.baseline: /),
      ]),
    );
  });

  it("REQ-OKR-002: rejects a move whose baseline equals its target", () => {
    const raw = okrsWith([hold(), { ...move(), baseline: 0.615 }]);
    expect(checkOkrs(raw, METRICS).problems).toEqual(["KR1.2: baseline and target are both 0.615"]);
  });

  it("REQ-OKR-001: rejects an objective or key result id used twice", () => {
    const raw = okrsWith([hold(), { ...move(), id: "KR1.1" }], [{ id: "O1", title: "Again", keyResults: [] }]);
    const { problems } = checkOkrs(raw, METRICS);
    expect(problems).toEqual(expect.arrayContaining(["O1: objective id used twice", "KR1.1: key result id used twice"]));
  });
});
