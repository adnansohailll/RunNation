import LegalPage, { CONTACT_EMAIL } from "./LegalPage.jsx";

const Email = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

const SECTIONS = [
  {
    id: "acceptance",
    title: "Acceptance of Terms",
    body: (
      <p>
        Welcome to <strong>Run Nation</strong> ("we," "our," or "us"). By accessing or using our website, browsing run
        club directories, submitting a run club, or participating in any weekly group run listed on our platform, you
        agree to comply with and be bound by these Terms and Conditions. If you do not agree, please discontinue use of
        the platform.
      </p>
    ),
  },
  {
    id: "nature",
    title: "Nature of the Platform (Community Runs, Not Races)",
    body: (
      <>
        <p>
          Run Nation is an informational directory and community hub designed to connect runners with recurring, casual
          weekly runs organized by local run clubs across the United States.
        </p>
        <ul>
          <li>
            <strong>No Competitive Races:</strong> Events listed on Run Nation are informal, non-competitive social runs.
            They are not sanctioned races, do not feature official chip timing, and do not award cash, medals, or prizes.
          </li>
          <li>
            <strong>Independent Organizers:</strong> Run Nation acts solely as a listing platform. We do not own, manage,
            supervise, or directly host the individual run clubs or weekly meetups listed on the platform unless
            explicitly stated otherwise.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "risk",
    title: "Assumption of Risk and Physical Activity Waiver",
    body: (
      <>
        <p>
          Running on public roads, sidewalks, trails, and multi-use paths carries inherent risks, including but not
          limited to traffic hazards, uneven surfaces, extreme weather, physical exertion, and personal injury.
        </p>
        <ul>
          <li>
            <strong>Voluntary Participation:</strong> By attending any run discovered through Run Nation, you confirm
            that you are physically fit to participate and voluntarily assume all risks associated with outdoor physical
            activity.
          </li>
          <li>
            <strong>Traffic and Local Laws:</strong> Because weekly runs are casual meetups rather than closed-course
            races, streets are not closed to vehicular traffic. Participants must obey all local traffic signals,
            pedestrian laws, and safety guidelines.
          </li>
          <li>
            <strong>Release of Liability:</strong> To the fullest extent permitted by applicable US law, you release and
            hold harmless Run Nation, its creators, affiliates, and contributors from any claims, injuries, damages, or
            losses arising from your attendance at a listed run or reliance on schedule information on the platform.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "accuracy",
    title: "Schedule Accuracy and Club Submissions",
    body: (
      <ul>
        <li>
          <strong>Verify Before Running:</strong> Weekly run times, meeting locations, and routes are subject to sudden
          changes due to weather, holidays, or organizer availability. Run Nation does not guarantee the accuracy of
          third-party club schedules. Always confirm details directly with the host club before attending.
        </li>
        <li>
          <strong>User-Submitted Content:</strong> If you submit a run club, event update, or link to our directory, you
          represent that the information is accurate, lawful, and that you have permission to share it. You grant Run
          Nation a non-exclusive, royalty-free right to display, format, and promote that listing on our platform.
        </li>
      </ul>
    ),
  },
  {
    id: "conduct",
    title: "Prohibited Conduct",
    body: (
      <>
        <p>When using Run Nation, you agree not to:</p>
        <ul>
          <li>Submit false, misleading, or spam run club listings.</li>
          <li>Harass, threaten, or discriminate against any run club organizer or participant.</li>
          <li>Scrape, copy, or automatically extract directory data from the platform for commercial resale.</li>
          <li>Upload malicious code or attempt to disrupt the availability of the platform.</li>
        </ul>
      </>
    ),
  },
  {
    id: "third-party",
    title: "Third-Party Links",
    body: (
      <p>
        Our directory contains links to external run club websites, social media pages, running groups, and
        registration forms. Run Nation is not responsible for the content, safety practices, or privacy policies of
        these external platforms.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Limitation of Liability",
    body: (
      <p>
        Run Nation is provided on an "as is" and "as available" basis without warranties of any kind. In no event shall
        Run Nation be liable for any indirect, incidental, or consequential damages resulting from your use of the
        platform or participation in community events.
      </p>
    ),
  },
  {
    id: "law",
    title: "Governing Law",
    body: (
      <p>
        These Terms and Conditions are governed by and construed in accordance with the laws of the United States,
        without regard to conflict of law principles.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact Information",
    body: (
      <p>
        For questions regarding these Terms, or to update or remove a run club listing, contact us at:{" "}
        <strong><Email /></strong>.
      </p>
    ),
  },
];

export default function Terms() {
  return (
    <LegalPage
      eyebrow="Legal · Terms"
      title="Terms and"
      highlight="Conditions."
      lede="The ground rules for using Run Nation: what the platform is, what it isn’t, and what we ask of everyone who browses, submits, or shows up for a run."
      updated="December 16, 2026"
      sections={SECTIONS}
      related={{ to: "/privacy", label: "Read our Privacy Policy" }}
    />
  );
}
