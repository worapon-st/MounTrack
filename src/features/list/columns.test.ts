import { describe, expect, it } from "vitest";
import type { ViewProperty } from "@/features/views/properties";
import { fitting } from "./columns";

const properties = ["priority", "due", "steps"].map((by): ViewProperty => ({ by, name: by, kind: "text", read: () => null }));
const names = (width: number) => fitting(properties, width).map((property) => property.by);

describe("columns", () => {
  it("leaves out the last ones when they do not fit", () => {
    expect([names(1000), names(580), names(300)]).toEqual([["priority", "due", "steps"], ["priority", "due"], []]);
  });
});
