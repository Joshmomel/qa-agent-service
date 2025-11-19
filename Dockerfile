# Use an image with Node.js and browsers pre-installed for Cypress
FROM cypress/browsers:latest

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json yarn.lock ./

# Install dependencies (including devDependencies for building and migrations)
RUN yarn install --frozen-lockfile

# Install Playwright browsers (Chromium only as we mostly use that for analysis)
RUN npx playwright install chromium

# Copy source code
COPY . .

# Build the application
RUN yarn build

# Expose the application port
EXPOSE 3000

# Define the command to run the application
# We will override this in docker-compose to run migrations first
CMD ["yarn", "start"]

