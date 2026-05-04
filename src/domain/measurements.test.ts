import { describe, expect, it } from "vitest";
import {
  formatMeasurementLabel,
  normalizeMeasurementValues,
} from "./measurements";

describe("measurement helpers", () => {
  it("keeps only filled default measurement values", () => {
    expect(
      normalizeMeasurementValues({
        bahu: " 38 ",
        leher: "",
        pinggang: "72",
      }),
    ).toEqual({
      bahu: "38",
      pinggang: "72",
    });
  });

  it("formats known and custom measurement labels", () => {
    expect(formatMeasurementLabel("lingkar_dada")).toBe("Lingkar dada");
    expect(formatMeasurementLabel("custom_field")).toBe("custom field");
  });
});
