import LegalPage, { CONTACT_EMAIL } from "./LegalPage.jsx";

const Email = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

const SECTIONS = [
  {
    id: "overview",
    title: "Overview",
    body: (
      <p>
        <strong>Run Nation</strong> ("we," "our," or "us") respects your privacy. This Privacy Policy explains how we
        collect, use, and protect information when you visit our platform to discover or submit weekly run clubs in the
        United States.
      </p>
    ),
  },
  {
    id: "collect",
    title: "Information We Collect",
    body: (
      <>
        <p>Depending on how you interact with Run Nation, we may collect:</p>
        <ul>
          <li>
            <strong>Information You Provide Directly:</strong> If you submit a new run club, contact us, or create an
            account (if applicable), we may collect your name, email address, club name, city/state, meeting schedule,
            and public social media links.
          </li>
          <li>
            <strong>Automatically Collected Usage Data:</strong> Like most modern websites, our hosting and analytics
            providers may automatically log standard technical data such as your IP address, browser type, device type,
            referring pages, and pages viewed.
          </li>
          <li>
            <strong>Location Preferences:</strong> If you search or filter runs by city, state, or ZIP code, we process
            that query to display relevant local run clubs. We do not continuously track your real-time GPS location in
            the background.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "use",
    title: "How We Use Your Information",
    body: (
      <>
        <p>We use the information collected to:</p>
        <ul>
          <li>Display and maintain an accurate directory of US weekly run clubs.</li>
          <li>Verify and publish user-submitted run club listings.</li>
          <li>Respond to support requests, corrections, or removal inquiries.</li>
          <li>Monitor platform performance, prevent spam, and improve user experience.</li>
        </ul>
      </>
    ),
  },
  {
    id: "sharing",
    title: "Sharing of Information",
    body: (
      <>
        <p>
          We <strong>do not sell, rent, or trade</strong> your personal information to third parties. We only share
          data in the following limited ways:
        </p>
        <ul>
          <li>
            <strong>Public Directory Information:</strong> Details submitted specifically for a public run club listing
            (such as club name, meeting spot, schedule, and public social handles) are displayed publicly on the
            platform.
          </li>
          <li>
            <strong>Service Providers:</strong> We rely on trusted third-party infrastructure, hosting, database, and
            analytics providers strictly to operate and maintain the platform.
          </li>
          <li>
            <strong>Legal Compliance:</strong> We may disclose information if required to comply with applicable US
            laws, court orders, or valid legal processes.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and Local Storage",
    body: (
      <p>
        Run Nation may use essential cookies or browser local storage to remember your search filters, preferred
        city/state, or session preferences, as well as basic privacy-friendly analytics to understand site traffic. You
        can disable cookies through your browser settings at any time.
      </p>
    ),
  },
  {
    id: "security",
    title: "Data Security and Retention",
    body: (
      <p>
        We implement reasonable administrative and technical safeguards to protect information submitted through our
        platform. However, no internet transmission is 100% secure. We retain club listing data for as long as the club
        remains active in our directory or until an organizer requests removal.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your Privacy Rights (US Residents)",
    body: (
      <>
        <p>
          Depending on your state of residence (including California, Virginia, Colorado, and other states with consumer
          privacy laws), you may have the right to:
        </p>
        <ul>
          <li>Request access to the personal information we hold about you.</li>
          <li>Request correction or deletion of your personal information or club contact details.</li>
          <li>Opt out of any non-essential analytics tracking.</li>
        </ul>
        <p>
          To exercise any of these rights, email us at <strong><Email /></strong>.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children’s Privacy",
    body: (
      <p>
        Run Nation is intended for general audiences and is not directed toward children under the age of 13. We do not
        knowingly collect personal information from children under 13 in compliance with the Children's Online Privacy
        Protection Act (COPPA).
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to This Policy",
    body: (
      <p>
        We may update this Privacy Policy periodically as we add new features to Run Nation. Any updates will be posted
        on this page.
      </p>
    ),
  },
];

export default function Privacy() {
  return (
    <LegalPage
      eyebrow="Legal · Privacy"
      title="Privacy"
      highlight="Policy."
      lede="What we collect when you find or submit a run club on Run Nation, how we use it, and the choices you have."
      updated="December 16, 2026"
      sections={SECTIONS}
      related={{ to: "/terms", label: "Read our Terms and Conditions" }}
    />
  );
}
