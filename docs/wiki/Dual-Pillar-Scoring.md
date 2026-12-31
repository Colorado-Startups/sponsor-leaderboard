# 📊 Dual-Pillar Scoring

Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.

```mermaid
flowchart LR
  L1["Layer 1: Verified Sponsor Directory (A to Z, unranked)"] --> Q["2D Dollars x Impact Karma Standings"]
  L2["Layer 2: Past-Year Verified Amount Sponsored ($) (March -> April, 90d purge)"] --> Q
  L3["Layer 3: Impact Karma (7 criteria, C=3.0, m=10, 24m decay, N>=5 full-public)"] --> Q
  classDef blue fill:#DBEAFE,stroke:#2563EB,color:#1E3A8A
  classDef green fill:#DCFCE7,stroke:#16A34A,color:#14532D
  class L1,L2,L3 blue
  class Q green
```

## 💰 Pillar 1: Past-Year Verified Amount Sponsored (`$`)

| Rule | Policy |
| --- | --- |
| Window | Past year (rolling twelve months) of verified cash dollars supporting Colorado startup programs and events (including verified Colorado Startups underwriting via Glider 501(c)(3) or GitHub Sponsors) |
| Intake fields (`coloradostartups.org`) | `past_year_sponsored_usd` (cash, ranked; enter `0` if 100% in-kind) and optional `in_kind_value_usd` (verified founder-redeemed perk value, never unredeemed pool caps; displayed separately as a companion badge) |
| Colorado Startups showcase | Top verified Colorado Startups cash underwriters and verified founder-redeemed perk partners are also featured on `coloradostartups.org/sponsors/` linking to their Leaderboard profile; zero Impact Karma override |
| Intake month | March via private Cloudflare D1 intake (`/sponsor-leaderboard/nominate/`) |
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
| Visibility Mode | `full-public` | All `5` tiers publish openly at `N >= 5` verified ratings with zero sponsor override |
| Verification | `Account + Turnstile` | Verified Colorado Startups account plus Cloudflare Turnstile |
| Rate Anchor & Quest Hook | `#rate-karma` | `karma-sponsors` (`karma_sponsors` in D1) at `https://coloradostartups.org/sponsor-leaderboard/rate/#rate-karma`; verified Colorado Startups account required (one active rating per sponsor per account, updatable anytime) |

### Seven Impact Karma Criteria (`sum = 1.00`)

| Criterion ID | Label | 1 to 5 Scale | Weight |
| --- | --- | --- | ---: |
| `founder_value` | Real Founder Perks | 1: Swag nobody wants · 5: Meaningful credits, cash, or space | `0.20` |
| `program_backing` | Year-Round Backing | 1: One banner drop · 5: Shows up all year long | `0.20` |
| `low_pitch_respect` | Zero-Spam Respect | 1: Cold-pitch ambush · 5: Supports the room, never spams | `0.15` |
| `grassroots_commitment` | Grassroots Heart | 1: Logo-only PR play · 5: Genuinely backs local builders | `0.15` |
| `mentor_access` | Beyond-the-Check Access | 1: Check only · 5: Brings experts and warm intros | `0.10` |
| `regional_reach` | Statewide Love | 1: One zip code only · 5: Reaches across Colorado regions | `0.10` |
| `reliability` | Keeps Promises | 1: Chasing invoices · 5: Delivers on time, every time | `0.10` |

### Five Karma Tiers

| Tier ID | Label | Mascot | Score range | Public in `full-public` |
| --- | --- | --- | --- | --- |
| `peak-backer` | Patron Titan | Titan | `4.30` to `5.00` | Yes |
| `basecamp-ally` | Perks Dwarf | Dwarf | `3.60` to `4.29` | Yes |
| `trail-partner` | Event Gnome | Gnome | `2.80` to `3.59` | Yes |
| `rocky-path` | Banner Gremlin | Gremlin | `2.00` to `2.79` | Yes |
| `greedy-goblin` | Spam Goblin | Goblin | `1.00` to `1.99` | Yes |
