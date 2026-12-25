# 📊 Dual-Pillar Scoring

Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.

```mermaid
flowchart LR
  L1["Layer 1: Verified Sponsor Directory (A to Z, unranked)"] --> Q["2D Dollars x Impact Karma Standings"]
  L2["Layer 2: Past-Year Verified Amount Sponsored ($) (March -> April, 90d purge)"] --> Q
  L3["Layer 3: Impact Karma (7 criteria, C=3.0, m=10, 24m decay, N>=5 top-public)"] --> Q
  classDef blue fill:#DBEAFE,stroke:#2563EB,color:#1E3A8A
  classDef green fill:#DCFCE7,stroke:#16A34A,color:#14532D
  class L1,L2,L3 blue
  class Q green
```

## 💰 Pillar 1: Past-Year Verified Amount Sponsored (`$`)

| Rule | Policy |
| --- | --- |
| Window | Past year (rolling twelve months) of verified cash and documented program sponsorship dollars into Colorado startup programs and events |
| Intake month | March via private Cloudflare D1 intake |
| Reveal month | Early April after maintainer verifies qualifying sponsorship receipts |
| Raw retention | All private contracts, invoices, and intake sheets purge `90` days after publication ([`promote-submissions.md`](https://github.com/Colorado-Startups/website/blob/main/ops/runbooks/promote-submissions.md)) |
| Git boundary | Zero raw contracts, invoices, or unverified sponsorship totals ever enter this repository |

## ⭐ Pillar 2: Impact Karma (7 Criteria)

| Parameter | Value | Purpose |
| --- | ---: | --- |
| Prior Mean (`C`) | `3.00` | Fixed midpoint so hidden caution rows never shift public standings |
| Shrinkage Weight (`m`) | `10` | Dampens small sample spikes |
| Recency Half-Life | `24` months | Exponential time decay (`0.5^(months/24)`) keeps scores current |
| Public Quorum (`N`) | `5` | Minimum verified ratings required before any tier publishes |
| Visibility Mode | `top-public` | Top `3` positive tiers publish; `< 2.80` tiers stay member-gated on Guildalf |
| Verification | `Account + Turnstile` | Verified Colorado Startups account plus Cloudflare Turnstile |
| Rate Anchor & Quest Hook | `#rate-karma` | `karma-sponsors` (`karma_sponsors` in D1) at `https://coloradostartups.org/sponsor-leaderboard/rate/#rate-karma`; verified Colorado Startups account required (one active rating per sponsor per account, updatable anytime) |

### Seven Impact Karma Criteria (`sum = 1.00`)

| Criterion ID | Label | Weight |
| --- | --- | ---: |
| `founder_value` | Direct Founder Value & Perks | `0.20` |
| `program_backing` | Year-Round Event & Program Backing | `0.20` |
| `low_pitch_respect` | Zero-Spam & Low-Pitch Respect | `0.15` |
| `grassroots_commitment` | World Impact, Goodwill & Grassroots Benefit | `0.15` |
| `mentor_access` | Access to Mentors & Resources | `0.10` |
| `regional_reach` | Inclusivity Across Colorado Regions | `0.10` |
| `reliability` | Follow-Through & Reliability | `0.10` |

### Five Karma Tiers

| Tier ID | Label | Score range | Public in `top-public` |
| --- | --- | --- | --- |
| `peak-backer` | Peak Backer | `4.30` to `5.00` | Yes |
| `basecamp-ally` | Basecamp Ally | `3.60` to `4.29` | Yes |
| `trail-partner` | Trail Partner | `2.80` to `3.59` | Yes |
| `rocky-path` | Rocky Path | `2.00` to `2.79` | No (member-gated) |
| `greedy-goblin` | Greedy Goblin | `1.00` to `1.99` | No (member-gated) |
