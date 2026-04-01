import { describe, it, expect } from "vitest";
import { z } from "zod";

// Replicate the schema from CRM clients page for isolated testing
const customerSchema = z
  .object({
    legalName: z.string().min(1, "Legal name is required"),
    email: z.string().email("Invalid email").or(z.literal("")),
    phone: z.string(),
    vatNumber: z.string(),
    notes: z.string(),
    createStarterSite: z.boolean(),
    siteCode: z.string(),
    siteName: z.string(),
    irrigationType: z.string(),
  })
  .refine((data) => !data.createStarterSite || data.siteCode.length > 0, {
    message: "Site code is required",
    path: ["siteCode"],
  })
  .refine((data) => !data.createStarterSite || data.siteName.length > 0, {
    message: "Site name is required",
    path: ["siteName"],
  });

const validBase = {
  legalName: "Agro Corp",
  email: "",
  phone: "",
  vatNumber: "",
  notes: "",
  createStarterSite: false,
  siteCode: "",
  siteName: "",
  irrigationType: "",
};

describe("customerSchema", () => {
  it("accepts valid base customer", () => {
    const result = customerSchema.safeParse(validBase);
    expect(result.success).toBe(true);
  });

  it("rejects empty legalName", () => {
    const result = customerSchema.safeParse({ ...validBase, legalName: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.includes("legalName"))).toBe(true);
    }
  });

  it("rejects invalid email", () => {
    const result = customerSchema.safeParse({ ...validBase, email: "not-an-email" });
    expect(result.success).toBe(false);
  });

  it("accepts valid email", () => {
    const result = customerSchema.safeParse({ ...validBase, email: "test@example.com" });
    expect(result.success).toBe(true);
  });

  it("requires siteCode when createStarterSite is true", () => {
    const result = customerSchema.safeParse({
      ...validBase,
      createStarterSite: true,
      siteCode: "",
      siteName: "Farm Alpha",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.includes("siteCode"))).toBe(true);
    }
  });

  it("requires siteName when createStarterSite is true", () => {
    const result = customerSchema.safeParse({
      ...validBase,
      createStarterSite: true,
      siteCode: "SITE-01",
      siteName: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.includes("siteName"))).toBe(true);
    }
  });

  it("accepts starter site with both code and name", () => {
    const result = customerSchema.safeParse({
      ...validBase,
      createStarterSite: true,
      siteCode: "SITE-01",
      siteName: "Farm Alpha",
    });
    expect(result.success).toBe(true);
  });
});
