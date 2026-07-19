import { describe, expect, it } from "vitest";
import { isValidSourceBox, pdfBoxToPercentStyle } from "./pdf-evidence";

describe("PDF evidence coordinates", () => {
  it("converts bottom-left PDF points to top-left percentages", () => {
    expect(pdfBoxToPercentStyle([61.2, 396, 306, 594], [612, 792])).toEqual({
      left: "10%",
      top: "25%",
      width: "40%",
      height: "25%",
    });
  });

  it("supports non-default page dimensions", () => {
    expect(pdfBoxToPercentStyle([100, 100, 300, 200], [1000, 500])).toEqual({
      left: "10%",
      top: "60%",
      width: "20%",
      height: "20%",
    });
  });

  it("rejects missing and out-of-page boxes", () => {
    expect(isValidSourceBox(null, [612, 792])).toBe(false);
    expect(isValidSourceBox([0, 0, 700, 20], [612, 792])).toBe(false);
    expect(isValidSourceBox([20, 20, 10, 30], [612, 792])).toBe(false);
  });
});
