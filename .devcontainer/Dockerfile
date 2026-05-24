FROM node:22-bullseye-slim

RUN apt-get update && apt-get install -y \
    git \
    curl \
    openssl \
    && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm

WORKDIR /workspace

USER node
