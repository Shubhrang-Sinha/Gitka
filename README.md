# Self-Hosted Collaborative Development Platform

Forgejo + Next.js + PostgreSQL/pgvector, with AI-assisted PR review, team chat and codebase Q&A. Built as a college project using an incremental SDLC model.

## Architecture

- **Forgejo** hosts the git repositories (its own SQLite database).
- **PostgreSQL + pgvector** stores users, projects, sessions, chat messages, reviews, and the codebase index.
- **Next.js app** (`web/`) is the UI and API layer. It talks to Postgres directly and to Forgejo through its REST API.

Forgejo and PostgreSQL store their data on local Docker volumes. When OpenRouter is configured, AI features send relevant repository content to the provider.

## Prerequisites

- Docker Desktop
- [Bun](https://bun.sh) 1.3+
- Git

## Setup

1. Copy `.env.example` to `.env` and set your own Postgres password.
2. Copy `web/.env.docker.example` to `web/.env.docker` so Compose can load its
   service configuration. Create the shared network once, then start PostgreSQL
   and Forgejo from the project root:
   ```
   docker network create web
   docker compose up -d db forgejo
   ```
3. Copy `web/.env.example` to `web/.env.local` and set the database URL and local demo password:
   ```
   DATABASE_URL=postgresql://devplatform:YOUR_PASSWORD@127.0.0.1:5433/devplatform
   FORGEJO_URL=http://localhost:3001
   GITKA_DEMO_PASSWORD=your_local_demo_password
   ```
5. Install dependencies, apply database migrations, and start the app:
   ```
   cd web
   bun install
   bun run migrate
   bun run seed:demo
   bun run dev
   ```
6. In a second terminal, run `cd web && bun run qa:worker` to process repository index jobs. The app runs at http://localhost:3000.

Set `OPENROUTER_API_KEY` and a tool-capable `LLM_MODEL` in `web/.env.local` for the assistant. Set `QA_EMBEDDING_MODEL` to an OpenRouter embedding model for semantic search; without it the assistant reports keyword-only retrieval. The worker must use the same environment as the web app and run continuously.

## Earl Grey theme

Docker Compose defaults Forgejo to Earl Grey using the vendored
[Earl Grey 1.0.41 stylesheet](forgejo/earl-grey/theme-earl-grey.css) and
[MIT license](forgejo/earl-grey/LICENSE). The stylesheet is pinned to
`Troplo/earl-grey@9b5769a3f10b14ffc097add553c0712e6c427ba7`.
Gitka uses the same dark palette in its own interface. Existing Forgejo
users with a saved theme can select **Earl Grey** in their appearance settings.

## Seed the demo

With Docker Compose running and `web/.env.local` configured, run these commands from `web/`:

```sh
bun run migrate
bun run seed:demo
bun run dev
```

Set `GITKA_DEMO_PASSWORD` in `web/.env.local` before running the seed. The seed
creates one demo account, `test@thapar.edu`, with the same password in Gitka
and Forgejo. It also provisions Forgejo read and write tokens in
`web/.env.local`. Restart Gitka after seeding if it was already running.

Use the credentials in `web/.env.demo.json` to sign in to each app. Keep that
file local. Gitka lists **Lantern Schedule**, backed by the private
`gitka-demo/gitka-demo` repository owned by the same demo account in Forgejo.

- **Pull requests** has an open change ready for live review and a closed change with a clearly labeled sample review. Select **Review this PR** on the open change to start a new review.
- **Team chat** starts with a welcome message from the demo owner.
- **Codebase Q&A** comes pre-indexed. Ask “What is the default lantern inspection interval?” and open the source excerpt in `src/schedule.ts`. OpenRouter enables generated answers and live model reviews. Without its key, Gitka provides keyword results and a placeholder PR reviewer.

## Codebase Q&A

Open a project and select **Codebase Q&A**. A project owner can build or refresh the index for the default branch. Members can search the indexed snapshot and see matching source excerpts. Set `OPENROUTER_API_KEY` and `LLM_MODEL` in `web/.env.local` to generate answers and optionally set `QA_EMBEDDING_MODEL` to enable semantic retrieval. Refresh the index after repository changes or changes to the embedding model.

## Health checks

- http://localhost:3000/api/health/db checks Postgres and pgvector
- http://localhost:3000/api/health/forgejo checks the Forgejo API connection

## Documentation

- [Architecture](docs/ARCHITECTURE.md): how the app is structured and how to add features
- [Contributing](CONTRIBUTING.md): git workflow, review rules and security rules

## Progress

- [x] Increment 1: Core platform (Docker, Next.js app, migrations, authentication, projects, repo viewing, member management)
- [x] Increment 2: AI PR review
- [x] Increment 3: Team chat
- [x] Increment 4: Codebase Q&A
- [x] Increment 5: Dashboard and hardening

## Forgejo account connection

Gitka users must connect a Forgejo account before accessing projects. Create a
**public** OAuth2 application in Forgejo with PKCE and register the exact callback
`http://localhost:3000/api/auth/forgejo/callback` (use your deployed Gitka URL
outside local development). Set `FORGEJO_OAUTH_CLIENT_ID`,
`FORGEJO_OAUTH_REDIRECT_URI`, and a stable 32-byte hex
`FORGEJO_TOKEN_ENCRYPTION_KEY` in `web/.env.local`; generate the latter with
`openssl rand -hex 32`. Back up this key securely: changing it makes existing
encrypted authorizations unreadable. Run `bun run migrate` and restart Gitka.

Registration creates a local login and directs users to connect or create their
Forgejo account. Existing Gitka users connect after their next login. The Forgejo
account must have the same verified email address. Forgejo controls the OAuth
consent screen and account registration; Gitka does not collect the user's
Forgejo password. Reconnecting is required after authorization is revoked.

## Docker deployment behind Caddy

The production Compose configuration runs Gitka, its Q&A worker, PostgreSQL and
Forgejo. Caddy must already be attached to an external Docker network named
`web`; create it once with `docker network create web` if it does not exist.
Only Gitka and Forgejo join that network. PostgreSQL and the worker stay on the
Compose network.

1. Copy `.env.example` to `.env`, set PostgreSQL credentials, and set
   `FORGEJO_ROOT_URL=https://forgejo.sauryagur.me/` (including the trailing slash).
2. Copy `web/.env.docker.example` to `web/.env.docker`. Set `DATABASE_URL` to
   use the same PostgreSQL credentials and database as `.env`, with host `db`
   and port `5432`; URL-encode special characters in the credentials. Fill in
   the Forgejo OAuth client ID, a stable token encryption key, tokens, webhook
   secret and OpenRouter settings as needed. Compose supplies the internal
   `FORGEJO_URL=http://forgejo:3000`; set `FORGEJO_PUBLIC_URL` to the public
   HTTPS URL and `FORGEJO_OAUTH_REDIRECT_URI` to the Gitka HTTPS callback.
   Do not change `.env.example` on the server; put configuration in `.env` and
   `web/.env.docker`, which are ignored by Git.
   The OAuth callback must use the Gitka domain, not the Forgejo domain.
   Follow the admin token instructions below before testing account creation.
3. Run `docker compose up -d --build`. The migration service waits for
   PostgreSQL and must succeed before Gitka and the worker start. Check
   `docker compose ps -a` and `docker compose logs migrate gitka qa-worker`.
4. Register a public Forgejo OAuth application with PKCE and callback
   `https://gitka.sauryagur.me/api/auth/forgejo/callback`. Configure signed
   Forgejo pull-request webhooks to reach Gitka, with the same secret as
   `FORGEJO_WEBHOOK_SECRET`. The webhook URL must be reachable from Forgejo,
   for example `http://gitka:3000/api/webhooks/forgejo` on the Compose network.
5. Add the following sites to the existing Caddyfile and reload Caddy:

   ```caddyfile
   gitka.sauryagur.me {
       reverse_proxy gitka:3000
   }

   forgejo.sauryagur.me {
       reverse_proxy forgejo:3000
   }
   ```

Point both DNS names at the server and make ports 80 and 443 reachable for
Caddy's certificate provisioning. Forgejo Git over SSH is separately exposed
on server port 2222; configure Forgejo's advertised SSH domain and port if SSH
clone URLs are required. Gitka's production session cookies require HTTPS.
The Gitka and Forgejo HTTP host ports are bound to loopback; Caddy reaches them
through the Docker network instead.

To update an existing deployment, commit and push these repository changes,
then pull on the server and run `docker compose up -d --build`. Existing
uncommitted server changes to tracked files must be reconciled before pulling;
keep the server-specific secrets in the ignored environment files. Do not remove
the Compose volumes when updating, since they contain the database and Forgejo
data. Verify the public `/api/health/db` and `/api/health/forgejo` endpoints
and test Forgejo sign-in after deployment.

### Forgejo admin token and demo checks

Gitka uses `FORGEJO_ADMIN_TOKEN` to check existing email addresses and create
Forgejo accounts during onboarding. Create a token for an existing Forgejo
**administrator** in Forgejo's Settings → Applications, with `write:admin`
and `write:user` permissions (including read access). Alternatively, with
Forgejo running, generate one on the server using the administrator's actual
username:

```sh
docker compose exec -T --user git forgejo forgejo admin user generate-access-token \
  --username YOUR_ADMIN_USERNAME --token-name gitka-onboarding \
  --scopes write:admin,read:admin,write:user,read:user --raw
```

The command prints the secret once. Put it in `web/.env.docker` as
`FORGEJO_ADMIN_TOKEN=...` using a private editor; do not commit it or paste it
into a shared terminal or chat. Restrict the file with `chmod 600 web/.env.docker`.
Recreate Gitka to load a changed environment file:

```sh
docker compose up -d --force-recreate gitka
```

Before the demo, check both public health endpoints and perform a full test
with disposable accounts: register a Gitka user with a new email, create its
Forgejo account through Gitka, connect it through OAuth, and open a project.
Also test connecting an existing Forgejo account with the same verified email.
Health checks alone do not prove that the admin token has the permissions
needed for onboarding. If provisioning fails, check `docker compose logs gitka`,
confirm that the token belongs to an administrator and has the scopes above,
and confirm the OAuth application has the exact HTTPS Gitka callback. Avoid
printing environment variables or tokens when sharing logs. If the token was
exposed, revoke it in Forgejo, generate a replacement, update the env file, and
recreate Gitka.
