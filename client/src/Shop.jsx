import { IconShop } from "./icons.jsx";
import ComingSoon from "./ComingSoon.jsx";

export default function Shop() {
  return (
    <ComingSoon
      title="Shop"
      accent="violet"
      icon={<IconShop />}
      headline="Gear up."
      highlight="The shop is coming."
      note="Fresh gear loading"
      text="Tees, caps, and race-day essentials for the runners and clubs who make every week count."
      features={[
        "RunNation tees, caps, and run gear",
        "Club merch for your crew",
        "Limited drops — first come, first served",
      ]}
    />
  );
}
