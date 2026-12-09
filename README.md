# Chamnay

A phone-friendly budget planner prototype for students. The dashboard includes expense entry, editing, deletion, and a monthly spending summary.

## Stack

- React 19 and TypeScript
- Vite 8
- Tailwind CSS 4
- React Router 7
- shadcn/ui component conventions, with app-owned components in `src/components/ui`

## Requirements

Use Node.js 20.19 or newer (or 22.12 or newer) and npm.

## Getting started

```sh
npm install
npm run dev
```

## Checks

```sh
npm run typecheck
npm test
npm run lint
npm run build
```

Home and Spending use the same transaction ledger. Adding, editing, or deleting an expense on either page updates both pages' monthly spending totals and the Home balance. The Monthly plan starts at $500.00 and can be edited from Home; changing it updates the Budget used percentage. In Settings, you can change the demo profile's display name, username, and picture, and set a positive low-balance threshold or turn the alert off. Home shows the alert whenever the current balance is below the threshold, including after income or expense changes. A new ledger starts empty with a $0.00 available balance and saves changes in this browser's local storage. Previously saved, untouched sample ledgers reset to $0.00; ledgers with personal entries keep their balance. There is no account or server sync.
