import { Link } from "react-router-dom";
import "./coming-soon.css";
import { IconArrowRight, IconCheckCircle } from "./icons.jsx";

/* Shared "Coming soon" page for sections that don't have data yet
   (Races, Events, Instructors, Exchange, Shop). Each page passes its own
   copy, icon, and accent (flame | pink | blue | mint | violet). The
   buttons point people at the parts of the site that already have data. */
export default function ComingSoon({ title, headline, text, features = [], icon, accent = "flame" }) {
  return (
    <main className={`cs cs-${accent}`}>
      <div className="cs-wrap">
        <div className="cs-copy">
          <p className="cs-pill">
            <span className="cs-pulse" aria-hidden="true" />
            Coming soon
          </p>
          <p className="cs-eyebrow">{title}</p>
          <h1 className="cs-title">{headline}</h1>
          <p className="cs-lede">{text}</p>

          {features.length > 0 && (
            <ul className="cs-list" aria-label="What's coming">
              {features.map((f) => (
                <li key={f}>
                  <IconCheckCircle />
                  {f}
                </li>
              ))}
            </ul>
          )}

          <div className="cs-actions">
            <Link to="/clubs" className="cs-btn cs-btn-primary">
              Find a run club <IconArrowRight />
            </Link>
            <Link to="/runs" className="cs-btn cs-btn-ghost">Browse weekly runs</Link>
          </div>
        </div>

        <div className="cs-visual" aria-hidden="true">
          <div className="cs-rings">
            <span />
            <span />
            <span />
          </div>
          <div className="cs-disc">{icon}</div>
          <span className="cs-tag cs-tag-a">On the way</span>
          <span className="cs-tag cs-tag-b">{title}</span>
        </div>
      </div>
    </main>
  );
}
