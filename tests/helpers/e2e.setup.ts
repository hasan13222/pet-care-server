import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';

// Never charge or email anyone from a test.
vi.mock('stripe', () => ({
  default: class {
    paymentIntents = {
      create: vi.fn().mockResolvedValue({ client_secret: 'test-client-secret' }),
    };
  },
}));
vi.mock('../../src/app/utils/sendEmail', () => ({ sendEmail: vi.fn() }));

let mongo: MongoMemoryServer | undefined;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterEach(async () => {
  await Promise.all(
    Object.values(mongoose.connection.collections).map((collection) =>
      collection.deleteMany({}),
    ),
  );
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
