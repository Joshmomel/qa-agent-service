# Use official Node.js LTS image
FROM node:20-bullseye

# Set working directory
WORKDIR /app

# Install system dependencies for Playwright
RUN apt-get update && apt-get install -y \
    libnss3 \
    libnspr4 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    && rm -rf /var/lib/apt/lists/*

# Copy package files
COPY package.json yarn.lock ./

# Install dependencies (including devDependencies for building and migrations)
RUN yarn install --frozen-lockfile

# Install Playwright browsers (Chromium for test execution)
RUN npx playwright install chromium --with-deps

# Copy source code
COPY . .

# Build the application
RUN yarn build

# Expose the application port
EXPOSE 3000

# Define the command to run the application
# We will override this in docker-compose to run migrations first
CMD ["yarn", "start"]

