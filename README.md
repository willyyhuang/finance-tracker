# Finance Tracker

A private income and expense tracker that runs in your own AWS account. You sign in with a passkey, and your data stays in your account.

![Overview dashboard with totals, charts, a spending calendar, a trip summary, budgets and cashback](docs/screenshots/overview.png)

## Demo
All screenshots use made-up data.

### Make the dashboard yours
Add, remove, reorder and resize widgets. Each can be ¼, ½ or full width.

![Customizing the dashboard](docs/screenshots/customize.png)

### See what you spent on any day
Point at or tap a day in the spending calendar, or a slice of the category chart.

![Calendar day showing its transactions](docs/screenshots/calendar.png)

### Add an entry in seconds
Press `N`. Add a cashback rate and the app works out the amount.

![Adding an expense with cashback](docs/screenshots/add.png)

### Search, filter and edit in bulk
| Transactions | Bulk edit |
|---|---|
| ![Transaction list with filters](docs/screenshots/transactions.png) | ![Several entries selected for editing](docs/screenshots/bulk-edit.png) |

### Recurring entries and invites
| Recurring | Admin |
|---|---|
| ![Recurring entries](docs/screenshots/recurring.png) | ![Admin page listing users](docs/screenshots/admin.png) |

### On your phone
| Overview | Transactions | Quick add |
|---|---|---|
| ![Overview on a phone](docs/screenshots/phone-overview.png) | ![Transactions on a phone](docs/screenshots/phone-transactions.png) | ![Adding an entry on a phone](docs/screenshots/phone-add.png) |

### Dark mode
The app follows your device's light or dark setting.

![Overview in dark mode](docs/screenshots/overview-dark.png)

## Features
- Income and expenses, with custom categories and notes
- Many currencies, totalled in one base currency
- A dashboard you can rearrange, with charts by month and year
- A spending calendar, and a spotlight on chosen categories such as a trip
- Monthly budgets, savings goals, cashback tracking and duplicate warnings
- The category fills in from your last visit to a merchant
- Weekly, bi-weekly, monthly and yearly recurring entries
- Search, filters and bulk editing
- CSV import (including Notion exports) that flags gaps for you to fix, CSV export and JSON backup
- Passkey sign-in, with an admin page to invite others
- Your choice of date format, light and dark themes, installable on a phone

## Before you start
You need:
- **An AWS account.** AWS may charge you. The app can email you a budget alert, but the alert does not stop spending.
- **[AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)**, signed in. This command must print your account:
  ```sh
  aws sts get-caller-identity
  ```
- **[Node.js](https://nodejs.org) 22.12 or newer.** Check with `node -v`.
- **A browser and device that support passkeys.**

## Set up
Run all commands from the project folder.

### 1. Get the code
```sh
git clone <your-repo-url> finance-tracker
cd finance-tracker
```

### 2. Add your settings
```sh
cp infra/config.example.ts infra/config.ts
```
Edit `infra/config.ts`. Git ignores this file.

| Setting | Meaning | Example |
|---|---|---|
| `region` | AWS region to deploy to | `ca-central-1` |
| `adminEmail` | Your sign-in email (required) | `me@mail.com` |
| `monthlyBudgetUsd` | You get an email at 80% of this amount | `5` |
| `domain` | Your own web address (optional) | `undefined` |

### 3. Build the app
```sh
(cd client && npm install && npm run build)
```

### 4. Deploy to AWS
```sh
(cd infra && npm install && npx cdk bootstrap && npx cdk deploy)
```
`bootstrap` is only needed once per account and region. When asked to approve changes, type `y`. When it finishes, note these outputs:
- `AppUrl`: the address of your app
- `UserPoolId`: needed if you lose your passkey

### 5. Sign in for the first time
1. Find the email with your temporary password. It expires after 7 days.
2. Open `AppUrl`.
3. Enter your email.
4. Open **First-time setup**, enter the temporary password and select **Continue**.
5. Select **Create passkey**.
6. Choose your base currency and time zone. The base currency locks after your first transaction.

From now on, sign in with your passkey only. Cognito requires passwords to stay enabled, so the app replaces yours with a random one that nobody sees.

## Using the app
| To do this | Do this |
|---|---|
| Add an entry | Press `N` or select **Add** |
| Rearrange the dashboard | Select the sliders button at the top right of **Overview**. Widgets can be ¼, ½ or full width. A widget grows if needed to fill its row |
| Skip picking a category | Type the merchant. The category from last time fills in |
| Add a category | Type a new name in the **Category** box, or use **Categories**, then **New** |
| Track cashback | Fill in **Cashback %** on an expense. See yearly totals in **Cashback earned** |
| Change many entries at once | **Transactions**, then **Select**, tick entries and choose **Edit** |
| See a category's entries | Point at or tap a slice or name in **Categories** |
| See a day's entries | Point at or tap a day in the **Spending calendar** box |
| Remove a category | **Categories**, then select it. **Delete** shows if nothing uses it. Otherwise **Archive** it |
| Track a trip or project | Give it its own category. In **Customize**, add **Category spotlight** and pick it |
| See a category's transactions | **Categories**, then the number next to it |
| Change how dates look | **Settings**, then **Date format** |
| Save toward a goal | In **Customize**, add **Savings goals**, then **New goal** and **Add money** |
| Delete many entries | **Transactions**, then **Select**, tick entries and choose **Delete** |
| Tidy merchant names | **Transactions**, then **Review** when names look alike |
| Sort entries | **Transactions**, then the sort box |
| Set a budget | **Categories**, then select an expense category |
| Repeat an entry | **Recurring**, then **New** |
| Import a CSV | **Transactions**, then **Import** |
| Back up everything | **Settings**, then **Everything (JSON)** |
| Install on a phone | Use your browser's **Add to Home Screen** or **Install** option |

Good to know:
- Recurring entries are added when you open the app on or after their due date.
- Imported rows that miss a date, amount, currency or category are flagged under **Needs fixing** on **Transactions**. Entries with no date or amount are left out of totals until fixed.
- Imported rows in a foreign currency need a column with the base-currency amount, or they are flagged.
- The JSON file is a copy of your data. The app cannot restore from it; CSV is the only import format.

## Add other users
The person whose email is `adminEmail` in `infra/config.ts` gets an **Admin** page. Enter an email there and select **Invite**. The new user gets a temporary password and follows **Sign in for the first time**. Each user sees only their own data.

After deploying this page for the first time, sign out and back in to see it. All users share your AWS account and bill, and you can read their data in that account.

## Feedback
Have a feature request or found a bug? [Open a GitHub issue](https://github.com/willyyhuang/finance-tracker/issues/new). Issues are public, so leave out money details.

## Update
```sh
git pull
./deploy.sh
```
`deploy.sh` installs packages, builds the app, synthesizes the stack and deploys it. It passes any options on to `cdk deploy`. It does not run `cdk bootstrap`, so do the first setup with the steps above.

Your `infra/config.ts` and data are kept.

## Custom domain (optional)
1. In AWS Certificate Manager, create a certificate for your domain in `us-east-1`.
2. In `infra/config.ts`, set:
   ```ts
   domain: { name: 'money.example.com', certificateArn: 'arn:aws:acm:us-east-1:...' } as { name: string; certificateArn: string } | undefined,
   ```
3. Run `(cd infra && npx cdk deploy)`.
4. At your DNS provider, add a CNAME from your domain to the `CloudFrontDomain` output.

Passkeys belong to one address. After changing it, follow **Lost passkey** below.

## Lost passkey
1. Set a new temporary password. It needs upper and lower case letters, a number and a symbol.
   ```sh
   aws cognito-idp admin-set-user-password --user-pool-id <UserPoolId> \
     --username <email> --password '<temporary>' --no-permanent --region <region>
   ```
2. Repeat **Sign in for the first time**.
3. Delete the old passkey from your password manager.

The old passkey stays registered in Cognito until you remove it with the `DeleteWebAuthnCredential` API.

## Uninstall
```sh
(cd infra && npx cdk destroy)
```
This keeps your database, user pool, website bucket and logs, so you do not lose data by mistake. To remove them, delete them in the AWS console. The database and user pool need deletion protection turned off first.

## Development
| Folder | Contents |
|---|---|
| `client/` | React app (Vite) |
| `client/demo/` | The app with made-up data, for local work |
| `infra/` | AWS CDK stack and Lambda API |
| `docs/` | [Design notes](docs/design.md) |

```sh
npm run setup   # install everything and create infra/config.ts if missing
npm run dev     # open the app with made-up data, no AWS or sign-in needed
npm run check   # lint, type check and unit tests
```

| Command | What it does |
|---|---|
| `npm run lint` | Lints with [oxlint](https://oxc.rs/docs/guide/usage/linter) |
| `npm run lint:fix` | Fixes what it safely can |
| `npm run build` | Builds the app |
| `npm run deploy` | Runs `deploy.sh` |

Demo data resets when you reload. Sign-in does not work on `localhost`, because passkeys are tied to the deployed address.
