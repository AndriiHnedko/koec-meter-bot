import 'dotenv/config';
import { Telegraf, Markup } from 'telegraf';
import {
  transition,
  initialContext,
  BUTTONS,
  KEYBOARDS,
} from './lib/state.js';
import { parseCheckOutput, parseSubmitOutput } from './lib/parsers.js';
import { runCheck, runSubmit } from './lib/runner.js';
import { isAllowed, parseAllowedChatIds, shouldLogBootstrapChat } from './lib/access.js';

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error('BOT_TOKEN is required');
  process.exit(1);
}

const ALLOWED = parseAllowedChatIds(process.env.ALLOWED_CHAT_IDS);

const bot = new Telegraf(BOT_TOKEN);
const contexts = new Map();
const locks = new Map();

const KEYBOARD_FOR = {
  [KEYBOARDS.MAIN]: Markup.keyboard([[BUTTONS.SUBMIT], [BUTTONS.CHECK]]).resize().reply_markup,
  [KEYBOARDS.CANCEL]: Markup.keyboard([[BUTTONS.CANCEL]]).resize().reply_markup,
  [KEYBOARDS.CONFIRM]: Markup.keyboard([[BUTTONS.CONFIRM, BUTTONS.CANCEL]]).resize().reply_markup,
};

function logUnknown(ctx) {
  const chatId = ctx.chat.id;
  const username = ctx.from?.username || '?';
  const text = JSON.stringify(ctx.message?.text || '');
  console.log(`[unknown chat] from=${chatId} username=@${username} text=${text}`);
}

function withLock(chatId, fn) {
  const prev = locks.get(chatId) || Promise.resolve();
  const next = prev.then(fn).catch((err) => {
    console.error(`error for chat ${chatId}:`, err);
  });
  locks.set(chatId, next);
  return next;
}

async function processEvent(tgCtx, chatId, event) {
  const current = contexts.get(chatId) || initialContext();
  const { newCtx, replies, commands } = transition(current, event);
  contexts.set(chatId, newCtx);

  for (const reply of replies) {
    await tgCtx.reply(reply.text, { reply_markup: KEYBOARD_FOR[reply.keyboard] });
  }

  for (const cmd of commands) {
    let resultEvent;
    try {
      if (cmd.type === 'RUN_CHECK') {
        const r = await runCheck();
        if (r.exitCode === 0) {
          const { address, zones } = parseCheckOutput(r.stdout);
          resultEvent = { type: 'CHECK_RESULT', ok: true, address, zones };
        } else {
          const errMsg = r.timedOut
            ? 'таймаут запиту'
            : r.stderr.trim().split('\n').pop() || 'невідома помилка';
          resultEvent = { type: 'CHECK_RESULT', ok: false, error: errMsg };
        }
      } else if (cmd.type === 'RUN_SUBMIT') {
        const r = await runSubmit(cmd.reading);
        if (r.exitCode === 0) {
          resultEvent = { type: 'SUBMIT_RESULT', ok: true };
        } else if (r.exitCode === 1) {
          const { ok, message } = parseSubmitOutput(r.stdout);
          resultEvent = { type: 'SUBMIT_RESULT', ok, message };
        } else {
          const errMsg = r.timedOut
            ? 'таймаут запиту'
            : r.stderr.trim().split('\n').pop() || 'невідома помилка';
          resultEvent = { type: 'SUBMIT_RESULT', ok: null, error: errMsg };
        }
      }
    } catch (err) {
      const fallbackType = cmd.type === 'RUN_CHECK' ? 'CHECK_RESULT' : 'SUBMIT_RESULT';
      resultEvent = {
        type: fallbackType,
        ok: cmd.type === 'RUN_CHECK' ? false : null,
        error: err.message,
      };
    }

    await processEvent(tgCtx, chatId, resultEvent);
  }
}

bot.start(async (tgCtx) => {
  const chatId = tgCtx.chat.id;
  if (shouldLogBootstrapChat(ALLOWED)) logUnknown(tgCtx);
  if (!isAllowed(ALLOWED, chatId)) {
    return;
  }
  contexts.set(chatId, initialContext());
  await tgCtx.reply('Привіт! Обери дію:', {
    reply_markup: KEYBOARD_FOR[KEYBOARDS.MAIN],
  });
});

bot.on('text', async (tgCtx) => {
  const chatId = tgCtx.chat.id;
  if (shouldLogBootstrapChat(ALLOWED)) logUnknown(tgCtx);
  if (!isAllowed(ALLOWED, chatId)) {
    return;
  }
  await withLock(chatId, async () => {
    const text = tgCtx.message.text;
    let event;
    if (Object.values(BUTTONS).includes(text)) {
      event = { type: 'USER_BUTTON', button: text };
    } else {
      event = { type: 'USER_TEXT', text };
    }
    await processEvent(tgCtx, chatId, event);
  });
});

bot.launch().then(() => {
  const allowMsg =
    ALLOWED.size === 0
      ? 'BOOTSTRAP (open, all chats logged)'
      : Array.from(ALLOWED).join(',');
  console.log(`koec-bot started (allowlist: ${allowMsg})`);
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
