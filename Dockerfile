FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm install --include=dev

COPY . .
RUN npm run build && chmod -R a+rX /app

ENV NODE_ENV=production
ENV PORT=7860
ENV HOME=/tmp

EXPOSE 7860

CMD ["./node_modules/.bin/tsx", "server.ts"]
