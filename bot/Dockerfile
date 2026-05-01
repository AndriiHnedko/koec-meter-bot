FROM node:20-alpine

# Python 3 for submit.py
RUN apk add --no-cache python3

WORKDIR /app

# Copy submit.py from repo root
COPY submit.py /app/submit.py

# Bot dependencies (separate layer for caching)
COPY bot/package.json bot/package-lock.json /app/bot/
WORKDIR /app/bot
RUN npm ci --omit=dev

# Bot source
COPY bot/index.js /app/bot/index.js
COPY bot/lib /app/bot/lib

CMD ["node", "index.js"]
