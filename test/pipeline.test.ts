import { describe, expect, test } from "bun:test";
import { runInterceptors } from "../src/pipeline.ts";

const meta = { name: "chat", state: "play" };

describe("runInterceptors", () => {
  test("passes packets through by default", () => {
    expect(runInterceptors([], { message: "hi" }, meta, "clientbound")).toEqual({
      action: "pass",
    });
  });

  test("fails open when an interceptor throws", () => {
    const decision = runInterceptors(
      [
        () => {
          throw new Error("boom");
        },
      ],
      { message: "hi" },
      meta,
      "clientbound",
    );
    expect(decision).toEqual({ action: "pass" });
  });

  test("applies replacements in order", () => {
    const decision = runInterceptors(
      [
        (data) => ({ action: "replace", data: { ...(data as object), a: 1 } }),
        (data) => ({ action: "replace", data: { ...(data as object), b: 2 } }),
      ],
      {},
      meta,
      "serverbound",
    );
    expect(decision).toEqual({ action: "replace", data: { a: 1, b: 2 } });
  });
});
