# koec-meter-bot

Telegram bot and Python helper for submitting monthly electricity meter readings to koec.com.ua.

## What It Does

- Checks the configured KOEC account and returns the address and meter zone count.
- Collects a new meter reading through a Telegram reply-keyboard flow.
- Shows a preview before submission.
- Submits only after explicit confirmation.
- Runs locally with Node.js/Python or on a NAS through Docker Compose.

## Project Layout

```text
submit.py              # Python script that talks to koec.com.ua
test_submit.py         # Python unit tests
bot/                   # Telegram bot wrapper
  index.js
  lib/
  test/
  Dockerfile
  docker-compose.yml
```

## Configuration

The account number and bot token are configured through environment variables. Do not commit real values.

For local Python script usage:

```bash
export KOEC_ACCOUNT=4XXXXXXXX
python3 submit.py --check
python3 submit.py 1500
python3 submit.py --yes 1500
```

For the Telegram bot, copy and edit:

```bash
cd bot
cp .env.example .env
```

## Telegram Bot

Local run:

```bash
cd bot
npm install
npm test
npm start
```

Docker/NAS run:

```bash
cd bot
docker compose up -d --build
docker compose logs -f
```

See [bot/README.md](bot/README.md) for full bot setup, allowlist bootstrap, and troubleshooting.

## Tests

```bash
python3 -m unittest test_submit -v
cd bot && npm test
```

## Logs

Submissions are written to `log.txt` by default, or to `KOEC_LOG_PATH` when configured. Logs are ignored by Git.
