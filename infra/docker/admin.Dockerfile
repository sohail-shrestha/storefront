# syntax=docker/dockerfile:1
# Builds the admin SPA to static files.
# In production, serve via nginx, Azure Static Web Apps, S3+CloudFront, etc.
FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@latest --activate

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/
COPY packages/ui/package.json ./packages/ui/
COPY apps/admin/package.json ./apps/admin/
RUN pnpm install --frozen-lockfile --filter @storefront/admin...

FROM deps AS build
COPY packages ./packages
COPY apps/admin ./apps/admin
ARG VITE_API_BASE_URL=http://localhost:3001
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN pnpm --filter @storefront/shared build
RUN pnpm --filter @storefront/admin build

# Serve with nginx for a runnable container; use static export for CDN hosting
FROM nginx:alpine AS runtime
COPY --from=build /app/apps/admin/dist /usr/share/nginx/html
EXPOSE 80
