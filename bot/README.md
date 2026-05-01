# koec-bot

Telegram bot wrapping `submit.py` for monthly meter readings on koec.com.ua.

## Architecture

```text
Telegram -> telegraf (Node) -> child_process -> python3 submit.py -> koec.com.ua
```

Pure state machine and parsers in `lib/`, telegraf adapter in `index.js`. State is in-memory per chat_id (no persistence - bot restart resets to IDLE; nothing submits without explicit ✓).

## Local development

```bash
cd bot
cp .env.example .env
# edit .env: set BOT_TOKEN, KOEC_ACCOUNT, KOEC_SCRIPT_PATH=$PWD/../submit.py
# leave ALLOWED_CHAT_IDS empty for bootstrap
npm install
npm test
npm start
```

Send `/start` to your bot - it prints your `chat_id` to stdout. Add it to `ALLOWED_CHAT_IDS` and restart.

## Deploy to NAS (Docker)

```bash
git clone <repo> ~/koec-meter-bot
cd ~/koec-meter-bot/bot
cp .env.example .env
# edit .env: BOT_TOKEN, KOEC_ACCOUNT (real)
docker compose up -d --build
docker compose logs -f       # find your chat_id when you /start
# add chat_id to .env:
nano .env                    # ALLOWED_CHAT_IDS=12345678
docker compose restart
```

Updates: `git pull && docker compose up -d --build`.

## Environment variables

| Var | Required | Default | Notes |
|-----|----------|---------|-------|
| `BOT_TOKEN` | yes | - | from @BotFather |
| `ALLOWED_CHAT_IDS` | no | empty (bootstrap) | CSV of chat_id; empty = log all incoming |
| `KOEC_ACCOUNT` | yes | `499999999` (invalid dev default in submit.py) | real 9-digit account |
| `KOEC_SCRIPT_PATH` | no | `/app/submit.py` | path to submit.py |
| `KOEC_LOG_PATH` | no | `<script_dir>/log.txt` | written by submit.py |
| `SUBMIT_TIMEOUT_MS` | no | `30000` | child kill timeout |

## Files

| File | Responsibility |
|------|----------------|
| `lib/state.js` | Pure state machine: `(ctx, event) -> {newCtx, replies, commands}` |
| `lib/parsers.js` | Parse stdout of `submit.py --check` and `--yes` |
| `lib/runner.js` | Spawn `python3 submit.py`, capture output, enforce timeout |
| `index.js` | Telegraf init, allowlist, per-chat lock, dispatcher |

## Troubleshooting

- **Bot doesn't respond after restart**: check `docker compose logs koec-bot`. If you see `BOOTSTRAP (open)` but no `[unknown chat]` lines when you message it - token wrong.
- **Reading rejected**: server says no - see "✗ Показники не прийнято" with reasons. Common: `< previous reading`, abnormal increase. The bot only forwards what `submit.py` returns.
- **Always says "Сервер не знайшов рахунок 499999999"**: `KOEC_ACCOUNT` not propagated. Check `.env` and `docker compose config`.
- **Bot crashes on /start**: most likely `BOT_TOKEN` wrong format. Check `@BotFather`.
