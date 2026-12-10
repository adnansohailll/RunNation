import { IconSwap } from "./icons.jsx";
import ComingSoon from "./ComingSoon.jsx";

export default function Exchange() {
  return (
    <ComingSoon
      title="Exchange"
      accent="mint"
      icon={<IconSwap />}
      headline="Swap bibs and shoes with runners near you."
      text="Can’t make a race? Got a pair that didn’t work out? The Exchange will help you pass them on to someone in the running community."
      features={[
        "Bib Exchange: pass on a race entry you can’t use",
        "Shoe Exchange: find a new home for lightly used pairs",
        "Trade with runners from your own clubs",
      ]}
    />
  );
}
