FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir dados && chown node dados
USER node
ENV NODE_ENV=production
EXPOSE 3100
CMD ["node", "src/index.js"]
