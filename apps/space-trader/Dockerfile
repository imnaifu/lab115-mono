# warp-trader.lab115.com: 曲速商人 (Warp Trader), the Vite site served by nginx, with the design document at
# /guide/. The API is an image of its own (server/Dockerfile).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
# One self-contained page, built from design/ by design/source/build.py and committed.
COPY design/第一版方案.html /usr/share/nginx/html/guide/index.html
EXPOSE 80
