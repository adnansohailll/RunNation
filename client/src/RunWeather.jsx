import { useEffect, useState } from "react";
import { formatTime12h } from "./utils.jsx";

/* ---- WMO weather codes (as returned by Open-Meteo) mapped to a label + icon ---- */
const WEATHER_CODES = {
  0: { label: "Clear sky", icon: "☀️" },
  1: { label: "Mostly clear", icon: "🌤️" },
  2: { label: "Partly cloudy", icon: "⛅" },
  3: { label: "Overcast", icon: "☁️" },
  45: { label: "Fog", icon: "🌫️" },
  48: { label: "Fog", icon: "🌫️" },
  51: { label: "Light drizzle", icon: "🌦️" },
  53: { label: "Drizzle", icon: "🌦️" },
  55: { label: "Dense drizzle", icon: "🌧️" },
  56: { label: "Freezing drizzle", icon: "🌧️" },
  57: { label: "Freezing drizzle", icon: "🌧️" },
  61: { label: "Light rain", icon: "🌧️" },
  63: { label: "Rain", icon: "🌧️" },
  65: { label: "Heavy rain", icon: "🌧️" },
  66: { label: "Freezing rain", icon: "🌧️" },
  67: { label: "Freezing rain", icon: "🌧️" },
  71: { label: "Light snow", icon: "🌨️" },
  73: { label: "Snow", icon: "🌨️" },
  75: { label: "Heavy snow", icon: "❄️" },
  77: { label: "Snow grains", icon: "❄️" },
  80: { label: "Rain showers", icon: "🌦️" },
  81: { label: "Rain showers", icon: "🌦️" },
  82: { label: "Violent showers", icon: "⛈️" },
  85: { label: "Snow showers", icon: "🌨️" },
  86: { label: "Snow showers", icon: "🌨️" },
  95: { label: "Thunderstorm", icon: "⛈️" },
  96: { label: "Thunderstorm w/ hail", icon: "⛈️" },
  99: { label: "Thunderstorm w/ hail", icon: "⛈️" },
};

const weatherInfo = (code) => WEATHER_CODES[code] || { label: "—", icon: "🌡️" };

/* ---- Hourly weather around a run's start time on one date. Styled by
   run-detail.css. Render with a `key` per date, so each one starts fresh. ---- */
export default function RunWeather({ runId, date }) {
  const [data, setData]     = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/runs/${runId}/weather?date=${date}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setFailed(true));
    return () => { cancelled = true; };
  }, [runId, date]);

  if (failed) return <p className="rd-quiet">The weather couldn’t load right now.</p>;
  if (!data) {
    return (
      <div className="rd-hours" role="status">
        <span className="h-sr">Loading weather…</span>
        {[0, 1, 2].map((i) => <div key={i} className="rd-hour h-skel" />)}
      </div>
    );
  }
  if (!data.available) {
    return <p className="rd-quiet">{data.reason || "Weather isn’t available for this run."}</p>;
  }
  if (data.hourly.length === 0) {
    return <p className="rd-quiet">No forecast for this day yet. Check back closer to the run.</p>;
  }

  const startHour = String(data.startTime ?? "").padStart(5, "0").slice(0, 2);

  return (
    <ul className="rd-hours">
      {data.hourly.map((h) => {
        const info = weatherInfo(h.weatherCode);
        const isStart = h.time.slice(11, 13) === startHour;
        return (
          <li key={h.time} className={`rd-hour${isStart ? " is-start" : ""}`}>
            <span className="h-mono">{formatTime12h(h.time.slice(11, 16))}</span>
            <span className="rd-hour-icon" aria-hidden="true">{info.icon}</span>
            <strong>{Math.round(h.temperature)}°F</strong>
            <span className="rd-hour-label">{info.label}</span>
            <span className="rd-hour-extra">
              {h.precipitationProbability != null && <span>{h.precipitationProbability}% rain</span>}
              {h.windSpeed != null && (
                <span>
                  {h.windDirection != null && (
                    <svg
                      viewBox="0 0 24 24"
                      width="11"
                      height="11"
                      aria-hidden="true"
                      style={{ transform: `rotate(${h.windDirection + 180}deg)` }}
                    >
                      <path d="M12 21V5M6 11l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                  {Math.round(h.windSpeed)} mph
                </span>
              )}
            </span>
            {isStart && <i>Start</i>}
          </li>
        );
      })}
    </ul>
  );
}
