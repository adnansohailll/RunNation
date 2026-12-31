import "../home.css";
import "./auth-pages.css";

/* Shared frame for the login, signup, activation, and password reset pages: a headline (and
   on wide screens a bib) beside the card holding the form. */
export default function AuthLayout({ eyebrow, title, highlight, lede, bib, children }) {
  return (
    <main className="home a-page">
      <section className="h-hero a-hero">
        <div className="h-wrap a-grid">
          <div className="a-copy">
            <p className="h-eyebrow">{eyebrow}</p>
            <h1 className="h-h1">
              {title}
              <br />
              <span className="h-grad">{highlight}</span>
            </h1>
            {lede && <p className="h-lede">{lede}</p>}
            {bib}
          </div>
          <div className="a-card">{children}</div>
        </div>
      </section>
    </main>
  );
}
