# Task 2 — Reverse Engineering and Architectural Recovery

Lead: Hendrawan (non-owner analyst). Baseline: tag `v1.0.0` (commit `d268ee4`).

The full write-up is Part 2 of the group report. This folder keeps the tool outputs and the
commands, so that anyone in the group can reproduce the figures from the baseline.

## Tools

| Tool                                   | Version        | Used for                                          |
| -------------------------------------- | -------------- | ------------------------------------------------- |
| Dependency-cruiser                     | 18.9.1         | Module graph and dependency structure matrix      |
| TypeScript Language Service in VS Code | TypeScript 6.0 | Call Hierarchy and Go to Definition for each flow |
| ESLint `complexity` rule               | 10.16.0        | Complexity screening (review threshold 10)        |

## Reproduce

```bash
git checkout v1.0.0
npm ci
npx depcruise src --no-config --ts-config tsconfig.json \
  --ts-pre-compilation-deps --include-only "^src" -T json > deps.json
npx depcruise src --no-config --ts-config tsconfig.json \
  --ts-pre-compilation-deps --include-only "^src" --exclude "\.css$" \
  --collapse "^src/(app/api|app|features/[^/]+|components|lib|db)" -T dot > module-graph-raw.dot
```

`scripts/draw_module_graph.py` turns `deps.json` into Figure 2.1. Its header lists the steps.

## Measurements (v1.0.0)

| Measurement                                   | Result                             |
| --------------------------------------------- | ---------------------------------- |
| TypeScript and TSX files in `src`             | 96                                 |
| Internal imports between source files         | 313, with no circular dependencies |
| Pages and API routes                          | 21 pages, 6 API routes             |
| Feature modules                               | 6                                  |
| Server actions                                | 12                                 |
| Database tables                               | 16, plus the `recipes_fts` index   |
| Modules reachable from the recipe detail page | 38, linked by 85 imports           |
| Complexity of `RecipeDetailPage`              | 28                                 |
| Files that mention a rating                   | 0                                  |

## Figures

- [Figure 2.1 — module graph with import counts](figures/figure-2-1-module-graph.png)
- [Figure 2.2 — recovered component diagram](figures/figure-2-2-component-diagram.png)
- [Figure 2.3 — read and write paths of the recipe detail page](figures/figure-2-3-recipe-page-paths.png)
- [Raw collapsed Dependency-cruiser graph](figures/module-graph-raw.dot)

## Findings used in CR-OR-001

The recipe page has no rating data and already scores 28 for complexity, so the rating
interface (Activity 3) lives in new components under `src/features/ratings/components` and
follows the `BookmarkButton` pattern. Both the bookmark and the rating action re-check the
member on the server before writing.
