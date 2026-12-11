import { IconCalendar } from "./icons.jsx";
import ComingSoon from "./ComingSoon.jsx";

export default function Events() {
  return (
    <ComingSoon
      title="Events"
      accent="pink"
      icon={<IconCalendar />}
      headline="Socials, clinics,"
      highlight="and special runs."
      note="Dates on the way"
      text="Beyond the weekly runs, clubs host plenty more — post-run socials, workshops, holiday runs, and meetups. They’ll all live here."
      features={[
        "Club socials, clinics, and themed runs",
        "RSVP and see who else is going",
        "Never miss what your clubs are planning",
      ]}
    />
  );
}
