export const STATES = {
  IDLE: 'IDLE',
  AWAITING_READING: 'AWAITING_READING',
  AWAITING_CONFIRM: 'AWAITING_CONFIRM',
};

export const BUTTONS = {
  SUBMIT: '📊 Передати показники',
  CHECK: '🔍 Перевірити рахунок',
  CONFIRM: '✓ Підтвердити',
  CANCEL: '✗ Скасувати',
};

export const KEYBOARDS = {
  MAIN: 'main',
  CANCEL: 'cancel',
  CONFIRM: 'confirm',
};

export function initialContext() {
  return { state: STATES.IDLE };
}

export function transition(ctx, event) {
  if (
    event.type === 'USER_BUTTON' &&
    event.button === BUTTONS.CANCEL &&
    ctx.state !== STATES.IDLE
  ) {
    return {
      newCtx: { state: STATES.IDLE },
      replies: [{ text: 'Скасовано.', keyboard: KEYBOARDS.MAIN }],
      commands: [],
    };
  }

  if (ctx.state === STATES.IDLE) return idleTransition(ctx, event);
  if (ctx.state === STATES.AWAITING_READING) return readingTransition(ctx, event);
  if (ctx.state === STATES.AWAITING_CONFIRM) return confirmTransition(ctx, event);
  throw new Error(`Unknown state: ${ctx.state}`);
}

function idleTransition(ctx, event) {
  if (event.type === 'USER_BUTTON') {
    if (event.button === BUTTONS.SUBMIT) {
      return {
        newCtx: { state: STATES.AWAITING_READING },
        replies: [
          {
            text: 'Введи показник лічильника (всі цифри до коми):',
            keyboard: KEYBOARDS.CANCEL,
          },
        ],
        commands: [],
      };
    }
    if (event.button === BUTTONS.CHECK) {
      return { newCtx: ctx, replies: [], commands: [{ type: 'RUN_CHECK' }] };
    }
  }
  if (event.type === 'CHECK_RESULT') {
    if (!event.ok) {
      return {
        newCtx: ctx,
        replies: [
          {
            text: `Помилка перевірки рахунку: ${event.error || 'невідома'}`,
            keyboard: KEYBOARDS.MAIN,
          },
        ],
        commands: [],
      };
    }
    let text = `Адреса: ${event.address}\nЗон: ${event.zones}`;
    if (event.zones !== 1) {
      text += `\n\n⚠️ Очікується 1 зона, отримано ${event.zones} — оновіть скрипт.`;
    }
    return {
      newCtx: ctx,
      replies: [{ text, keyboard: KEYBOARDS.MAIN }],
      commands: [],
    };
  }
  return { newCtx: ctx, replies: [], commands: [] };
}

function readingTransition(ctx, event) {
  if (event.type === 'USER_TEXT') {
    const text = (event.text || '').trim();
    if (/^\d+$/.test(text)) {
      return {
        newCtx: { ...ctx, reading: parseInt(text, 10) },
        replies: [],
        commands: [{ type: 'RUN_CHECK' }],
      };
    }
    return {
      newCtx: ctx,
      replies: [
        {
          text: 'Очікую ціле число. Спробуй ще або натисни ✗ Скасувати.',
          keyboard: KEYBOARDS.CANCEL,
        },
      ],
      commands: [],
    };
  }
  if (event.type === 'CHECK_RESULT') {
    if (!event.ok) {
      return {
        newCtx: { state: STATES.IDLE },
        replies: [
          {
            text: `Помилка перевірки рахунку: ${event.error || 'невідома'}`,
            keyboard: KEYBOARDS.MAIN,
          },
        ],
        commands: [],
      };
    }
    if (event.zones !== 1) {
      return {
        newCtx: { state: STATES.IDLE },
        replies: [
          {
            text: `⚠️ Очікується 1 зона, отримано ${event.zones} — сабміт неможливий, оновіть скрипт.`,
            keyboard: KEYBOARDS.MAIN,
          },
        ],
        commands: [],
      };
    }
    const preview =
      `Адреса: ${event.address}\n` +
      `Зон: ${event.zones}\n` +
      `Новий показник: ${ctx.reading}\n\n` +
      `Підтвердити відправку?`;
    return {
      newCtx: {
        state: STATES.AWAITING_CONFIRM,
        reading: ctx.reading,
        address: event.address,
        zones: event.zones,
      },
      replies: [{ text: preview, keyboard: KEYBOARDS.CONFIRM }],
      commands: [],
    };
  }
  return { newCtx: ctx, replies: [], commands: [] };
}

function confirmTransition(ctx, event) {
  if (event.type === 'USER_BUTTON' && event.button === BUTTONS.CONFIRM) {
    return {
      newCtx: ctx,
      replies: [],
      commands: [{ type: 'RUN_SUBMIT', reading: ctx.reading }],
    };
  }
  if (event.type === 'SUBMIT_RESULT') {
    if (event.ok === true) {
      return {
        newCtx: { state: STATES.IDLE },
        replies: [
          { text: '✓ Показники прийнято в обробку.', keyboard: KEYBOARDS.MAIN },
        ],
        commands: [],
      };
    }
    if (event.ok === false) {
      const text = event.message
        ? `✗ Показники не прийнято.\n${event.message}`
        : '✗ Показники не прийнято.';
      return {
        newCtx: { state: STATES.IDLE },
        replies: [{ text, keyboard: KEYBOARDS.MAIN }],
        commands: [],
      };
    }
    return {
      newCtx: { state: STATES.IDLE },
      replies: [
        { text: `Помилка: ${event.error || 'невідома'}`, keyboard: KEYBOARDS.MAIN },
      ],
      commands: [],
    };
  }
  return {
    newCtx: ctx,
    replies: [
      {
        text: 'Натисни ✓ Підтвердити або ✗ Скасувати.',
        keyboard: KEYBOARDS.CONFIRM,
      },
    ],
    commands: [],
  };
}
