import { useState, useRef } from "react";
import { IconImage } from "../icons.jsx";
import Modal from "./Modal.jsx";

/* Each inner array is one row of the form. */
const ROWS = [
  [
    { key: "name", label: "Name", required: true },
    { key: "short_name", label: "Short name" },
  ],
  [{ key: "description", label: "Description", required: true, textarea: true }],
  [
    { key: "city", label: "City", required: true },
    { key: "state", label: "State / province", required: true, placeholder: "NJ, ON" },
    { key: "country", label: "Country", required: true, placeholder: "US, CA, MX" },
  ],
  [
    { key: "contact_email", label: "Contact email", type: "email" },
    { key: "contact_phone", label: "Contact phone", type: "tel" },
  ],
  [{ key: "website", label: "Website", placeholder: "https://…" }],
];
const FIELDS = ROWS.flat();

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

export default function ClubForm({ club, onSave, onClose }) {
  const savedLogo = club?.logo_url ?? "";
  const [form, setForm] = useState(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, club?.[f.key] ?? ""]))
  );
  const [logo, setLogo] = useState(savedLogo);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef(null);

  const dirty = logo !== savedLogo || FIELDS.some((f) => form[f.key] !== (club?.[f.key] ?? ""));

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Logo must be an image file.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError("Logo image must be smaller than 2MB.");
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => setLogo(reader.result);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSave({ ...form, logo_url: logo });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={club ? "Edit club" : "Add club"} dirty={dirty} onClose={onClose}>
      {(requestClose) => (
        <form onSubmit={handleSubmit}>
          <div className="adm-field">
            <span className="adm-label">Logo</span>
            {logo ? (
              <div className="adm-logo">
                <img src={logo} alt="Club logo preview" />
                <button type="button" className="adm-btn" onClick={() => fileInputRef.current?.click()}>Replace</button>
                <button type="button" className="adm-btn is-danger" onClick={() => setLogo("")}>Remove</button>
              </div>
            ) : (
              <button type="button" className="adm-dropzone" onClick={() => fileInputRef.current?.click()}>
                <IconImage /> Upload an image <em>Up to 2 MB</em>
              </button>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleLogoChange} />
          </div>

          {ROWS.map((row) => (
            <div className="adm-row" key={row[0].key}>
              {row.map((f) => {
                const props = {
                  id: `club-${f.key}`,
                  value: form[f.key],
                  onChange: update(f.key),
                  required: f.required,
                  placeholder: f.placeholder,
                };
                return (
                  <div className="adm-field" key={f.key}>
                    <label className="adm-label" htmlFor={props.id}>{f.label}{f.required && " *"}</label>
                    <div className="adm-input">
                      {f.textarea ? <textarea {...props} rows={3} /> : <input type={f.type ?? "text"} {...props} />}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

          {error && <div className="h-error adm-error" role="alert">{error}</div>}

          <div className="adm-modal-actions">
            <button type="button" className="adm-btn" onClick={requestClose}>Cancel</button>
            <button type="submit" className="adm-btn is-primary" disabled={submitting}>
              {submitting ? "Saving…" : "Save club"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
