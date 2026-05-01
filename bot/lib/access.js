export function parseAllowedChatIds(value) {
  return new Set(
    (value || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export function isAllowed(allowedChatIds, chatId) {
  return allowedChatIds.size === 0 || allowedChatIds.has(String(chatId));
}

export function shouldLogBootstrapChat(allowedChatIds) {
  return allowedChatIds.size === 0;
}
