import { defineConfig } from 'vitest/config';

// Every variable read by src/app/config/index.ts is set here. dotenv does not
// override existing variables, so the real values in .env are never used.
const env = {
  NODE_ENV: 'test',
  PORT: '0',
  DB_URL: 'mongodb://127.0.0.1:1/never-used',
  SALT: '4',
  ACCESS_TOKEN_SECRET_KEY: 'test-access-secret',
  ACCESS_TOKEN_EXPIRY_TIME: '1h',
  REFRESH_TOKEN_SECRET_KEY: 'test-refresh-secret',
  REFRESH_TOKEN_EXPIRY_TIME: '1d',
  STRIPE_SECRET_KEY: 'test-stripe-key',
  IMGBB_API_KEY: 'test-imgbb-key',
  SMTP_USER: 'sender@site.test',
  SMTP_PASSWORD: 'test-smtp-password',
  CLIENT_URL: 'https://site.test',
};

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts'],
          env,
        },
      },
      {
        test: {
          name: 'e2e',
          include: ['tests/e2e/**/*.e2e.test.ts'],
          setupFiles: ['tests/helpers/e2e.setup.ts'],
          // The first run may download the MongoDB binary.
          hookTimeout: 300_000,
          env,
        },
      },
    ],
  },
});
