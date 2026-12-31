# Pet Care Server

REST API for a pet-care social network: users sign up, follow each other, publish regular or premium posts (tips and stories), vote, comment and reply. Premium posts are paid for through Stripe; admins manage users and coupons.

## Tech stack

- Language / runtime: TypeScript 5 (strict, CommonJS, target ES2016) on Node.js 22 (`engines` in `package.json`)
- Framework: Express 4
- Database / ORM: MongoDB with Mongoose 9
- Validation / auth: Zod 4; JWT (`jsonwebtoken`) access and refresh tokens; `bcrypt`
- Integrations: Stripe (premium posts), Nodemailer over Gmail SMTP (password reset), imgbb (image hosting)
- Tests: Vitest, Supertest, `mongodb-memory-server`
- Deployment: Vercel, which compiles `src/server.ts` itself (`vercel.json`)
- Package manager: npm

## Commands

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Dev server | `npm run start:dev` (transpile-only: does not report type errors) |
| Build / type-check | `npm run build` (writes to `dist/`, which git ignores) |
| Type-check only | `npx tsc --noEmit` |
| Run the build | `npm start` |
| Lint | `npm run lint` (`npm run lint:fix` to fix) |
| Format | `npm run format` (rewrites all of `src/`) |
| Test (all) | `npm test` |
| Test (unit) | `npm run test:unit` |
| Test (e2e) | `npm run test:e2e` (`npm ci` downloads a MongoDB binary, slow on a poor connection) |
| Test (single file) | `npx vitest run tests/e2e/auth.e2e.test.ts` |
| Check that the build starts on Vercel | `npm run test:startup` (after `npm run build`) |
| Type-check tests | `npm run test:types` (Vitest does not report type errors) |

## Project structure

```
src/server.ts             # connects to MongoDB, then starts listening
src/app.ts                # CORS allowlist, parsers, /api router, 404 and error handlers
src/app/config/index.ts   # the only place that reads process.env
src/app/routes/index.ts   # mounts every module router under /api
src/app/modules/<name>/   # feature modules: auth, user, post, payment, coupon, upload, rateLimit
src/app/middleware/       # verifyToken, validateRequest, limitRate, notFoundHandler, globalErrorHandler
src/app/errors/           # AppError and converters for Zod/Mongoose errors
src/app/utils/            # catchAsync, sendResponse, sendEmail
src/app/interface/        # shared types; index.d.ts adds req.user to Express
tests/                    # all tests; see Testing
dist/                     # local build output for `npm start`; ignored by git and Vercel
```

Request flow: route → `verifyToken(...roles)` → `validateRequest(schema)` → controller → service → Mongoose model. Errors go to `globalErrorHandler`.

To add a feature module:

1. Create `src/app/modules/<name>/` with `<name>.interface.ts`, `.model.ts`, `.validation.ts`, `.service.ts`, `.controller.ts` and `.route.ts`.
2. Add its router to the `moduleRouters` array in `src/app/routes/index.ts`.

`auth` has no model; it uses `User` from the `user` module. `payment` has no routes; its service is used by the `post` controller. `rateLimit` has none either; the `limitRate` middleware uses it.

## Conventions

- **Files:** `<module>.<layer>.ts`. Existing exceptions, which imports depend on: `auth.services.ts`, `user.contsts.ts`, `post.consts.ts`, `middleware/globalErrorHander.ts`.
- **Exports:** each layer exports one grouped object: `PostControllers`, `PostServices`, `PostValidations`, `PostRoutes`. Models are singular (`Post`); types start with `T` (`TPost`).
- **Service names** state the direction: `createPostIntoDB`, `getAllPostFromDB`.
- **Constants:** enum-like values are `as const` objects (`USER_ROLE`, `POST_TYPE`), with types derived by `keyof typeof`.
- **Routes** only wire middleware and controllers. **Controllers** read the request, call a service and send the response. **Services** hold logic and database access and never touch `req` or `res`.
- **Async controllers** are wrapped in `catchAsync` (`src/app/utils/catchAsync.ts`). Some are factories that the route must call, such as `UserControllers.promoteUser()` and `AuthControllers.logout()`; check before wiring.
- **Responses** go through `sendResponse` (`src/app/utils/sendResponse.ts`): `{ success, statusCode, message, data }`. Login and change-password use `sendAuthResponse`, which adds `token` and `refreshToken`. `sendResponse` always sends `success: true`, and replaces the message with "Data not Found" for `null` or an empty array.
- **Errors:** throw `new AppError(StatusCodes.X, 'message')` (`src/app/errors/AppError.ts`). The error response is `{ success: false, message, errorSources, stack }`.
- **Validation:** Zod schemas wrap fields in `z.object({ body: z.object({...}) })`. `validateRequest` replaces `req.body` with the parsed result, so fields missing from the schema are dropped before the controller. It does not check params or query.
- **Auth:** `verifyToken()` allows any logged-in user, `verifyToken('admin')` only admins. It reads `Authorization: Bearer <token>` and sets `req.user` (`_id`, `email`, `role`, `name`, `following`, `token`).
- **Roles:** `verifyToken` checks the role stored in the database, not the one in the token.
- **User data:** select `PUBLIC_USER_FIELDS` or `PUBLIC_PROFILE_FIELDS` (`user.contsts.ts`) when returning other users; never their email, role, phone or address.
- **User HTML:** pass post, comment and reply HTML through `sanitizeUserHtml` (`src/app/utils/sanitizeUserHtml.ts`) before saving it. It uses `xss` with our own allow list, plus limits on spaces per tag and on nesting: without them one post can block the server for minutes.
- **Premium posts:** return posts only through `toSafePost` (`post.service.ts`), which replaces the content with a preview and sets `isLocked` for viewers who have not paid. Authors, admins and users in `accessUser` see everything. `accessUser` itself is never sent.
- **Blocked posts:** add `visibleTo(viewer)` (`post.utils.ts`) to post queries, so only the author and admins see them. Only admins change `status`.
- **Payments:** `PATCH /api/posts/:id/payment` starts one, `PATCH /api/posts/:id/payment/confirm` checks it with Stripe and gives access. The `Payment` model keeps one Stripe payment per user and post. Never give access without checking Stripe. The price is in `payment.consts.ts`; the frontend shows it as fixed text.
- **Feed pages:** `GET /api/posts?limit=10&before=<id of the last post>` returns the next page, newest first (at most 50, and 10 without a usable `limit`).
- **Image uploads:** `POST /api/uploads` takes the image itself as the body (`Content-Type: image/*`, at most 4 MB because of Vercel's body limit), sends it to imgbb and returns `{ url }`. Login required.
- **Sessions:** a changed or reset password raises the user's `sessionVersion`, which ends every session with an older one. Change-password returns new tokens for the current session. Select `+sessionVersion` before creating or checking a token.
- **Rate limits:** `limitRate(name, getAccount)` counts attempts in MongoDB, because Vercel instances share no memory. The limits are in `rateLimit.consts.ts`: login (failures only), reset emails and uploads. Count per account, not per IP: the website calls the API from its own server.
- **Password reset:** the emailed token is signed with the access secret plus the current password hash, so it works once, for 15 minutes, and never as a login.
- **Passwords:** `password` is `select: 0` in the user model; use `.select('+password')` only to compare it. `User.create()` still returns the hash, so remove it before responding. Use `newPasswordSchema` (at least 8 characters) for passwords being set, never for logins: older accounts have shorter ones.
- **Route order:** put fixed paths before parameter paths (`/me` before `/:userId`).
- **Style:** Prettier with single quotes and semicolons. ESLint warns on `console`; do not add debug logging.

## Testing

Vitest runs two projects, `unit` and `e2e`, defined in `vitest.config.mts`. All tests go in the top-level `tests/` folder that mirrors `src/`. Do not put test files or `__tests__` folders beside source files.

```
src/app/modules/auth/auth.services.ts
tests/unit/modules/auth/auth.services.test.ts  # one unit, dependencies mocked
tests/e2e/auth.e2e.test.ts                     # full user flow through the running app, with a test database
tests/helpers/e2e.setup.ts                     # in-memory MongoDB, Stripe and email stubs
tests/helpers/fakeStripe.ts                    # fake Stripe; set a payment's status from a test
```

- **Unit** (`tests/unit/`): logic and edge cases of one unit; fast, no network or database.
- **E2E** (`tests/e2e/`): organized by feature or user flow. Send real HTTP requests to the app exported by `src/app.ts` (sign up, log in, create a post). `tests/helpers/e2e.setup.ts` starts an in-memory MongoDB for each file, clears it after each test, and stubs Stripe and `sendEmail`.
- Test environment variables are set in `vitest.config.mts` so that `.env` values are never used. Add every new config variable there too.
- **CI:** `.github/workflows/ci.yml` runs lint, type checks, all tests and the build on every pull request and push to `main`. It does not deploy.
- A new feature needs unit tests for its logic and an e2e test for its main flow. A bug fix needs a test that fails without the fix.

## Environment variables

Loaded from `.env` by `src/app/config/index.ts`. Copy `.env.example` to `.env` to start, and add every new variable to it.

| Name | Purpose |
| --- | --- |
| `PORT` | HTTP port |
| `DB_URL` | MongoDB connection string |
| `NODE_ENV` | Capitalized: `Development` exposes error stacks |
| `SALT` | bcrypt salt rounds (a number) |
| `ACCESS_TOKEN_SECRET_KEY`, `ACCESS_TOKEN_EXPIRY_TIME` | Access token signing and lifetime |
| `REFRESH_TOKEN_SECRET_KEY`, `REFRESH_TOKEN_EXPIRY_TIME` | Refresh token signing and lifetime |
| `STRIPE_SECRET_KEY` | Stripe API key; the client is created when the payment service loads |
| `SMTP_USER` | Gmail address that sends password reset emails; has a default in the config |
| `SMTP_PASSWORD` | App password for that Gmail account |
| `IMGBB_API_KEY` | imgbb API key; image uploads answer 502 without it |
| `CLIENT_URL` | Website that password reset links open; defaults to the deployed frontend, so set it to `http://localhost:3000` locally |

## Guardrails

- Never read out, log or commit secrets or `.env`. Add new variables through `src/app/config/index.ts`, not `process.env` elsewhere.
- Vercel can turn off `require()` of ES modules, so a dependency that needs it crashes the server there. After changing one, run `npm run build && npm run test:startup`.
- Never edit `dist/` or `package-lock.json` by hand, and never commit `dist/`.
- Ask before adding or upgrading dependencies, changing a Mongoose schema, or changing auth, payment (`src/app/modules/payment`), CORS or `vercel.json`.
- Ask before destructive actions: deleting data or files, force-pushing, rewriting history.
- Never run scripts or tests against a production database; `.env` may point to one.
- Never commit or push without the user's explicit permission; permission covers only that commit or push, not later ones.
- Never merge branches or pull requests; leave merging to the user.
- Keep changes to the task; no unrelated refactors or file renames.
- Validate external input, and never return passwords, tokens (outside the login, refresh and change-password endpoints) or stack traces to clients.
- Do not pass `req.body` straight into a Mongoose update in new code; pick the allowed fields. For user-owned data, check ownership against `req.user._id`.
- Before calling work done, run `npm run lint`, `npx tsc --noEmit`, `npm run test:types` and `npm test`, and report failures honestly.
