FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY sql ./sql
COPY data ./data
EXPOSE 4000
CMD ["npm", "start"]
