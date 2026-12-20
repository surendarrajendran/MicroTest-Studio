FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
ENV STUDIO_CONTAINER=1
EXPOSE 8787
CMD ["npm","run","studio"]
