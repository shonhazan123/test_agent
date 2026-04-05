FROM node:20-bookworm-slim

RUN apt-get update -y \
  && apt-get install -y openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
COPY config ./config
COPY tsconfig.json ./
COPY src ./src

RUN npx prisma generate
RUN npm run build

ENV NODE_ENV=production
ENV DATABASE_URL=file:/data/app.db
ENV PORT=3000

EXPOSE 3000

CMD ["sh", "-c", "npx prisma db push && node dist/index.js"]
