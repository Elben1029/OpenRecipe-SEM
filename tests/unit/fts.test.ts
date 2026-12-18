import { describe, expect, it } from "vitest";
import { buildSafeFtsQuery } from "@/db/fts";

describe("buildSafeFtsQuery", () => {
  it("quotes tokens with prefix matching joined by AND", () => {
    expect(buildSafeFtsQuery("ayam kicap")).toBe('"ayam"* AND "kicap"*');
  });

  it("strips FTS5 syntax characters and handles malformed inputs safely", () => {
    expect(buildSafeFtsQuery('chicken OR "unclosed * (foo) ^bar:baz')).toBe(
      '"chicken"* AND "OR"* AND "unclosed"* AND "foo"* AND "barbaz"*',
    );
  });

  it("returns null for empty or punctuation-only queries", () => {
    expect(buildSafeFtsQuery('   *** () "" ')).toBeNull();
  });

  it("caps query length to 10 tokens", () => {
    const query = buildSafeFtsQuery("a b c d e f g h i j k l m");
    expect(query?.split(" AND ").length).toBe(10);
  });
});
