# Build the static site (Astro) with Bun
FROM oven/bun:1.4.5 AS build

WORKDIR /app

COPY package.json bun.lock ./

# --ignore-scripts: "prepare" runs lefthook, which needs .git
RUN bun install --frozen-lockfile --ignore-scripts

COPY . .

RUN bun run build

# Serve the files with nginx, running as a non-root user
FROM nginxinc/nginx-unprivileged:1.31-alpine

# The site uses base '/dualsense-test' (astro.config.mjs), so files live under that subpath
COPY --from=build /app/dist /usr/share/nginx/html/dualsense-test
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --start-interval=1s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/health || exit 1
