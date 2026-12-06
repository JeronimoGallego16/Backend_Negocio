# Imagen de ms_torneos_deportiva. Se construye en dos etapas: la primera compila TypeScript con todas
# las dependencias y la segunda solo lleva lo necesario para correr (dist/ y las dependencias de producción).
# La configuración (base de datos, URLs, llaves de ePayco) llega por variables de entorno desde docker-compose.yml.

# Etapa 1: compilar
FROM node:24-alpine AS build
WORKDIR /app

# Primero solo package*.json: mientras no cambien, Docker reutiliza los node_modules ya instalados.
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Etapa 2: correr
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist

EXPOSE 8182
CMD ["node", "dist/main"]
