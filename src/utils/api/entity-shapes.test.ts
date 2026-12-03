import { plainToInstance } from "class-transformer";
import { describe, expect, it } from "vitest";

import { Analyzer } from "@/codeclarity_components/organizations/analyzers/Analyzer";

import { Entity } from "./BaseEntity";

// Response items shaped as the API sends them.
describe("entities accept what the API sends", () => {
  it("an analyzer has no organisation id", () => {
    const analyzer = {
      id: "a-1",
      name: "JS analyzer",
      description: "Finds vulnerabilities",
      created_on: "2026-10-01T00:00:00.000Z",
      steps: [[{ name: "js-sbom", version: "1.0.0", config: {} }]],
      supported_languages: ["javascript"],
      language_config: { javascript: { plugins: ["js-sbom"] } },
      logo: "js",
    };

    expect(() =>
      Entity.validate(plainToInstance(Analyzer, analyzer)),
    ).not.toThrow();
  });
});
