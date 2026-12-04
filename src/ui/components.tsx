import { useEffect, useRef, type ReactNode, type FormEvent } from "react";
import type { TokenAnchor } from "./tokenContextLayout";
import {useConfirmation} from "./confirmation";
import { Surface } from "./Surface";
import type {SurfaceKind} from "./surfaceLayout";
export function Button({
  children,
  active,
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
      type={p.type??"button"}
      title={p.title ?? p["aria-label"]}
      aria-pressed={active}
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
  anchor,
  tokenAnchor,
  footer,
  kind,
  expanded,
  headingContent,
  headerActions,
  className,
 }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  anchor?: { x: number; y: number } | null;
  tokenAnchor?: TokenAnchor | null;
  footer?: ReactNode;
  kind?: SurfaceKind;
  expanded?: boolean;
  headingContent?: ReactNode;
  headerActions?: ReactNode;
  className?: string;
 }) {
  return (
    <Surface title={title} className={className} onClose={onClose} anchor={anchor} tokenAnchor={tokenAnchor}
      footer={footer ?? (!anchor && !tokenAnchor && !kind ? <Button className="wide" onClick={onClose}>Готово</Button> : undefined)}
      kind={kind ?? (anchor || tokenAnchor ? "popover" : "dialog")} expanded={expanded} headingContent={headingContent} headerActions={headerActions}>
      {children}
    </Surface>
  );
}

export function Editor({
  title,
  children,
  onClose,
  onSubmit,
  busy,
  preview = false,
  changed = false,
  submitDisabled = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  busy?: boolean;
  preview?: boolean;
  changed?: boolean;
  submitDisabled?: boolean;
}) {
  const dirty = useRef(false);
  const {confirm}=useConfirmation();
  const close = async () => {
    if(busy)return;
    if(!(dirty.current||changed)||await confirm({title:"Отменить изменения?",message:"Несохранённые изменения будут потеряны.",accept:"Не сохранять",danger:true}))onClose();
  };
  useEffect(() => {
    const request = () => close();
    window.addEventListener("near:editor-close", request);
    return () => window.removeEventListener("near:editor-close", request);
  }, [busy, changed, onClose]);
  return (
    <Surface
      title={title}
      onClose={close}
      editor
      preview={preview}
      onSubmit={onSubmit}
      onChange={() => {
        dirty.current = true;
      }}
      footer={
        <>
          <Button type="button" disabled={busy} onClick={close}>
            Отмена
          </Button>
          <Button className="primary" disabled={busy||submitDisabled} type="submit">
            {busy ? "Сохраняем…" : "Готово"}
          </Button>
        </>
      }
    >
      {children}
    </Surface>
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
