import { useEffect, useRef, type ReactNode, type FormEvent } from "react";
import { X } from "lucide-react";
export function Button({
  children,
  active = false,
  danger = false,
  icon: Icon,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  danger?: boolean;
  icon?: any;
}) {
  return (
    <button
      {...p}
      className={[
        "button",
        active ? "active" : "",
        danger ? "danger" : "",
        p.className ?? "",
      ].join(" ")}
    >
      {Icon && <Icon size={20} aria-hidden />}
      {children}
    </button>
  );
}
export function Panel({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <section className="panel" aria-label={title}>
      <div className="panel-heading">
        <h2>{title}</h2>
        <Button aria-label="Закрыть" onClick={onClose} icon={X} />
      </div>
      {children}
    </section>
  );
}
export function Editor({
  title,
  children,
  onClose,
  onSubmit,
  busy,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = dialog.current;
    if (!root) return;
    const focusable = () => [
      ...root.querySelectorAll<HTMLElement>(
        "button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href]",
      ),
    ];
    focusable()
      .find((e) => e.tagName === "INPUT")
      ?.focus();
    const handle = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = focusable();
      const first = items[0],
        last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    root.addEventListener("keydown", handle);
    return () => {
      root.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, []);
  return (
    <div className="editor-backdrop" onClick={onClose}>
      <section
        ref={dialog}
        className="editor"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-heading">
          <h2>{title}</h2>
          <Button icon={X} onClick={onClose} aria-label="Закрыть" />
        </div>
        <form onSubmit={onSubmit}>
          {children}
          <div className="form-actions">
            <Button type="button" onClick={onClose}>
              Отмена
            </Button>
            <Button className="primary" disabled={busy} type="submit">
              {busy ? "Сохраняем…" : "Готово"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
