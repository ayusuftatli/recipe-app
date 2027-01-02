FROM node:22-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY extension/package.json ./extension/
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# Include the PostgreSQL 18 client for database downloads. Only Node runs here.
FROM postgres:18-trixie
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    PHOTO_DIR=/data/photos \
    MIGRATIONS_DIR=/app/drizzle \
    BODY_SIZE_LIMIT=20M
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY --from=build /app/drizzle ./drizzle
EXPOSE 3000
ENTRYPOINT []
CMD ["node", "build"]
