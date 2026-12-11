import { useEffect, useRef } from "react";
import { IconX } from "../icons.jsx";

/* Dialog frame for the admin forms. Closes on the X, Escape, or a click
   outside — except that with unsaved changes (`dirty`) a click outside does
   nothing, and the others ask first. `children` can be a function, to get
   that same guarded close for a Cancel button. */
export default function Modal({ title, dirty = false, onClose, children }) {
  const dialogRef = useRef(null);

  const requestClose = () => {
    if (!dirty || confirm("Discard your changes?")) onClose();
  };

  /* The listener below is added once, so it reads the latest close handler */
  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  });

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialogRef.current?.focus();
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") requestCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  return (
    <div
      className="adm-backdrop"
      // mousedown, not click: dragging a text selection out of the form and
      // letting go over the backdrop shouldn't count as clicking it
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !dirty) onClose();
      }}
    >
      <div className="adm-modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={dialogRef}>
        <div className="adm-modal-head">
          <h2>{title}</h2>
          <button type="button" className="adm-modal-close" onClick={requestClose} aria-label="Close">
            <IconX />
          </button>
        </div>
        {typeof children === "function" ? children(requestClose) : children}
      </div>
    </div>
  );
}
