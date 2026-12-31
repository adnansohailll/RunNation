import nodemailer from 'nodemailer';
import { p, plain, renderEmail } from './emailTemplate.js';

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!process.env.SMTP_HOST) return null;

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined,
  });
  return transporter;
}

// Sends the "you're now a club admin" notification email. Returns
// { sent: boolean } — if SMTP isn't configured (or sending fails), this
// never throws; the caller can proceed regardless.
export async function sendClubAdminAssignedEmail({ to, name, clubName }) {
  const t = getTransporter();
  const loginUrl = `${process.env.APP_URL || 'http://localhost:5173'}/login`;
  if (!t) {
    console.warn(`SMTP not configured — would have notified ${to} of admin access to "${clubName}"`);
    return { sent: false };
  }

  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: `You're now an admin of ${clubName} on RunNation`,
      ...renderEmail({
        heading: 'You’re now a club admin',
        name,
        paragraphs: [
          p`You’ve been made an admin of ${clubName} on RunNation.`,
          p`You can add and edit its runs, answer join requests, and manage members from your dashboard.`,
        ],
        button: { label: 'Log in to RunNation', url: loginUrl },
      }),
    });
    return { sent: true };
  } catch (err) {
    console.error('Failed to send club-admin notification email:', err.message);
    return { sent: false };
  }
}

// Sends the signup activation email containing a one-click link to verify
// the address and activate the account. Same never-throws contract as
// sendClubAdminAssignedEmail. When SMTP isn't configured, the activation
// link is logged so local development can still activate accounts by hand.
export async function sendActivationEmail({ to, name, token }) {
  const t = getTransporter();
  const activateUrl = `${process.env.APP_URL || 'http://localhost:5173'}/activate?token=${token}`;
  if (!t) {
    console.warn(`SMTP not configured — activation link for ${to}: ${activateUrl}`);
    return { sent: false };
  }

  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: 'Activate your RunNation account',
      ...renderEmail({
        heading: 'Welcome to RunNation!',
        name,
        paragraphs: [p`Confirm your email to activate your account.`],
        button: { label: 'Activate my account', url: activateUrl },
        footnote: 'This link expires in 24 hours.',
      }),
    });
    return { sent: true };
  } catch (err) {
    console.error('Failed to send activation email:', err.message);
    return { sent: false };
  }
}

// Sends the "forgot password" link. Same never-throws contract as the others,
// and like the activation email, the link is logged when SMTP isn't configured.
export async function sendPasswordResetEmail({ to, name, token }) {
  const t = getTransporter();
  const resetUrl = `${process.env.APP_URL || 'http://localhost:5173'}/reset-password?token=${token}`;
  if (!t) {
    console.warn(`SMTP not configured — password reset link for ${to}: ${resetUrl}`);
    return { sent: false };
  }

  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: 'Reset your RunNation password',
      ...renderEmail({
        heading: 'Reset your password',
        name,
        paragraphs: [p`We got a request to reset your RunNation password. Use the button below to choose a new one.`],
        button: { label: 'Choose a new password', url: resetUrl },
        footnote: 'This link expires in 1 hour. If you didn’t ask for this, you can ignore this email and your password will stay the same.',
      }),
    });
    return { sent: true };
  } catch (err) {
    console.error('Failed to send password reset email:', err.message);
    return { sent: false };
  }
}

// Notifies one club admin that a user has requested to join their club.
// Same never-throws contract as the others.
export async function sendClubJoinRequestEmail({ to, adminName, userName, userEmail, clubName }) {
  const t = getTransporter();
  const dashboardUrl = `${process.env.APP_URL || 'http://localhost:5173'}/admin`;
  if (!t) {
    console.warn(`SMTP not configured — would have notified ${to} of ${userName}'s request to join "${clubName}"`);
    return { sent: false };
  }

  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: `New join request for ${clubName}`,
      ...renderEmail({
        heading: 'New join request',
        name: adminName,
        paragraphs: [p`${userName} (${userEmail}) has asked to join ${clubName}.`],
        button: { label: 'Review the request', url: dashboardUrl },
      }),
    });
    return { sent: true };
  } catch (err) {
    console.error('Failed to send join-request notification email:', err.message);
    return { sent: false };
  }
}

// Notifies a user that their club join request was approved or rejected.
export async function sendClubJoinResponseEmail({ to, name, clubName, status }) {
  const t = getTransporter();
  const approved = status === 'approved';
  if (!t) {
    console.warn(`SMTP not configured — would have told ${to} their request to join "${clubName}" was ${status}`);
    return { sent: false };
  }

  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: approved ? `You're in! Welcome to ${clubName}` : `Update on your ${clubName} join request`,
      ...renderEmail(approved
        ? {
            heading: 'You’re in!',
            name,
            paragraphs: [p`Great news: your request to join ${clubName} was approved. Welcome aboard!`],
          }
        : {
            heading: 'About your join request',
            name,
            paragraphs: [p`Your request to join ${clubName} was declined.`],
          }),
    });
    return { sent: true };
  } catch (err) {
    console.error('Failed to send join-response email:', err.message);
    return { sent: false };
  }
}

// Notifies a user that an admin removed their club membership.
export async function sendClubMembershipRemovedEmail({ to, name, clubName }) {
  const t = getTransporter();
  if (!t) {
    console.warn(`SMTP not configured — would have told ${to} their membership in "${clubName}" was removed`);
    return { sent: false };
  }

  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: `You've been removed from ${clubName}`,
      ...renderEmail({
        heading: 'Your club membership has ended',
        name,
        paragraphs: [
          p`You’ve been removed from ${clubName} on RunNation.`,
          p`You’re welcome to ask to join again anytime.`,
        ],
      }),
    });
    return { sent: true };
  } catch (err) {
    console.error('Failed to send membership-removed email:', err.message);
    return { sent: false };
  }
}

// Everyone who receives messages from the /contact page. CONTACT_RECIPIENTS
// (comma-separated) overrides this list without a code change.
const CONTACT_RECIPIENTS = (process.env.CONTACT_RECIPIENTS ||
  'umer@solutionserp.com,aamir@vedaray.com,adnansohailll@gmail.com')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// Forwards a /contact form message to the RunNation team. Reply-To is the
// sender, so hitting Reply answers them directly. Unlike the others, the
// caller needs to know whether it went: { sent: false } means the message
// was lost and the visitor should be told.
export async function sendContactEmail({ name, email, topic, message }) {
  const t = getTransporter();
  if (!t) {
    console.warn(`SMTP not configured — contact message from ${name} <${email}> (${topic}):\n${message}`);
    return { sent: false };
  }

  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: CONTACT_RECIPIENTS,
      replyTo: { name, address: email },
      subject: `[RunNation contact] ${topic} from ${name}`,
      ...renderEmail({
        heading: 'New message from the contact page',
        name: 'RunNation team',
        paragraphs: [
          p`From ${name} (${email})`,
          p`Topic: ${topic}`,
          plain(message),
        ],
        footnote: 'Reply to this email to answer them directly.',
      }),
    });
    return { sent: true };
  } catch (err) {
    console.error('Failed to send contact email:', err.message);
    return { sent: false };
  }
}

// Tells a listing's owner that someone made an offer on it. Same never-throws
// contract as the others.
export async function sendExchangeOfferEmail({ to, ownerName, offererName, listingTitle, listingId, offer, message }) {
  const t = getTransporter();
  const listingUrl = `${process.env.APP_URL || 'http://localhost:5173'}/exchange/${listingId}`;
  if (!t) {
    console.warn(`SMTP not configured — would have told ${to} about ${offererName}'s offer on "${listingTitle}"`);
    return { sent: false };
  }

  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: `New offer on ${listingTitle}`,
      ...renderEmail({
        heading: 'You have a new offer',
        name: ownerName,
        paragraphs: [
          p`${offererName} made an offer on your ${listingTitle}: ${offer}.`,
          ...(message ? [plain(message)] : []),
        ],
        button: { label: 'See the offer', url: listingUrl },
      }),
    });
    return { sent: true };
  } catch (err) {
    console.error('Failed to send exchange offer email:', err.message);
    return { sent: false };
  }
}

// Tells the person who made an offer that it was accepted, with the owner's
// contact details so the two of them can arrange the swap.
export async function sendExchangeOfferAcceptedEmail({ to, name, owner, listingTitle, listingId }) {
  const t = getTransporter();
  const listingUrl = `${process.env.APP_URL || 'http://localhost:5173'}/exchange/${listingId}`;
  if (!t) {
    console.warn(`SMTP not configured — would have told ${to} their offer on "${listingTitle}" was accepted`);
    return { sent: false };
  }

  const ownerName = owner.name || 'The owner';
  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: `Your offer on ${listingTitle} was accepted`,
      ...renderEmail({
        heading: 'It’s a swap!',
        name,
        paragraphs: [
          p`${ownerName} accepted your offer on ${listingTitle}.`,
          owner.phone
            ? p`Get in touch to arrange the swap: ${owner.email} or ${owner.phone}.`
            : p`Get in touch to arrange the swap: ${owner.email}.`,
        ],
        button: { label: 'See the trade', url: listingUrl },
      }),
    });
    return { sent: true };
  } catch (err) {
    console.error('Failed to send exchange accepted email:', err.message);
    return { sent: false };
  }
}
