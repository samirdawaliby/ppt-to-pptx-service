# Image legere avec LibreOffice headless + Node.js
# LibreOffice convertit le format binaire .ppt (OLE/CFB) en .pptx (OOXML)
FROM node:20-bookworm-slim

# Installe LibreOffice headless + fonts de base (Calibri-like avec liberation/dejavu)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-impress \
    libreoffice-core \
    libreoffice-common \
    fonts-liberation \
    fonts-dejavu \
    fonts-noto \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Installe les deps Node
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

# Code source
COPY server.js ./

# Render utilise PORT dynamique
ENV PORT=10000
EXPOSE 10000

CMD ["node", "server.js"]
