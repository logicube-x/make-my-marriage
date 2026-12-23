# Make My Marriage

A shared wedding planner for Indian weddings. The public homepage includes an interactive
dashboard preview with sample data. Sign-in and planning links stay on the homepage.
It runs without environment variables, database access or external service credentials.

## Run locally

Use Node.js 24.x and pnpm 12.30.1. If you use nvm, run `nvm use` from the repository root
to select the version in `.nvmrc` once installed. Check your runtime with `node --version`.

From the repository root, use npm's runner to run the pinned pnpm version without a global install.

```sh
npm exec --yes --package=pnpm@12.30.1 -- pnpm install --frozen-lockfile
npm exec --yes --package=pnpm@12.30.1 -- pnpm dev
```

If pnpm 12.30.1 is already on your PATH, the shorter equivalents are
`pnpm install --frozen-lockfile` and `pnpm dev`.

Open [localhost:3000](http://localhost:3000) or use the address printed by Next.js.
Stop the development server with Ctrl+C.

## Commands

Use the npm runner prefix above for any command if pnpm is unavailable on your PATH.

| Command             | Purpose                                                                       |
| ------------------- | ----------------------------------------------------------------------------- |
| `pnpm dev`          | Start the development server with live updates                                |
| `pnpm lint`         | Run the Next.js and TypeScript ESLint rules with zero warnings allowed        |
| `pnpm typecheck`    | Generate Next.js route types and check TypeScript without emitting JavaScript |
| `pnpm format:check` | Check formatting without changing files                                       |
| `pnpm format`       | Format source, root guides and configuration with Prettier                    |
| `pnpm build`        | Create the production build                                                   |
| `pnpm start`        | Serve a completed production build locally                                    |

Run the format check, linter, type check and build before submitting changes.
Keep `pnpm-lock.yaml` with dependency changes. Prettier skips `docs/` and generated files.

## Project layout

- `src/app/layout.tsx` sets document metadata and imports the global CSS using the `@/` alias.
- `src/app/page.tsx` renders the homepage at `/` using `src/modules/home/components`.
- `public/home` contains the wedding photos. Fonts and their licenses are in `src/styles/fonts`.
- `src/styles/globals.css` loads Tailwind CSS and scopes its source scan to `src/`.
- [AGENTS.md](AGENTS.md) describes the modular monolith, coding conventions and checks.
- [Product requirements](docs/PRD.md), [system design](docs/SYSTEM_DESIGN.md),
  [database design](docs/DB_DESIGN.md) and [API design](docs/API_DESIGN.md) describe
  the planned application. Feature modules and integrations will be added incrementally.
