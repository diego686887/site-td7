FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY public ./public
COPY scripts ./scripts
COPY seed ./seed

RUN mkdir -p /data

EXPOSE 3000
CMD ["node", "src/main.js"]
