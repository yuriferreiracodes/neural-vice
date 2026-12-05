# Headless browser smoke test for the game (WebGL via SwiftShader).
FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /e2e
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
CMD ["node", "smoke.mjs"]
