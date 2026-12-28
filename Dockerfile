FROM oven/bun:1.5 AS build
WORKDIR /app
# Everything at once, so a new game's folder needs no change here.
COPY . .
RUN bun install --frozen-lockfile
RUN bun run build

FROM oven/bun:1.5-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data
COPY --from=build /app /app
RUN mkdir /data && chown bun:bun /data
USER bun
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s CMD ["bun", "-e", "process.exit((await fetch('http://127.0.0.1:8080/healthz')).ok ? 0 : 1)"]
CMD ["bun", "apps/hub/src/main.ts"]
