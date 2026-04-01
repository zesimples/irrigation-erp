import { describe, it, expect } from "vitest";
import { paginateItems } from "@/components/ui/pagination";

describe("paginateItems", () => {
  const items = Array.from({ length: 55 }, (_, i) => `item-${i + 1}`);

  it("returns first page of items", () => {
    const result = paginateItems(items, 1, 20);
    expect(result).toHaveLength(20);
    expect(result[0]).toBe("item-1");
    expect(result[19]).toBe("item-20");
  });

  it("returns second page of items", () => {
    const result = paginateItems(items, 2, 20);
    expect(result).toHaveLength(20);
    expect(result[0]).toBe("item-21");
  });

  it("returns partial last page", () => {
    const result = paginateItems(items, 3, 20);
    expect(result).toHaveLength(15);
    expect(result[0]).toBe("item-41");
    expect(result[14]).toBe("item-55");
  });

  it("returns empty array for out-of-range page", () => {
    const result = paginateItems(items, 10, 20);
    expect(result).toHaveLength(0);
  });

  it("handles empty array", () => {
    const result = paginateItems([], 1, 20);
    expect(result).toHaveLength(0);
  });

  it("defaults to page size 20", () => {
    const result = paginateItems(items, 1);
    expect(result).toHaveLength(20);
  });
});
