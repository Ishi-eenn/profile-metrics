import assert from "node:assert/strict";
import test from "node:test";
import type { PluginContext } from "../../types";
import { fetchLanguages, yearsSince } from "./fetch";

test("yearsSince covers creation year through now, inclusive", () => {
  const now = new Date("2026-06-15T00:00:00Z");
  assert.deepEqual(yearsSince("2022-03-01T00:00:00Z", now), [2022, 2023, 2024, 2025, 2026]);
  assert.deepEqual(yearsSince("2026-01-01T00:00:00Z", now), [2026]);
});

test("METRICS_LANGUAGES_EXCLUDE drops languages and rescales the rest", async (t) => {
  t.after(() => {
    delete process.env.METRICS_LANGUAGES;
    delete process.env.METRICS_LANGUAGES_EXCLUDE;
  });

  const sizes = { C: 3, CSS: 90, HTML: 6, Go: 1 };
  const node = (name: string) => ({ name, color: null });
  const graphql = async (query: string): Promise<any> => {
    if (query.includes("createdAt")) return { user: { createdAt: new Date().toISOString() } };
    if (query.includes("commitContributionsByRepository")) {
      const commitContributionsByRepository = Object.entries(sizes).map(([name, totalCount]) => ({
        contributions: { totalCount },
        repository: { primaryLanguage: node(name) },
      }));
      return { user: { slice: { commitContributionsByRepository } } };
    }
    const edges = Object.entries(sizes).map(([name, size]) => ({ size, node: node(name) }));
    const pageInfo = { hasNextPage: false, endCursor: null };
    return { user: { repositories: { pageInfo, nodes: [{ languages: { edges } }] } } };
  };
  const ctx = { user: "octocat", graphql } as unknown as PluginContext;

  for (const mode of ["bytes", "commits"]) {
    process.env.METRICS_LANGUAGES = mode;

    delete process.env.METRICS_LANGUAGES_EXCLUDE;
    assert.deepEqual((await fetchLanguages(ctx)).map((l) => l.name), ["CSS", "HTML", "C", "Go"]);

    process.env.METRICS_LANGUAGES_EXCLUDE = "css, HTML,";
    assert.deepEqual(
      (await fetchLanguages(ctx)).map((l) => [l.name, l.pct]),
      [["C", 75], ["Go", 25]],
    );
  }
});
