# Contributing

Thank you for helping keep the Colorado Sponsor Leaderboard accurate and transparent.

## Contribution rules

| Rule | Detail |
| --- | --- |
| First-party HTTPS | Sponsor records under `data/sponsors/` must cite official first-party HTTPS websites only. |
| No private data | Never commit sponsor contracts, invoices, SOWs, email addresses, or unverified dollar figures. |
| Core-Register UI | Keep public sponsor pages strictly core-register UI with zero keeper art beside sponsor logos. |
| Commit sign-off | Sign off every commit with `git commit -s` for the DCO check. |
| Agent disclosure | Disclose AI agent assistance in the pull request description. |

## Local checks

```sh
npx tsc --noEmit
node tools/checks.ts --self-test
node tools/checks.ts
node scripts/validate_and_build.ts --self-test
node scripts/validate_and_build.ts --check
node --test scripts/test_sponsors.ts
node --test mcp/test-stdio.ts
node --test worker/test/worker.test.ts
```

Run `node scripts/validate_and_build.ts` to regenerate `dist/` after updating `data/sponsors/` or `rubric/tracks.json`.
