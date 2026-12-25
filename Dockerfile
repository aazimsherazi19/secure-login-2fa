# One container serves both the React site and the API, so the browser sees a single address.
FROM node:24-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-slim
ENV NODE_ENV=production HOST=0.0.0.0
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/ ./
COPY --from=web /app/frontend/dist /app/frontend/dist
RUN mkdir -p .mail && chown node:node .mail
USER node
# Creates missing tables, then drops the database administrator's login before the website starts.
CMD ["sh", "-c", "node scripts/init-db.js && unset DB_ADMIN_USER DB_ADMIN_PASSWORD && exec node src/server.js"]
