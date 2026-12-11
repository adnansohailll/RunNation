import { IconRoute } from "./icons.jsx";
import ComingSoon from "./ComingSoon.jsx";

export default function Races() {
  return (
    <ComingSoon
      title="Races"
      accent="flame"
      icon={<IconRoute />}
      headline="The race calendar"
      highlight="is almost here."
      note="Training in progress"
      text="Soon you’ll find local 5Ks, 10Ks, half marathons and marathons — with dates, distances, and the clubs training for them."
      features={[
        "Races by city, date, and distance",
        "See which clubs are training for each race",
        "Save the races you’re eyeing",
      ]}
    />
  );
}
