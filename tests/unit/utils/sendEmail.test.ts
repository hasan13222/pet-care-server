import nodemailer from 'nodemailer';
import { expect, it, vi } from 'vitest';
import { sendEmail } from '../../../src/app/utils/sendEmail';

const sendMail = vi.hoisted(() => vi.fn());
vi.mock('nodemailer', () => ({
  default: { createTransport: vi.fn(() => ({ sendMail })) },
}));

it('sends the link over TLS from the configured account', async () => {
  const link = 'https://site.test/reset-password?token=abc';
  await sendEmail('alice@example.com', link);

  // Port 465 is the one that expects TLS from the start (`secure`).
  expect(nodemailer.createTransport).toHaveBeenCalledWith(
    expect.objectContaining({
      port: 465,
      secure: true,
      auth: { user: 'sender@site.test', pass: 'test-smtp-password' },
    }),
  );
  const mail = sendMail.mock.lastCall![0];
  expect(mail).toMatchObject({
    from: 'sender@site.test',
    to: 'alice@example.com',
  });
  expect(mail.text).toContain(link);
  expect(mail.html).toContain(`href="${link}"`);
});
