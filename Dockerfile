FROM node:24.22.3-bookworm-slim AS base
WORKDIR /app
RUN npm install --global pnpm@11.1.2

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG NEXT_PUBLIC_SERVER_URL
RUN PAYLOAD_SECRET=build-only-bookingtime-placeholder pnpm build --webpack

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app ./
RUN mkdir -p .site-media && chown node:node .site-media
USER node
CMD ["sh", "-ec", "if [ \"$BOOKING_MIGRATE_ON_START\" = 1 ]; then pnpm payload migrate; fi; exec pnpm start --hostname 0.0.0.0"]
