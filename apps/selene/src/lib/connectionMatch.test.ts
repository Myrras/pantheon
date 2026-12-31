import { describe, expect, it } from "vitest";

import { matchConnectionForFile } from "./connectionMatch";
import type { NamedConnection } from "./connectionMatch";

const conn = (id: string, name: string): NamedConnection => ({ id, name });

describe("matchConnectionForFile", () => {
  it("matches the connection whose name is a token in the file name", () => {
    const connections = [conn("c1", "sample01b"), conn("c2", "acc01")];
    expect(matchConnectionForFile("sample01b_shared_01.sql", connections)).toBe(
      "c1",
    );
  });

  it("matches case-insensitively", () => {
    const connections = [conn("c1", "sample01b")];
    expect(matchConnectionForFile("SAMPLE01B_SHARED.SQL", connections)).toBe(
      "c1",
    );
  });

  it("matches a name at the start or end of the file name", () => {
    const connections = [conn("c1", "sample01b")];
    expect(matchConnectionForFile("sample01b.sql", connections)).toBe("c1");
    expect(matchConnectionForFile("query_sample01b.sql", connections)).toBe(
      "c1",
    );
  });

  it("does not match a name embedded inside a longer alphanumeric run", () => {
    const connections = [conn("c1", "sample01b")];
    // No non-alphanumeric boundary around the name → not a real token.
    expect(matchConnectionForFile("xsample01bx.sql", connections)).toBeNull();
  });

  it("does not match a shorter, different server that is a prefix", () => {
    // `sample01` is followed by `b` (alphanumeric) in the file name, so it is
    // a substring but NOT a token — a different, shorter server must not match.
    const connections = [conn("c1", "sample01")];
    expect(
      matchConnectionForFile("sample01b_shared.sql", connections),
    ).toBeNull();
  });

  it("prefers the longest (most specific) matching name", () => {
    const connections = [conn("short", "pr02"), conn("long", "sample01b")];
    // Both occur as tokens here; the longer, more specific one wins.
    expect(matchConnectionForFile("pr02_sample01b.sql", connections)).toBe(
      "long",
    );
  });

  it("returns null when no connection name appears", () => {
    const connections = [conn("c1", "sample01b"), conn("c2", "acc01")];
    expect(matchConnectionForFile("report_final.sql", connections)).toBeNull();
  });

  it("returns null for an empty connection list", () => {
    expect(matchConnectionForFile("sample01b.sql", [])).toBeNull();
  });

  it("ignores connections with a blank name", () => {
    const connections = [conn("blank", "   "), conn("c1", "sample01b")];
    expect(matchConnectionForFile("sample01b.sql", connections)).toBe("c1");
  });
});
