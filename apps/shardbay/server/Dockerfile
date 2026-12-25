# shardbay-api: Node runs the TypeScript as is (type stripping, Node 22.18+), so there's no build step.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
EXPOSE 8797
CMD ["node", "src/main.ts"]
