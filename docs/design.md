# Finance Tracker: Design Notes

## Goal
A self-deployed income and expense tracker to replace Notion. Each person deploys their own AWS stack, and can invite others to it. Audience: people comfortable with a terminal.

## Decisions
- AWS with CDK (TypeScript), React front end
- DynamoDB over Aurora DSQL, for simpler infrastructure
- Load all data into the browser; filtering, totals and graphs happen there
- No exchange rate fetching; base-currency amounts are typed in
- No refund type; edit or delete the original entry

## Features (v1)
- Add, edit and delete income and expenses, with notes
- Custom categories (delete if unused, otherwise archive)
- Multiple currencies with a single base-currency total
- Dashboard widgets and graphs by month and year
- CSV import (including Notion) and full export

- Recurring entries, monthly budgets per category, duplicate warnings

## Architecture
```mermaid
flowchart TD
  CDK[Terminal: cdk deploy] --> AWS[Your AWS stack]
  B[Browser: React] --> CF[CloudFront] --> S3[S3: app files]
  B --> C[Cognito: login]
  B --> API[API Gateway: checks token] --> L[Lambda: CRUD] --> D[(DynamoDB)]
  BU[AWS Budgets: cost alert]
```

## Schema
One table. Every item has `PK = USER#<cognito sub>`.

| Item | SK |
|---|---|
| Transaction | `TX#<id>` |
| Category | `CAT#<id>` |
| Settings | `SETTINGS` |
| Dashboard | `DASHBOARD` |
| Recurring entry | `REC#<id>` |
| Budget | `BUD#<categoryId>` |
| Savings goal | `GOAL#<id>` |

**Transaction**

| Field | Type | Notes |
|---|---|---|
| id | string | ULID |
| type | string | `income` or `expense` |
| date | string | `YYYY-MM-DD` |
| amount | number | Positive integer, smallest currency unit |
| currency | string | e.g. `CAD`, `JPY` |
| baseAmount | number | Required; auto-filled for base currency |
| categoryId | string | Points to a category |
| source | string | Merchant or payer |
| note | string | Optional |
| missing | string[] | Set by import: `date`, `amount`, `baseAmount`, `currency`, `category`. A listed date is `''` and a listed amount is `0` |
| cashbackRate | number | Optional percent, expenses only. The amount is `baseAmount` × rate, rounded |
| createdAt, updatedAt | string | ISO timestamps |
| version | number | Blocks stale edits |

**Category:** `id`, `name`, `type`, `color`, `archived`

**Recurring:** the transaction fields without `date`, plus `frequency` (`weekly`, `biweekly`, `monthly`, `yearly`), `startDate`, `nextDate`, `active`. The browser posts due entries with the ID `r_<recurringId>_<date>`, so each is created once.

**Goal:** `name`, `target`, `saved` (updated by hand), `targetDate`

**Budget:** `amount`, a monthly limit in the base currency

**Settings:** `baseCurrency`, `timezone`, `dateFormat`, `distinctMerchants` (look-alike names the user chose to keep apart), `schemaVersion`. Lock the base currency once transactions exist.

**Dashboard:** `version`, `widgets[]`, where each widget has `id`, `type`, `size` (`quarter`, `half` or `full`) and `config`. Array order is display order.

## Configuration
**DynamoDB**
- Keys: `PK`, `SK` (strings), no indexes
- On-demand billing
- Point-in-time recovery and deletion protection on, removal policy `RETAIN`
- Default encryption; streams and TTL off

**Cognito**
- Public sign-up off; deployer's user created from their email
- That user is in the `admins` group and can invite others from the **Admin** page (`GET|POST /admin/users`, a separate Lambda that can only list and create users)
- Passkey sign-in, no MFA codes; a temporary password is used once for setup
- `RETAIN` and deletion protection (data is keyed by the user's `sub`)

**Deployment**
- `cdk bootstrap`, then `cdk deploy`, which prints the app URL
- Config file: region, admin email, budget alert amount
- CloudFront URL by default, custom domain optional

**API**
- `GET /items`, `PUT|DELETE /items/{kind}/{id}`, `POST /import` (up to 100 new transactions)
- Settings and the dashboard cannot be deleted. A category can be deleted only if no transaction or recurring entry uses it; otherwise archive it
- Follow `LastEvaluatedKey` when loading (1 MB per query page)
- Check `version` on every edit

## Front end
- Backend is the source of truth; cache in IndexedDB (TanStack Query)
- Keep calculations in pure, tested functions
- Store relative ranges such as `thisMonth`
- Skip unknown widget types; provide a default layout
- Installable web app with quick add

## Widgets
- **Default set:** monthly cards, income vs. expenses, category breakdown, saving rate trend, recent transactions, quick add
- **Also available:** category over time, top merchants, month-to-date pace, year over year, biggest purchases, spending calendar, foreign spending, budgets and recurring

## Open question
- Track account balances and transfers, or only income and expenses?
