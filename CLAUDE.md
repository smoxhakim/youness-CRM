## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## Project rules

### Token discipline
- Query the Graphify graph before any Glob/Grep. Open only the files the task needs, and read line ranges instead of whole files when possible.
- Do not re-read PRD.md, ARCHITECTURE.md or TODO.md unless the task prompt says so.
- No subagents unless the task prompt asks for them.
- Reports: short, facts only, no restating of the task.

### gstack
- Allowed: /review before each commit. /plan-eng-review only when the task prompt asks for it. /qa-only and /browse only on the pages the task touched.
- Forbidden: /ship, /land-and-deploy, and any skill that opens or merges a pull request.
- Never run a gstack skill that the task prompt did not name.

### Git
- Never push to main. One branch per task. Commit and push the branch; the owner opens and merges the PR. Never create or merge a PR.
- Commit bodies say why the change was made and how it was verified.

### Verification
- `npm run typecheck` and `npm run build:check`. Never run `npm run build` while the dev server is running.

### Architecture rules that must never be broken
- Every API route calls src/lib/authz.ts first. Role and employee id are never taken from the client.
- Every stock change goes through the sale/stock transaction with row locks.
- Every mutation writes an ActivityLog row.
- Never delete history: archive, deactivate, or adjust with a reason.
