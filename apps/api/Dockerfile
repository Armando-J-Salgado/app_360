# Etapa 1: Build y compilación TypeScript
FROM node:22-alpine AS builder

WORKDIR /app

# Copiar archivos de definición de dependencias del monorepo
COPY package*.json ./
COPY packages/shared/package*.json ./packages/shared/
COPY apps/api/package*.json ./apps/api/
COPY apps/web/package*.json ./apps/web/
COPY tsconfig.base.json ./

# Instalar todas las dependencias para compilar
RUN npm ci

# Copiar código fuente necesario
COPY packages/shared/ ./packages/shared/
COPY apps/api/ ./apps/api/

# Compilar paquetes
RUN npm run build -w packages/shared
RUN npm run build -w apps/api

# Etapa 2: Imagen de producción ligera
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=10000

# Copiar manifiestos para instalar únicamente dependencias de producción
COPY package*.json ./
COPY packages/shared/package*.json ./packages/shared/
COPY apps/api/package*.json ./apps/api/

RUN npm ci --omit=dev

# Copiar artefactos compilados desde la etapa builder
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist

# Ejecutar como usuario no root
USER node

EXPOSE 10000

CMD ["node", "apps/api/dist/index.js"]
