import { useEffect, useRef, useState } from "react";
import "./home.css";
import { IconMap } from "./icons.jsx";
import { formatTime12h, loadGoogleMaps } from "./utils.jsx";
import { runWhere } from "./runUtils.js";

/* Styled by home.css, so this must render inside a .home element. */

const escapeHtml = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

const LIGHT_MAP = [
  { elementType: "geometry", stylers: [{ color: "#f2f1ee" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#6a6784" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f7f6f3" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#cdc9d9" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "road", elementType: "labels", stylers: [{ visibility: "simplified" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#d3e2fb" }] },
];

const DARK_MAP = [
  { elementType: "geometry", stylers: [{ color: "#1b1838" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#9a96b8" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#15122e" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#3a3566" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2a2650" }] },
  { featureType: "road", elementType: "labels", stylers: [{ visibility: "simplified" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0f0d24" }] },
];

const isDark = () => document.documentElement.getAttribute("data-theme") === "dark";

const pinIcon = (maps, active) => {
  const fill = active ? "#15122E" : "#FF5A1F";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 28 36"><path d="M14 1C7 1 1.5 6.6 1.5 13.6 1.5 23 14 35 14 35s12.5-12 12.5-21.4C26.5 6.6 21 1 14 1z" fill="${fill}" stroke="#fff" stroke-width="2"/><circle cx="14" cy="13.5" r="4.5" fill="#fff"/></svg>`;
  const w = active ? 36 : 28;
  const h = active ? 46 : 36;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(w, h),
    anchor: new maps.Point(w / 2, h),
  };
};

const METERS_PER_MILE = 1609.34;

/* Set once Google turns the key down (over its daily limit, billing, and so
   on), so other pages don't ask again until the site is reloaded. */
let mapsRefused = false;

/* Pins for `runs`, with the `activeId` run highlighted. `center` ({ lat, lng })
   and `radiusMiles` draw the area being searched. `singleZoom` is how close to
   zoom in when there's only one pin. */
export default function RunMap({ runs, activeId, center = null, radiusMiles = 0, singleZoom = 12 }) {
  const elRef      = useRef(null);
  const mapRef     = useRef(null);
  const infoRef    = useRef(null);
  const markersRef = useRef(new Map());
  const fitRef     = useRef(() => {});
  const [ready, setReady]   = useState(false);
  const [failed, setFailed] = useState(mapsRefused);

  /* Create the map the first time it's about to be seen. Google counts every
     map created against a daily limit, so ones nobody scrolls to, or that are
     hidden behind the list on phones, shouldn't use it up. */
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    let cancelled = false;

    // Google reports a refused key only by putting its own error box inside
    // the map; there's no callback for it.
    const refusal = new MutationObserver(() => {
      if (!el.querySelector(".dismissButton, .gm-err-container")) return;
      refusal.disconnect();
      mapsRefused = true;
      setReady(false);
      setFailed(true);
    });

    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      loadGoogleMaps()
        .then((maps) => {
          if (cancelled || mapRef.current) return;
          refusal.observe(el, { childList: true, subtree: true });
          mapRef.current = new maps.Map(el, {
            center: { lat: 39.5, lng: -98.35 },
            zoom: 4,
            styles: isDark() ? DARK_MAP : LIGHT_MAP,
            disableDefaultUI: true,
            zoomControl: true,
            gestureHandling: "cooperative",
          });
          infoRef.current = new maps.InfoWindow();
          setReady(true);
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    }, { rootMargin: "200px" });
    seen.observe(el);

    return () => {
      cancelled = true;
      seen.disconnect();
      refusal.disconnect();
    };
  }, []);

  /* Follow the site's light/dark toggle */
  useEffect(() => {
    if (!ready) return;
    const observer = new MutationObserver(() =>
      mapRef.current.setOptions({ styles: isDark() ? DARK_MAP : LIGHT_MAP })
    );
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [ready]);

  /* The map can start out hidden (the list/map switch on phones). Google can't
     frame the pins at zero size, so frame them again once it has some. */
  useEffect(() => {
    if (!ready) return;
    let wasHidden = elRef.current.offsetWidth === 0;
    const observer = new ResizeObserver(([entry]) => {
      const hidden = entry.contentRect.width === 0;
      if (wasHidden && !hidden) fitRef.current();
      wasHidden = hidden;
    });
    observer.observe(elRef.current);
    return () => observer.disconnect();
  }, [ready]);

  const lat = center?.lat;
  const lng = center?.lng;

  /* Redraw pins whenever the set of runs, or the search area, changes */
  useEffect(() => {
    if (!ready) return;
    const maps = window.google.maps;
    const map = mapRef.current;

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = new Map();
    infoRef.current.close();

    const bounds = new maps.LatLngBounds();
    let count = 0;

    runs.forEach((run) => {
      if (run.latitude == null || run.longitude == null) return;
      const position = { lat: Number(run.latitude), lng: Number(run.longitude) };
      const marker = new maps.Marker({
        map,
        position,
        title: run.run_name || run.meetup_location,
        icon: pinIcon(maps, false),
      });
      marker.addListener("click", () => {
        infoRef.current.setContent(`
          <div class="map-info-window">
            <strong>${escapeHtml(run.run_name || run.meetup_location)}</strong>
            ${run.club_name ? `<div>${escapeHtml(run.club_name)}</div>` : ""}
            <div>${escapeHtml(run.weekday)} · ${escapeHtml(formatTime12h(run.start_times) || "Time TBA")}</div>
            <div>${escapeHtml(runWhere(run))}</div>
            <a href="/run/${encodeURIComponent(run.id)}">View run →</a>
          </div>
        `);
        infoRef.current.open({ map, anchor: marker });
      });
      markersRef.current.set(run.id, marker);
      bounds.extend(position);
      count++;
    });

    const area = [];
    if (lat != null && lng != null) {
      area.push(
        new maps.Circle({
          map,
          center: { lat, lng },
          radius: radiusMiles * METERS_PER_MILE,
          clickable: false,
          strokeColor: "#2D6BFF",
          strokeOpacity: 0.7,
          strokeWeight: 2,
          fillColor: "#2D6BFF",
          fillOpacity: 0.08,
        }),
        new maps.Marker({
          map,
          position: { lat, lng },
          clickable: false,
          zIndex: 999,
          title: "Your search",
          icon: {
            path: maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: "#2D6BFF",
            fillOpacity: 1,
            strokeColor: "#fff",
            strokeWeight: 3,
          },
        })
      );
      bounds.union(area[0].getBounds());
    }

    fitRef.current = () => {
      if (area.length) {
        map.fitBounds(bounds, 24);
      } else if (count === 1) {
        map.setCenter(bounds.getCenter());
        map.setZoom(singleZoom);
      } else if (count > 1) {
        map.fitBounds(bounds, 56);
      }
    };
    fitRef.current();

    return () => area.forEach((shape) => shape.setMap(null));
  }, [ready, runs, lat, lng, radiusMiles, singleZoom]);

  /* Highlight the pin for the row being hovered in the list */
  useEffect(() => {
    if (!ready) return;
    const maps = window.google.maps;
    markersRef.current.forEach((marker, id) => {
      const on = id === activeId;
      marker.setIcon(pinIcon(maps, on));
      marker.setZIndex(on ? 1000 : null);
    });
  }, [ready, activeId, runs]);

  return (
    <div className="h-map">
      {/* Keys keep React from reusing the map's element, with Google's error
          box still inside it, for the message */}
      {failed ? (
        <div key="message" className="h-map-fallback">
          <IconMap />
          <p>The map isn’t available right now.</p>
        </div>
      ) : (
        <div key="map" ref={elRef} className="h-map-canvas" />
      )}
    </div>
  );
}
