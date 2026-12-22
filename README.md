# PetCare

PetCare uses Next.js, Prisma and PostgreSQL to manage pet daycare records. Use Node.js 22, the version in `.nvmrc`.

## Run locally with an existing database

1. Run `npm install`. If you do not already have a local `.env`, copy `.envTemplate` to `.env` and fill in the settings.
2. Start the PostgreSQL server that contains your data. When using local PostgreSQL on port 5432, leave the Docker database stopped.
3. Run `npx prisma migrate status` to verify that Prisma can reach the expected database. Use `npx prisma migrate deploy` to apply pending migrations.
4. Run `npm run dev` and open [PetCare](http://localhost:3000).

## View the database in TablePlus

Open a PostgreSQL connection with the same host, port, database and user as `DATABASE_URL` in `.env`. The local PetCare setup uses `localhost`, port `5432`, database `petShop` (case-sensitive) and user `postgres`. Use the password from your local settings.

Reconnect or refresh the database list after restoring a database. Select `petShop` and open the `public` schema to see `User`, `Pet` and `_prisma_migrations`.

## Docker alternative

Older versions kept this data in `postgres/`. To keep an existing database, stop the service and run `mv postgres .postgres-data` once.

The Compose service runs PostgreSQL 15 and mounts the local `.postgres-data/` directory, which git ignores. It stores data separately from Homebrew PostgreSQL. Both servers default to port 5432. Changes to one database do not sync to the other.

For a Docker setup, ensure the port is available and the connection settings match `DB_USER`, `DB_NAME` and `DB_PASSWORD`. Run `docker compose up -d postgres-db` and check migration status before applying migrations.

**Do not run `npx prisma db seed` on a database you want to keep.** The seed script deletes all existing pet and user records before loading sample data.

## Checkout demo

With `npm run dev`, sign in to an account without lifetime access and open `/payment`. Choose **Continue to checkout** and select an approved or declined sample card. The $199.99 total is illustrative. The simulation never contacts Stripe or collects card details.

An approved test payment unlocks the dashboard for this account, and the next login goes straight to it. The account’s paid status stays unchanged. Pet changes in the signed-in dashboard still use the configured database.

Set `PETCARE_DEMO_CHECKOUT=false` and restart development to test a real Stripe integration with valid credentials.

A live site uses Stripe unless you set `PETCARE_DEMO_CHECKOUT=true`. Set it only for a public demo, because every account can then get free access. Turning it off locks those accounts again until they pay. The Stripe variables are not needed in that case. Redeploy after you change it, because the value is fixed when the site is built.

## Visits and Paw Assistant

Run `npx prisma generate` and `npx prisma migrate deploy` after updating from the original roster. Restart any running development server to load the new client. This migration uses the old profile creation date as the start of each imported open visit and saves the current care notes. It cannot recover previously deleted profiles.

On the dashboard, **Check in** creates a profile. For a returning guest, select **All pets**, choose a profile and click **Check in again**. **Check out** closes the current visit. **Visit history**, **Care history** and **Activity** show visits, versions of care notes and the source of each change. The dashboard loads the 30 latest visits and changes for each pet. **Show all history** loads the rest for one pet.

Open **Paw Assistant** in the lower right corner. Local mode recognizes common English requests, including the following.

- “Who’s here?” or “Give me a summary of today’s guests.”
- “Who owns Luna?” or “When was Luna’s last visit?”
- “Which pets have dietary restrictions?” searches current notes by keyword. Verify the notes before acting.
- “Update Luna’s age to 4 and owner to Sam.” Then try “Rename her to Luna Belle.”
- “Set Luna’s age to 6 months.” Ages can also be “2.5”, “1/2 year” or “1 year and 7 months”.
- “Add a note for Luna: Bring water.” or “Remove note for Luna: Bring water.”
- “Check in Max, a 3-year-old dog owned by John.” Follow the prompts for missing details.
- “Check out Max.”

Paw saves profile edits and check-ins immediately. Only checkout requires approval. **Confirm checkout** ends the current visit. **Cancel** or a new message dismisses a pending checkout. If the profile changed, send a fresh request. The **Activity** log identifies assistant changes. You can inspect the account’s records in TablePlus under `Pet`, `Visit`, `Activity` and `ChatTurn`.

### Paw’s LangChain tools

The agent [definition](src/lib/assistant/definition.ts) sets Paw’s role and instructions. The [tool registry](src/lib/assistant/tools.ts) defines a strict input schema for each operation. The [agent](src/lib/assistant/agent.ts) selects one tool per message and resolves follow-ups against the previous pet. A single update can change several fields.

| Task | Tools |
| --- | --- |
| Find guests and review visits | `list_checked_in`, `list_all_pets`, `daily_summary`, `search_pets`, `query_pets`, `get_pet`, `get_pet_history` |
| Edit name, age, owner, photo or notes | `update_pet` |
| Append or remove one exact line of notes | `add_care_note`, `remove_care_note` |
| Create a profile or start a return visit | `check_in_pet`, `supply_checkin_details` (during a check-in) |
| Request a departure | `request_checkout` |
| Drop the current request | `cancel_request` |
| Show examples | `show_help` |

The [server action](src/actions/assistant.ts) binds the tools to the signed-in account. Each write uses the same version checks as the dashboard. The change, activity entry and chat response commit together. The agent has no tool to confirm checkout, delete profiles, erase history or run arbitrary SQL. Removing a note preserves its history and requires another note to remain.

### Optional OpenAI interpretation

Local mode is the default. To enable [OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling/), set `PAW_ASSISTANT_MODE=openai` and `OPENAI_API_KEY` in the server environment and restart Next.js. OpenAI mode uses [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) by default. Set `OPENAI_MODEL` to override it. API usage may incur charges.

Each chat is one row in `ChatSession`. **New chat** starts a fresh one, and **Archive** lists the others so anyone signed in to the account can continue them. An unfinished check-in continues where it stopped. A checkout request expires after 15 minutes.

In OpenAI mode the app sends the newest message, up to 20 earlier exchanges of the open chat, tool definitions and the name of any missing check-in field with storage disabled on the Responses request. Messages can contain personal details. For a question, a second request sends the lookup result and the matched pets’ names, owners, ages, visit status and care notes, so the model can word a natural answer. Pets that do not match, photo links and other chats stay on the server. If more than 60 pets match, or the second request fails, Paw shows its standard answer. Edits, check-ins and checkouts always use exact standard text. In OpenAI mode the model judges what a message means. The server still checks that the user typed each new value in this chat, and that the user named the pet or the chat showed it, before it saves. Local mode uses a rule-based English parser with the same tools, except `query_pets`. That tool answers comparisons such as “Who is the oldest pet?” and needs OpenAI mode.

If OpenAI is down, out of credit or rate limited, Paw says it is not available and asks the visitor to contact the administrator. It changes nothing and does not switch to local mode. The server log has the HTTP status and error code.

Each visitor can use up to $0.50 of OpenAI calls in 24 hours. The `AssistantUsage` table counts spend for the account and for the network address, and either one can reach the cap. Signing out does not reset it. Addresses are stored as keyed hashes and removed after the 24 hours. The app reads the last `X-Forwarded-For` value, so run it behind a proxy that sets this header. The cap uses GPT-6 Luna prices. For another model, set `OPENAI_INPUT_PRICE` and `OPENAI_OUTPUT_PRICE` in US dollars per million tokens. Set a monthly limit in the OpenAI dashboard too, because the cap is per visitor and not for the whole site.

Run `npm test` to check types and run the assistant and sign-in tests. They need no database and make no OpenAI calls.
