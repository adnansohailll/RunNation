import { useEffect } from "react";
import { Link } from "react-router-dom";
import "./home.css";
import "./legal.css";

export const CONTACT_EMAIL = "aamir@vedaray.com";

/* Shared layout for the Privacy Policy and Terms and Conditions pages:
   a short hero, then numbered sections with a sticky contents list on
   wide screens. Each section is { id, title, body } where body is JSX. */
export default function LegalPage({ eyebrow, title, highlight, lede, updated, sections, related }) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  return (
    <main className="home lg">
      <section className="h-hero lg-hero">
        <div className="h-wrap">
          <p className="h-eyebrow">{eyebrow}</p>
          <h1 className="h-h1">
            {title} <span className="h-grad">{highlight}</span>
          </h1>
          <p className="h-lede">{lede}</p>
          <p className="h-mono lg-updated">Last updated {updated}</p>
        </div>
      </section>

      <section className="h-section lg-body">
        <div className="h-wrap lg-grid">
          <nav className="lg-toc" aria-label="On this page">
            <p className="h-eyebrow">On this page</p>
            <ol>
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>
                    <span className="h-mono">{String(i + 1).padStart(2, "0")}</span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="lg-article">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} className="lg-section">
                <h2>
                  <span className="h-mono">{String(i + 1).padStart(2, "0")}</span>
                  {s.title}
                </h2>
                {s.body}
              </section>
            ))}

            <aside className="lg-contact">
              <p>
                Questions? Email us at{" "}
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
              </p>
              <Link to={related.to} className="h-textlink">{related.label}</Link>
            </aside>
          </article>
        </div>
      </section>
    </main>
  );
}
