import { Link } from "react-router-dom";
import "./home.css";
import "./coming-soon.css";
import { IconArrowRight, IconCheckCircle } from "./icons.jsx";
import RaceBib from "./RaceBib.jsx";

/* Shared "Coming soon" page for sections that don't have data yet
   (Races, Events, Instructors, Exchange, Shop). Each page passes its own
   copy, icon, and accent (flame | pink | blue | mint | violet). The
   buttons point people at the parts of the site that already have data. */
export default function ComingSoon({ title, headline, highlight, text, features, note, icon, accent }) {
  return (
    <main className="home cs">
      <section className={`h-hero cs-hero acc-${accent}`}>
        <div className="h-wrap cs-grid">
          <div>
            <p className="h-eyebrow h-eyebrow-live">
              <span className="h-pulse" aria-hidden="true" />
              {title} · Coming soon
            </p>
            <h1 className="h-h1">
              {headline}
              <br />
              <span className="h-grad">{highlight}</span>
            </h1>
            <p className="h-lede">{text}</p>

            <ul className="cs-list" aria-label="What’s coming">
              {features.map((f) => (
                <li key={f}><IconCheckCircle /> {f}</li>
              ))}
            </ul>

            <div className="cs-actions">
              <Link to="/clubs" className="h-btn h-btn-primary">Find a run club <IconArrowRight /></Link>
              <Link to="/runs" className="h-btn h-btn-line">Browse weekly runs</Link>
            </div>
          </div>

          <RaceBib fallback="SOON" note={note} icon={icon} />
        </div>
      </section>
    </main>
  );
}
