import { describe, expect, it } from "vitest";
import { canonicalizeFacebookCategory } from "./facebook-categories";

describe("canonicalizeFacebookCategory", () => {
  it("returns an exact template category unchanged", async () => {
    const category = "Electronics//Portable Audio & Video//Headphones";
    await expect(
      canonicalizeFacebookCategory(category, "Sony WH-1000XM4 headphones"),
    ).resolves.toBe(category);
  });

  it("maps a common AI office-chair taxonomy to one exact template path", async () => {
    await expect(
      canonicalizeFacebookCategory(
        "Home//Furniture//Office Chairs",
        "Ergonomic mesh office chair",
      ),
    ).resolves.toBe(
      "Home & Kitchen//Furniture//Office Furniture//Office Chairs",
    );
  });

  it("maps a more specific AI headphone leaf when the template has one unique leaf", async () => {
    await expect(
      canonicalizeFacebookCategory(
        "Electronics//Headphones//Over-Ear Headphones",
        "Sony over-ear noise cancelling headphones",
      ),
    ).resolves.toBe("Electronics//Portable Audio & Video//Headphones");
  });

  it("does not guess when a generic leaf has multiple plausible matches", async () => {
    await expect(
      canonicalizeFacebookCategory("Furniture//Chairs", "Wood chair"),
    ).resolves.toBeUndefined();
  });
});
