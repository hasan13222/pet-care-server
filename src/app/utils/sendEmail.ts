import nodemailer from 'nodemailer';
import config from '../config';

export const sendEmail = async (email: string, resetLink: string) => {
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: config.smtp_user,
      pass: config.smtp_password,
    },
  });

  await transporter.sendMail({
    from: config.smtp_user,
    to: email,
    subject: 'Reset your password',
    text: `Open this link to reset your password: ${resetLink}\n\nIt works once and expires in 15 minutes. If you did not ask for it, ignore this email.`,
    html: `<p><a href="${resetLink}">Reset your password</a></p><p>The link works once and expires in 15 minutes. If you did not ask for it, ignore this email.</p>`,
  });
};
