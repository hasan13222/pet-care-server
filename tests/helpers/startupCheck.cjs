// Loads the built app the way Vercel does: with require() of ES modules turned
// off. A dependency that needs it crashes every request there, not in Vitest.
process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
const app = require('../../dist/app.js').default;

const server = app.listen(0, async () => {
  const { status } = await fetch(`http://127.0.0.1:${server.address().port}/`);
  console.log(`GET / answered ${status}`);
  process.exit(status === 200 ? 0 : 1);
});
