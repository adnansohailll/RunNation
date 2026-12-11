import { useCallback, useEffect, useState } from "react";
import { useAuth, authFetch } from "./auth/useAuth.js";

const NOBODY = { in: [], interested: [] };

/* Replace everything held for `months` with `fresh`, keeping other months */
const mergeMonths = (current, months, fresh) => {
  const kept = Object.entries(current).filter(([iso]) => !months.some((m) => iso.startsWith(m)));
  return Object.assign(Object.fromEntries(kept), ...fresh);
};

/* no-store: these are re-requested right after a change, and a cached answer
   would hide it. A month that fails to load just shows as empty. */
const getMonth = (runId, kind, month, headers) =>
  fetch(`/api/runs/${runId}/attendance-${kind}?month=${month}`, { headers, cache: "no-store" })
    .then((res) => (res.ok ? res.json() : {}))
    .catch(() => ({}));

/* Who's coming to a run, and the visitor's own answers, for the given
   "YYYY-MM" months. Dates are "YYYY-MM-DD". */
export function useAttendance(runId, months) {
  const { token, user } = useAuth();
  const [people, setPeople] = useState({}); // date → { in: [], interested: [] }
  const [mine, setMine]     = useState({}); // date → "in" | "interested" | "cant"
  const [loadedFor, setLoadedFor] = useState(null);
  const [saving, setSaving] = useState(null); // the date being saved
  const monthKey = months.join(",");

  const loadPeople = useCallback(async () => {
    const list = monthKey.split(",").filter(Boolean);
    const fresh = await Promise.all(list.map((m) => getMonth(runId, "summary", m)));
    return (current) => mergeMonths(current, list, fresh);
  }, [runId, monthKey]);

  useEffect(() => {
    let cancelled = false;
    loadPeople().then((update) => !cancelled && setPeople(update));
    return () => { cancelled = true; };
  }, [loadPeople]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const list = monthKey.split(",").filter(Boolean);
    const headers = { Authorization: `Bearer ${token}` };
    Promise.all(list.map((m) => getMonth(runId, "status", m, headers))).then((fresh) => {
      if (cancelled) return;
      setMine((current) => mergeMonths(current, list, fresh));
      setLoadedFor(`${token}|${monthKey}`);
    });
    return () => { cancelled = true; };
  }, [runId, monthKey, token]);

  const setMyStatus = (iso, status) => {
    setMine((current) => {
      const next = { ...current };
      if (status) next[iso] = status;
      else delete next[iso];
      return next;
    });
    if (!user) return;
    setPeople((current) => {
      const entry = current[iso] || NOBODY;
      const next = {
        in: entry.in.filter((p) => p.id !== user.id),
        interested: entry.interested.filter((p) => p.id !== user.id),
      };
      if (next[status]) {
        next[status] = [...next[status], { id: user.id, name: user.name }]
          .sort((a, b) => String(a.name).localeCompare(String(b.name)));
      }
      return { ...current, [iso]: next };
    });
  };

  /* Answer for a date; giving the same answer again takes it back. Shows the
     change straight away and undoes it if saving fails. Resolves with the
     saved status (null when taken back), or throws. */
  const answer = async (iso, status) => {
    const previous = mine[iso] ?? null;
    setSaving(iso);
    setMyStatus(iso, previous === status ? null : status);
    try {
      const saved = await authFetch(`/api/runs/${runId}/attendance`, token, {
        method: "POST",
        body: JSON.stringify({ date: iso, status }),
      });
      setMyStatus(iso, saved.status);
      loadPeople().then(setPeople); // catch up with anyone else's answers
      return saved.status;
    } catch (err) {
      setMyStatus(iso, previous);
      throw err;
    } finally {
      setSaving(null);
    }
  };

  return {
    peopleOn: (iso) => people[iso] || NOBODY,
    myStatusOn: (iso) => (token ? mine[iso] ?? null : null),
    // Until the visitor's answers are in, a tap could undo one they can't see
    busy: saving !== null || (Boolean(token) && loadedFor !== `${token}|${monthKey}`),
    answer,
  };
}
