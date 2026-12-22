import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router-dom";
import "./home.css";
import "./clubs.css";
import "./exchange.css";
import { IconArrowRight, IconPlus, IconSearch, IconSwap, IconX } from "./icons.jsx";
import { authFetch, useAuth } from "./auth/useAuth.js";
import { useToast } from "./toast/useToast.js";
import { errorMessage } from "./utils.jsx";
import { plural } from "./clubUtils.js";
import ExchangeCard from "./ExchangeCard.jsx";
import ExchangeForm from "./ExchangeForm.jsx";
import { OfferStatus } from "./ExchangeListing.jsx";
import {
  ALL_CATEGORIES, CATEGORIES, categoryFor, displayName, fold, getJson, offerSummary, timeAgo,
} from "./exchangeUtils.js";

const SORTS = [
  { key: "newest", label: "Newest",      compare: (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id },
  { key: "oldest", label: "Oldest",      compare: (a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id },
  { key: "offers", label: "Most offers", compare: (a, b) => b.offer_count - a.offer_count || b.id - a.id },
];

const TABS = [
  { key: "browse",   label: "Browse" },
  { key: "listings", label: "My listings" },
  { key: "offers",   label: "My offers" },
];

const PAGE_SIZE = 12;

const listingText = (l) =>
  fold([l.title, l.description, l.wants, l.city, l.state, l.size, l.user_name, categoryFor(l.category).label].join(" "));

const HOW_IT_WORKS = [
  { title: "List it", text: "Snap the shoes, bib or gear you’re done with, and say what you’d like for it.", acc: "flame" },
  { title: "Get offers", text: "Runners offer one of their own listings, or tell you what they’ll give.", acc: "pink" },
  { title: "Swap", text: "Accept the offer you like and you’ll both see each other’s contact details.", acc: "blue" },
];

function HowItWorks() {
  return (
    <ol className="x-how" aria-label="How the Exchange works">
      {HOW_IT_WORKS.map((s, i) => (
        <li key={s.title} className={`acc-${s.acc}`}>
          <span className="x-how-num">{i + 1}</span>
          <span>
            <strong>{s.title}</strong>
            <span>{s.text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/* ---- "My offers" tab: offers the user has made on other people's items ---- */
function MyOffers({ offers, onWithdraw, busyId }) {
  if (offers.length === 0) {
    return (
      <div className="h-empty c-empty">
        <IconSwap />
        <p>You haven’t made any offers yet. Find something you like and offer a swap.</p>
      </div>
    );
  }
  return (
    <ul className="x-offer-list">
      {offers.map((o) => {
        const cat = categoryFor(o.listing.category);
        return (
          <li key={o.id} className={`x-offer-row acc-${cat.accent}`}>
            <Link to={`/exchange/${o.listing.id}`} className="x-offer-thumb">
              {o.listing.photo ? <img src={o.listing.photo} alt="" loading="lazy" /> : <cat.icon />}
            </Link>
            <div className="x-offer-row-body">
              <div className="x-offer-row-head">
                <Link to={`/exchange/${o.listing.id}`} className="x-offer-row-title">{o.listing.title}</Link>
                <OfferStatus status={o.status} />
              </div>
              <p className="x-offer-row-meta">
                {displayName(o.owner_name)} · {o.listing_city} · offered {timeAgo(o.created_at)}
              </p>
              <p className="x-offer-row-give"><IconSwap /> You offered <b>{offerSummary(o) || "—"}</b></p>
              {o.status === "accepted" && o.contact && (
                <p className="x-offer-row-contact">
                  Arrange the swap with {displayName(o.contact.name)}:{" "}
                  <a href={`mailto:${o.contact.email}`}>{o.contact.email}</a>
                  {o.contact.phone && <> · <a href={`tel:${o.contact.phone}`}>{o.contact.phone}</a></>}
                </p>
              )}
            </div>
            {o.status === "pending" && (
              <button type="button" className="adm-btn x-offer-row-action" onClick={() => onWithdraw(o)} disabled={busyId === o.id}>
                {busyId === o.id ? "Withdrawing…" : "Withdraw"}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function Exchange() {
  const { token } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [listings, setListings] = useState([]);
  const [tradedCount, setTradedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [mine, setMine] = useState(null); // { listings, offers } once loaded
  const [mineError, setMineError] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busyOfferId, setBusyOfferId] = useState(null);

  useEffect(() => {
    getJson("/api/exchange/listings")
      .then((data) => {
        setListings(data.listings || []);
        setTradedCount(data.tradedCount || 0);
      })
      .catch((err) => setError(errorMessage(err, "Failed to load the Exchange.")))
      .finally(() => setLoading(false));
  }, []);

  const loadMine = useCallback(() => {
    if (!token) return;
    authFetch("/api/exchange/mine", token)
      .then((data) => {
        setMine(data);
        setMineError(null);
      })
      .catch((err) => setMineError(errorMessage(err, "Failed to load your listings.")));
  }, [token]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  /* Filters live in the URL, like the clubs directory, so they survive going
     to a listing and back. */
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === searchParams.get("tab"))?.key ?? "browse";
  const category = CATEGORIES.find((c) => c.key === searchParams.get("cat"))?.key ?? "all";
  const sort = SORTS.find((s) => s.key === searchParams.get("sort")) ?? SORTS[0];

  const [query, setQuery] = useState(() => searchParams.get("search") || "");
  const { key: locationKey } = useLocation();
  const navigationType = useNavigationType();
  const [prevKey, setPrevKey] = useState(locationKey);
  if (locationKey !== prevKey) {
    setPrevKey(locationKey);
    if (navigationType !== "REPLACE") setQuery(searchParams.get("search") || "");
  }
  const search = query.trim();

  const updateParam = (name, value) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(name, value);
    else next.delete(name);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const changeSearch = (value) => {
    setQuery(value);
    const next = new URLSearchParams(window.location.search);
    if (value.trim()) next.set("search", value.trim());
    else next.delete("search");
    next.delete("tab"); // searching always means browsing
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const clearFilters = () => {
    setQuery("");
    setSearchParams(sort === SORTS[0] ? {} : { sort: sort.key }, { replace: true, preventScrollReset: true });
  };

  /* "Show more" paging; starts over whenever the filters change */
  const [limit, setLimit] = useState(PAGE_SIZE);
  const filterKey = `${search}|${category}|${sort.key}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setLimit(PAGE_SIZE);
  }

  const searched = useMemo(() => {
    const q = fold(search);
    return q ? listings.filter((l) => listingText(l).includes(q)) : listings;
  }, [listings, search]);

  const countIn = (key) => (key === "all" ? searched.length : searched.filter((l) => l.category === key).length);

  const results = useMemo(
    () => searched.filter((l) => category === "all" || l.category === category).sort(sort.compare),
    [searched, category, sort]
  );
  const shown = results.slice(0, limit);

  const cities = useMemo(() => new Set(listings.map((l) => fold(l.city))).size, [listings]);
  const filtered = Boolean(search) || category !== "all";
  const summary = [
    category !== "all" && `in ${categoryFor(category).label.toLowerCase()}`,
    search && `matching “${search}”`,
  ].filter(Boolean).join(" ");

  const openForm = () => {
    if (!token) {
      navigate("/login", { state: { from: "/exchange" } });
      return;
    }
    setFormOpen(true);
  };

  const onSaved = (id) => {
    setFormOpen(false);
    showToast("Your item is listed. Offers will show up on its page.");
    navigate(`/exchange/${id}`);
  };

  const withdraw = async (offer) => {
    if (!confirm(`Withdraw your offer on “${offer.listing.title}”?`)) return;
    setBusyOfferId(offer.id);
    try {
      await authFetch(`/api/exchange/offers/${offer.id}`, token, { method: "DELETE" });
      showToast("Offer withdrawn.");
      loadMine();
    } catch (err) {
      showToast(errorMessage(err, "Couldn’t withdraw the offer."), "error");
    } finally {
      setBusyOfferId(null);
    }
  };

  const pendingOnMine = mine?.listings.reduce((n, l) => n + (l.status === "active" ? l.offer_count : 0), 0) ?? 0;
  const tabCount = { listings: mine?.listings.length, offers: mine?.offers.length };
  const lastListing = mine?.listings[0];

  return (
    <main className="home x-page">
      <section className="h-hero c-hero x-hero">
        <div className="h-wrap c-hero-inner">
          <div>
            <p className="h-eyebrow h-eyebrow-live">
              <span className="h-pulse" aria-hidden="true" />
              Runner exchange
            </p>
            <h1 className="h-h1">
              Swap the gear
              <br />
              <span className="h-grad">you don’t run in.</span>
            </h1>
            <p className="h-lede">
              Shoes that didn’t fit, a bib for a race you can’t make, a watch you’ve upgraded from.
              List it, and trade with runners near you. No money changes hands.
            </p>

            <form className="h-search" role="search" onSubmit={(e) => e.preventDefault()}>
              <IconSearch />
              <label htmlFor="x-search-input" className="h-sr">Search the exchange</label>
              <input
                id="x-search-input"
                type="text"
                enterKeyHint="search"
                autoComplete="off"
                placeholder="Shoes, bibs, a city, a brand…"
                value={query}
                onChange={(e) => changeSearch(e.target.value)}
              />
              {query && (
                <button type="button" className="c-search-clear" aria-label="Clear search" onClick={() => changeSearch("")}>
                  <IconX />
                </button>
              )}
            </form>

            <div className="x-hero-actions">
              <button type="button" className="h-btn h-btn-primary" onClick={openForm}>
                <IconPlus /> List an item
              </button>
              <dl className="x-hero-stats">
                <div><dt>up for swap</dt><dd>{loading || error ? "—" : listings.length}</dd></div>
                <div><dt>swaps made</dt><dd>{loading || error ? "—" : tradedCount}</dd></div>
                <div><dt>cities</dt><dd>{loading || error ? "—" : cities}</dd></div>
              </dl>
            </div>
          </div>

          <HowItWorks />
        </div>
      </section>

      <section className="h-section c-directory x-directory">
        <div className="h-wrap">
          <div className="c-filter-head">
            <h2 className="c-filter-title">
              {tab === "browse" ? "What are you looking for?" : tab === "listings" ? "Your listings" : "Offers you’ve made"}
            </h2>
            {token && (
              <div className="h-tabs" role="tablist" aria-label="Exchange views">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.key}
                    className={tab === t.key ? "active" : ""}
                    onClick={() => updateParam("tab", t.key === "browse" ? null : t.key)}
                  >
                    {t.label}
                    {t.key !== "browse" && <em>{tabCount[t.key] ?? "–"}</em>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {tab === "browse" && (
            error ? (
              <div className="h-error" role="alert">{error}</div>
            ) : (
              <>
                <div className="h-days x-cats" role="group" aria-label="Category">
                  {[ALL_CATEGORIES, ...CATEGORIES].map((c) => {
                    const Icon = c.icon;
                    const count = countIn(c.key);
                    const on = category === c.key;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        className={`h-day x-cat acc-${c.accent}${on ? " active" : ""}${!loading && count === 0 && !on ? " empty" : ""}`}
                        aria-pressed={on}
                        onClick={() => updateParam("cat", c.key === "all" || on ? null : c.key)}
                      >
                        <span className="h-day-name"><Icon /></span>
                        <span className="x-cat-label">
                          <strong>{c.label}</strong>
                          <span className="h-mono">{loading ? "…" : plural(count, "item")}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="c-results-head">
                  <p className="c-results-count" role="status">
                    <strong>{loading ? "Loading listings…" : plural(results.length, "item")}</strong>
                    {!loading && summary && <span> {summary}</span>}
                  </p>
                  <div className="c-results-tools">
                    {filtered && (
                      <button type="button" className="c-clear" onClick={clearFilters}>
                        <IconX /> Clear filters
                      </button>
                    )}
                    <label className="c-sort">
                      <span>Sort</span>
                      <select
                        value={sort.key}
                        onChange={(e) => updateParam("sort", e.target.value === SORTS[0].key ? null : e.target.value)}
                      >
                        {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                      </select>
                    </label>
                  </div>
                </div>

                {loading ? (
                  <div className="x-grid">
                    {Array.from({ length: 8 }, (_, i) => <div key={i} className="x-card h-skel x-card-skel" />)}
                  </div>
                ) : results.length === 0 ? (
                  <div className="h-empty c-empty x-empty">
                    <IconSwap />
                    <p>
                      {filtered
                        ? "Nothing matches that yet. Try another category or search, or list what you have."
                        : "Nothing’s up for swap yet. Be the first to list something!"}
                    </p>
                    <button type="button" className="h-btn h-btn-primary" onClick={openForm}>
                      <IconPlus /> List an item
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="x-grid">
                      {shown.map((l) => <ExchangeCard key={l.id} listing={l} />)}
                    </div>
                    {results.length > shown.length && (
                      <div className="x-more">
                        <button type="button" className="h-btn h-btn-line" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
                          Show more <span className="x-more-count">{shown.length} of {results.length}</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )
          )}

          {tab !== "browse" && !token && (
            <div className="h-empty c-empty">
              <IconSwap />
              <p>Log in to see your listings and offers.</p>
              <Link to="/login" state={{ from: "/exchange" }} className="h-btn h-btn-primary">Log in</Link>
            </div>
          )}

          {tab !== "browse" && token && (
            mineError ? (
              <div className="h-error" role="alert">{mineError}</div>
            ) : !mine ? (
              <div className="x-grid">
                {[0, 1, 2, 3].map((i) => <div key={i} className="x-card h-skel x-card-skel" />)}
              </div>
            ) : tab === "listings" ? (
              <>
                {pendingOnMine > 0 && (
                  <p className="x-notice acc-flame">
                    <IconSwap /> You have <strong>{plural(pendingOnMine, "offer")}</strong> waiting for an answer. Open a listing to accept or decline.
                  </p>
                )}
                <div className="x-grid">
                  <button type="button" className="x-card x-card-new" onClick={openForm}>
                    <span className="x-card-new-icon"><IconPlus /></span>
                    <strong>List an item</strong>
                    <span>Shoes, a bib, apparel, a watch…</span>
                  </button>
                  {mine.listings.map((l) => <ExchangeCard key={l.id} listing={l} />)}
                </div>
              </>
            ) : (
              <MyOffers offers={mine.offers} onWithdraw={withdraw} busyId={busyOfferId} />
            )
          )}

          {tab === "browse" && !loading && !error && !token && (
            <p className="x-signin-nudge">
              Got something to swap? <Link to="/signup">Create an account</Link> or <Link to="/login" state={{ from: "/exchange" }}>log in</Link> to list it. <IconArrowRight />
            </p>
          )}
        </div>
      </section>

      {formOpen && (
        <ExchangeForm
          defaults={lastListing && { city: lastListing.city, state: lastListing.state }}
          onClose={() => setFormOpen(false)}
          onSaved={onSaved}
        />
      )}
    </main>
  );
}
