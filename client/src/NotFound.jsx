import { Link } from "react-router-dom";
import "./home.css";
import "./coming-soon.css";
import { IconArrowRight } from "./icons.jsx";
import RaceBib from "./RaceBib.jsx";

/* Any address that isn't a page. Shares the coming soon layout. */
export default function NotFound() {
  return (
    <main className="home cs">
      <section className="h-hero cs-hero acc-pink">
        <div className="h-wrap cs-grid">
          <div>
            <p className="h-eyebrow">Page not found</p>
            <h1 className="h-h1">
              Looks like you
              <br />
              <span className="h-grad">took a wrong turn.</span>
            </h1>
            <p className="h-lede">This page doesn’t exist, or it has moved. Let’s get you back on the route.</p>
            <div className="cs-actions">
              <Link to="/" className="h-btn h-btn-primary">Go to the home page <IconArrowRight /></Link>
              <Link to="/runs" className="h-btn h-btn-line">Browse weekly runs</Link>
            </div>
          </div>
          <RaceBib fallback="404" note="Off course" />
        </div>
      </section>
    </main>
  );
}
