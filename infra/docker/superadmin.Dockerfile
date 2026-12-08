# syntax=docker/dockerfile:1
FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@latest --activate

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/
COPY packages/ui/package.json ./packages/ui/
COPY apps/superadmin/package.json ./apps/superadmin/
RUN pnpm install --frozen-lockfile --filter @storefront/superadmin...

FROM deps AS build
COPY packages ./packages
COPY apps/superadmin ./apps/superadmin
ARG VITE_API_BASE_URL=http://localhost:3001
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN pnpm --filter @storefront/shared build
RUN pnpm --filter @storefront/superadmin build

FROM nginx:alpine AS runtime
COPY --from=build /app/apps/superadmin/dist /usr/share/nginx/html
EXPOSE 80
