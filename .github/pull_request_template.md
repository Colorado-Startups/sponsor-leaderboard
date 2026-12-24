# Pull request

Card: PVTI_...

## Summary

| What changed | Why |
| --- | --- |
|  |  |

## Gate results

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` |  |
| `node tools/checks.ts --self-test` |  |
| `node tools/checks.ts` |  |
| `node scripts/validate_and_build.ts --self-test` |  |
| `node scripts/validate_and_build.ts --check` |  |
| `node --test scripts/test_sponsors.ts` |  |
| `node --test mcp/test-stdio.ts` |  |
| `node --test worker/test/worker.test.ts` |  |

## Public-safety checklist

- [ ] No raw sponsor contracts, invoices, contact data, or secrets
- [ ] No banned aggregator or profile sources
- [ ] No em dashes or en dashes
- [ ] Colorado is spelled out in prose
- [ ] Core-Register UI only (zero keeper art beside sponsor logos)
- [ ] Sponsorus is disclosed as an AI-powered Hero Agent run by Colorado Startups wherever it appears

## Agent disclosure

- [ ] An AI agent helped with this pull request, or no AI agent was used
