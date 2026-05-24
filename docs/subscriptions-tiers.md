# Subscriptions, Tiers & Plans

## Mental Model

**Tier** = what the PSI _can do_ (capabilities, yes/no).
**Plan** = commercial product with price and limits (how much).

Multiple plans can point to the same tier. This allows promotional plans (Early Adopter,
annual) without duplicating feature definitions.

## Tiers

| Tier | Access | Who uses it |
|---|---|---|
| `full` | Everything enabled | Beta, Trial, Pro active |
| `restricted` | Free permanent (with limits) | Free plan, expired Pro |
| `blocked` | Only "renew subscription" screen | Extended delinquency |

## Plans (initial)

| Plan | Tier | Price | Period |
|---|---|---|---|
| Anima Beta | full | R$ 0 | Open |
| Anima Pro Mensal | full | R$ 49.90 | Monthly |
| Anima Pro Early Adopter | full | TBD (30% off = R$ 34.93) | Monthly |
| Anima Free | restricted | R$ 0 | Open |

## Feature Keys (tier `full`)

```json
["patients.unlimited", "consultations.unlimited", "google_calendar.sync",
 "asaas.integration", "prontuario.access", "reports.full_history", "branding.remove_anima"]
```

## Subscription Lifecycle

```
beta → (60-day notice) → trial (30d) → active (Pro) or active (Free)
```

Every professional has a subscription record from day one. No professional exists without one.

## Backend Authorization

Feature checks happen in `FeatureGuard`, which runs before any controller:

```typescript
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature('prontuario.access')
@Get(':id')
getClinicalNote(...) { ... }
```

Frontend may call `GET /me/permissions` to get the feature list for UI hints.
The backend always re-validates on every request — frontend is a hint, not a gate.
