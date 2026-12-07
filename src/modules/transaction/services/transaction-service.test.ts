import { describe, expect, it } from "vitest";
import { escapeSearchTerm, toCsv } from "./transaction-service";

describe("toCsv", () => {
  it("quotes special characters", () => {
    expect(toCsv([["a,b", 'say "hi"', "line\nbreak", 5, null]])).toBe('"a,b","say ""hi""","line\nbreak",5,');
  });
  it("neutralizes spreadsheet formulas", () => {
    expect(toCsv([["=SUM(A1)", "+1", "-1", "@cmd", "ok"]])).toBe("'=SUM(A1),'+1,'-1,'@cmd,ok");
  });
  it("keeps negative numbers numeric", () => {
    expect(toCsv([[-5]])).toBe("-5");
  });
});

describe("escapeSearchTerm", () => {
  it("escapes filter and LIKE metacharacters", () => {
    expect(escapeSearchTerm("50%_off,(x)")).toBe("50\\%\\_off\\,\\(x\\)");
  });
});
