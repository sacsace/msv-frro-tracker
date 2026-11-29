import { describe, expect, it } from "vitest";
import { initialVisaSchema, visaSchema } from "../src/lib/validation";

describe("applicant visa details", () => {
  const visa = { visaType: "Employment Visa", startsOn: "2026-11-29", expiresOn: "2027-11-29" };

  it("requires valid initial dates in order", () => {
    expect(initialVisaSchema.safeParse(visa).success).toBe(true);
    expect(initialVisaSchema.safeParse({ ...visa, startsOn: "" }).success).toBe(false);
    expect(initialVisaSchema.safeParse({ ...visa, expiresOn: "2027-02-30" }).success).toBe(false);
    expect(initialVisaSchema.safeParse({ ...visa, expiresOn: "2026-11-28" }).success).toBe(false);
  });

  it("accepts an existing visa record without a start date", () => {
    const result = visaSchema.safeParse({
      ...visa,
      startsOn: "",
      frroValidFrom: "",
      frroValidTo: "",
      isCurrent: true,
      notificationsEnabled: false,
    });
    expect(result.success && result.data.startsOn).toBeNull();
  });
});
