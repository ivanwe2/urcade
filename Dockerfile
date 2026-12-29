# Built on the machine at hand. What comes out is the same JavaScript for every kind of computer.
FROM --platform=$BUILDPLATFORM oven/bun:1.5 AS build
WORKDIR /app
# Everything at once, so a new game's folder needs no change here.
COPY . .
RUN bun install --frozen-lockfile && bun run build
# One file for the hub, so the image needs no packages.
RUN bun build apps/hub/src/main.ts apps/hub/src/admin-link.ts --target=bun --outdir=/out/hub --sourcemap=linked \
  && cp -r apps/web/dist /out/web \
  && bun build packages/cli/src/index.ts --target=bun --outfile=/out/hub/cli.js \
  && printf '{"private":true,"scripts":{"admin-link":"bun hub/admin-link.js","bots":"bun hub/cli.js bots"}}' > /out/package.json \
  && mkdir /data

FROM oven/bun:1.5-slim
WORKDIR /app
LABEL org.opencontainers.image.source=https://github.com/ivanwe2/urcade org.opencontainers.image.licenses=MIT
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data WEB_DIR=/app/web
COPY --from=build /out /app
# Nothing may run in this stage: it would need an emulator for the other kind of computer.
COPY --from=build --chown=bun:bun /data /data
USER bun
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s CMD ["bun", "-e", "process.exit((await fetch('http://127.0.0.1:8080/healthz')).ok ? 0 : 1)"]
CMD ["bun", "hub/main.js"]
