import "./home.css";

/* First name for the bib; capped so a long one still fits. */
const bibName = (name) => {
  const first = String(name || "").trim().split(/\s+/)[0];
  return first.length > 12 ? `${first.slice(0, 11)}…` : first;
};

/* A race bib with the runner's first name, or `fallback` until there is one.
   Decorative. Styled by home.css, so it must render inside a .home element;
   its shadow takes the surrounding .acc-* colour. */
export default function RaceBib({ name, fallback = "GO!", note, icon }) {
  const text = bibName(name) || fallback;
  return (
    <div className="h-bib" aria-hidden="true">
      <span className="h-bib-label">RunNation</span>
      <span className="h-bib-name" style={{ "--chars": Math.max(text.length, 4) }}>{text}</span>
      {note && <span className="h-bib-note">{note}</span>}
      {icon && <span className="h-bib-icon">{icon}</span>}
    </div>
  );
}
