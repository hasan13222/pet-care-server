import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { fakeIntents } from './fakeStripe';

// Never charge or email anyone from a test.
vi.mock('stripe', async () => ({
  default: (await import('./fakeStripe')).FakeStripe,
}));
vi.mock('../../src/app/utils/sendEmail', () => ({ sendEmail: vi.fn() }));

let mongo: MongoMemoryServer | undefined;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterEach(async () => {
  fakeIntents.length = 0;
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
