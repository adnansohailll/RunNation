import { useEffect, useRef, useState } from "react";
import Modal from "./admin/Modal.jsx";
import "./admin/admin.css";
import { IconImage, IconMapPin, IconSwap, IconX } from "./icons.jsx";
import { authFetch, useAuth } from "./auth/useAuth.js";
import { compressImage, uploadToCloudinary } from "./uploadMedia.js";
import { errorMessage } from "./utils.jsx";
import { CATEGORIES, CONDITIONS, MAX_PHOTOS, categoryFor } from "./exchangeUtils.js";

const fieldsFrom = (listing, defaults) => ({
  title: listing?.title ?? "",
  category: listing?.category ?? "",
  condition: listing?.condition ?? "",
  size: listing?.size ?? "",
  wants: listing?.wants ?? "",
  description: listing?.description ?? "",
  city: listing?.city ?? defaults?.city ?? "",
  state: listing?.state ?? defaults?.state ?? "",
});

/* A row of pick-one buttons (category, condition), as a radio group. */
function Choices({ label, options, value, onChange, accent }) {
  return (
    <div className="x-choices" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const Icon = o.icon;
        const on = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={on}
            className={`x-choice${accent ? ` acc-${o.accent}` : ""}${on ? " active" : ""}`}
            onClick={() => onChange(o.key)}
          >
            {Icon && <Icon />} {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* Dialog to list an item on the Exchange, or edit one (`listing`). New
   photos are uploaded to Cloudinary on save, then the listing is saved with
   their URLs. `defaults` pre-fills the city for a new listing. */
export default function ExchangeForm({ listing, defaults, onClose, onSaved }) {
  const { token } = useAuth();
  const editing = Boolean(listing);
  const [initial] = useState(() => fieldsFrom(listing, defaults));
  const [fields, setFields] = useState(initial);
  /* Each photo is either already uploaded ({ url }) or picked just now ({ file, preview }). */
  const [photos, setPhotos] = useState(() => (listing?.photo_urls ?? []).map((url) => ({ url })));
  const [saving, setSaving] = useState(null); // null | "uploading" | "saving"
  const [error, setError] = useState(null);
  /* The first required field left empty on submit: { name, message } */
  const [missing, setMissing] = useState(null);
  const formRef = useRef(null);
  const fileInputRef = useRef(null);

  /* Free the in-memory previews when the dialog goes away */
  const previewsRef = useRef([]);
  useEffect(() => () => previewsRef.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const set = (name) => (value) => {
    setFields((f) => ({ ...f, [name]: value }));
    if (missing?.name === name && String(value).trim()) setMissing(null);
  };
  const onInput = (name) => (e) => set(name)(e.target.value);

  const dirty =
    JSON.stringify(fields) !== JSON.stringify(initial) ||
    photos.length !== (listing?.photo_urls?.length ?? 0) ||
    photos.some((p) => p.file);

  const addPhotos = (e) => {
    const files = [...e.target.files].filter((f) => f.type.startsWith("image/"));
    e.target.value = "";
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) setError(`You can add up to ${MAX_PHOTOS} photos.`);
    const added = files.slice(0, room).map((file) => {
      const preview = URL.createObjectURL(file);
      previewsRef.current.push(preview);
      return { file, preview };
    });
    setPhotos((ps) => [...ps, ...added]);
    if (added.length && missing?.name === "photos") setMissing(null);
  };

  const removePhoto = (i) => setPhotos((ps) => ps.filter((_, j) => j !== i));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    const required = [
      ["photos", photos.length > 0, "Add at least one photo. Listings with photos get far more offers."],
      ["category", fields.category, "Pick a category."],
      ["title", fields.title.trim(), "Say what you’re swapping."],
      ["condition", fields.condition, "Pick a condition."],
      ["city", fields.city.trim(), "Add your city, so runners nearby can find it."],
    ];
    const gap = required.find(([, filled]) => !filled);
    if (gap) {
      const [name, , message] = gap;
      setMissing({ name, message });
      const field = formRef.current?.querySelector(`[data-field="${name}"]`);
      field?.scrollIntoView({ behavior: "smooth", block: "center" });
      field?.querySelector("input:not([type=file]), button")?.focus({ preventScroll: true });
      return;
    }
    setMissing(null);

    try {
      setSaving("uploading");
      const photoUrls = await Promise.all(
        photos.map(async (p) => p.url ?? uploadToCloudinary(await compressImage(p.file)))
      );
      setSaving("saving");
      const body = JSON.stringify({ ...fields, photo_urls: photoUrls });
      const data = editing
        ? await authFetch(`/api/exchange/listings/${listing.id}`, token, { method: "PUT", body })
        : await authFetch("/api/exchange/listings", token, { method: "POST", body });
      onSaved(data.id);
    } catch (err) {
      setError(errorMessage(err, "Couldn’t save your listing."));
      setSaving(null);
    }
  };

  const fieldClass = (name) => `adm-field${missing?.name === name ? " x-field-missing" : ""}`;
  const fieldError = (name) =>
    missing?.name === name && <p className="x-field-error" role="alert">{missing.message}</p>;

  const cat = fields.category ? categoryFor(fields.category) : null;
  const condition = CONDITIONS.find((c) => c.key === fields.condition);

  return (
    <Modal title={editing ? "Edit your listing" : "List an item to swap"} dirty={dirty && !saving} onClose={onClose}>
      {(requestClose) => (
        <form className="x-form" onSubmit={submit} noValidate ref={formRef}>
          <div className={fieldClass("photos")} data-field="photos">
            <span className="adm-label">Photos <em className="x-optional">{photos.length}/{MAX_PHOTOS} · the first one is the cover</em></span>
            <div className="x-photo-picker">
              {photos.map((p, i) => (
                <div key={p.url ?? p.preview} className="x-photo-thumb">
                  <img src={p.url ?? p.preview} alt={`Photo ${i + 1}`} />
                  {i === 0 && <span className="x-photo-cover">Cover</span>}
                  <button type="button" onClick={() => removePhoto(i)} aria-label={`Remove photo ${i + 1}`} disabled={Boolean(saving)}>
                    <IconX />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <button type="button" className="x-photo-add" onClick={() => fileInputRef.current?.click()} disabled={Boolean(saving)}>
                  <IconImage />
                  <span>Add photos</span>
                </button>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" multiple hidden onChange={addPhotos} />
            {fieldError("photos")}
          </div>

          <div className={fieldClass("category")} data-field="category">
            <span className="adm-label">Category</span>
            <Choices label="Category" options={CATEGORIES} value={fields.category} onChange={set("category")} accent />
            {fieldError("category")}
          </div>

          <div className={fieldClass("title")} data-field="title">
            <label className="adm-label" htmlFor="x-title">What are you swapping?</label>
            <div className="adm-input">
              <input
                id="x-title"
                maxLength={80}
                required
                value={fields.title}
                onChange={onInput("title")}
                placeholder={cat?.titleHint ?? "e.g. Nike Pegasus 40, worn twice"}
              />
            </div>
            {fieldError("title")}
          </div>

          <div className={fieldClass("condition")} data-field="condition">
            <span className="adm-label">Condition</span>
            <Choices label="Condition" options={CONDITIONS} value={fields.condition} onChange={set("condition")} />
            {condition && <p className="adm-hint">{condition.hint}</p>}
            {fieldError("condition")}
          </div>

          <div className="adm-row">
            <div className={fieldClass("city")} data-field="city">
              <label className="adm-label" htmlFor="x-city">City</label>
              <div className="adm-input">
                <IconMapPin />
                <input id="x-city" maxLength={80} required value={fields.city} onChange={onInput("city")} placeholder="e.g. Brooklyn" />
              </div>
              {fieldError("city")}
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="x-state">State <em className="x-optional">optional</em></label>
              <div className="adm-input">
                <input id="x-state" maxLength={80} value={fields.state} onChange={onInput("state")} placeholder="e.g. NY" />
              </div>
            </div>
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="x-wants">What would you like in return? <em className="x-optional">optional</em></label>
            <div className="adm-input">
              <IconSwap />
              <input
                id="x-wants"
                maxLength={200}
                value={fields.wants}
                onChange={onInput("wants")}
                placeholder="e.g. Trail shoes, size 10, or a hydration vest"
              />
            </div>
            <p className="adm-hint">
              {fields.wants.trim()
                ? "Runners can still offer something else."
                : <>Left empty, your listing shows <strong>Open to offers</strong>.</>}
            </p>
          </div>

          <div className="adm-row">
            <div className="adm-field">
              <label className="adm-label" htmlFor="x-size">Size <em className="x-optional">optional</em></label>
              <div className="adm-input">
                <input id="x-size" maxLength={30} value={fields.size} onChange={onInput("size")} placeholder={cat?.sizeHint || "If it has one"} />
              </div>
            </div>
            <div className="adm-field" />
          </div>

          <div className="adm-field">
            <label className="adm-label" htmlFor="x-description">Details <em className="x-optional">optional</em></label>
            <div className="adm-input">
              <textarea
                id="x-description"
                rows={3}
                maxLength={2000}
                value={fields.description}
                onChange={onInput("description")}
                placeholder="Mileage, fit, why you’re letting it go, race transfer rules…"
              />
            </div>
          </div>

          {error && <div className="h-error adm-error" role="alert">{error}</div>}

          <div className="adm-modal-actions">
            <button type="button" className="adm-btn" onClick={requestClose} disabled={Boolean(saving)}>Cancel</button>
            <button type="submit" className="adm-btn is-primary" disabled={Boolean(saving)}>
              {saving === "uploading" ? "Uploading photos…" : saving === "saving" ? "Saving…" : editing ? "Save changes" : "List item"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
