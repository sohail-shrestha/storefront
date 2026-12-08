# syntax=docker/dockerfile:1
FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@latest --activate

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/
COPY packages/ui/package.json ./packages/ui/
COPY packages/theme-engine/package.json ./packages/theme-engine/
COPY apps/storefront/package.json ./apps/storefront/
RUN pnpm install --frozen-lockfile --filter @storefront/storefront...

FROM deps AS build
COPY packages ./packages
COPY apps/storefront ./apps/storefront
# Build dependency packages first
RUN pnpm --filter @storefront/shared build
RUN pnpm --filter @storefront/theme-engine build
RUN pnpm --filter @storefront/storefront build

FROM node:20-alpine AS runtime
ENV NODE_OPTIONS="--max-old-space-size=384"
WORKDIR /app
COPY --from=build /app/apps/storefront/.output ./.output
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD wget -qO- http://localhost:3000/health || exit 1
USER node
CMD ["node", ".output/server/index.mjs"]
