# syntax=docker/dockerfile:1.7
# Multi-stage cho FE React/Vite. Build với node, serve qua nginx-alpine.

############
# Stage 1: build
############
FROM node:20-alpine AS build
WORKDIR /workspace

COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm npm ci

COPY . .

# Inject API base URL at build time (Vite env)
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN npm run build

############
# Stage 2: nginx serve
############
FROM nginx:1.27-alpine
RUN apk add --no-cache curl

COPY --from=build /workspace/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Non-root: nginx worker đã chạy non-root mặc định trong nginx-alpine
EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD curl -fsS http://localhost/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
