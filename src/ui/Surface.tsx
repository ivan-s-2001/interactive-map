import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { tokenContextLayout, type TokenAnchor } from "./tokenContextLayout";
import { X } from "lucide-react";
import { surfaceLayout, type Anchor, type Viewport, type SurfaceKind } from "./surfaceLayout";

function viewport(): Viewport {
  const v = window.visualViewport;
  return {
    x: v?.offsetLeft ?? 0,
    y: v?.offsetTop ?? 0,
    width: v?.width ?? innerWidth,
    height: v?.height ?? innerHeight,
    keyboard: !!v && v.height < innerHeight * 0.75,
    portrait: innerHeight >= innerWidth,
  };
}
export function Surface({
  title,
  children,
  footer,
  onClose,
  anchor,
  editor = false,
  preview = false,
  onSubmit,
  onChange,
  tokenAnchor,
  kind,
  expanded=true,
  headingContent,
  headerActions,
 }: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  anchor?: Anchor | null;
  editor?: boolean;
  preview?: boolean;
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  onChange?: React.FormEventHandler<HTMLFormElement>;
  tokenAnchor?: TokenAnchor | null;
  kind?: SurfaceKind;
  expanded?: boolean;
  headingContent?: ReactNode;
  headerActions?: ReactNode;
 }) {
  const ref = useRef<HTMLElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    id = useId();
  const [view, setView] = useState(viewport),
    [height, setHeight] = useState(0);
  const tokenLayout = tokenAnchor ? tokenContextLayout(view, height, tokenAnchor) : null;
  const surfaceKind=kind??(preview?"preview":editor?"dialog":anchor||tokenAnchor?"popover":"drawer");
  const layout = tokenLayout ?? surfaceLayout(view, height, anchor, preview, editor,surfaceKind,expanded);
 
  useLayoutEffect(() => {
    const update = () => setView(viewport());
    const observer = new ResizeObserver(([e]) =>
      setHeight(e.target.getBoundingClientRect().height),
    );
    observer.observe(ref.current!);
    window.addEventListener("resize", update);
    visualViewport?.addEventListener("resize", update);
    visualViewport?.addEventListener("scroll", update);
    const previous = document.activeElement as HTMLElement | null;
    const element = ref.current;
    heading.current?.focus({ preventScroll: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      visualViewport?.removeEventListener("resize", update);
      visualViewport?.removeEventListener("scroll", update);
      if (
        previous?.isConnected &&
        (document.activeElement === document.body ||
          element?.contains(document.activeElement))
      )
        previous.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    if (!preview) return;
    const root = ref.current?.closest<HTMLElement>(".workspace");
    root?.style.setProperty(
      "--preview-right",
      layout.sheet ? "0px" : `${innerWidth - layout.left}px`,
    );
    root?.style.setProperty(
      "--preview-bottom",
      layout.sheet ? `${innerHeight - layout.top}px` : "0px",
    );
    return () => {
      root?.style.removeProperty("--preview-right");
      root?.style.removeProperty("--preview-bottom");
    };
  }, [preview, layout.left, layout.top, layout.sheet]);
  return (
    <>
    {editor&&!preview&&<div className="surface-scrim" aria-hidden="true" onPointerDown={e=>e.stopPropagation()} onClick={onClose}/>}
    <section
      ref={ref}
      className="ui-surface"
      data-token-context={!!tokenAnchor || undefined}
      data-token-x={tokenAnchor?.x}
      data-token-y={tokenAnchor?.y}
      data-token-radius={tokenAnchor?.radius}
      data-editor={editor || undefined}
      data-preview={preview || undefined}
      data-sheet={layout.sheet}
      data-kind={surfaceKind}
      data-expanded={surfaceKind==="library"?expanded:undefined}
      role="dialog"
      aria-labelledby={id}
      aria-modal={editor&&!preview?true:undefined}
      style={{
        left: layout.left,
        top: layout.top,
        width: layout.width,
        maxHeight: layout.maxHeight,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if (e.key === "Tab" && editor && !preview) {
          const focusable = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], summary, [tabindex]:not([tabindex="-1"])'
          )).filter(el=>el.tabIndex>=0 && el.getClientRects().length>0 && !el.closest('[inert]'));
          const first=focusable[0],last=focusable.at(-1),active=document.activeElement;
          if(!first){e.preventDefault();heading.current?.focus();}
          else if(e.shiftKey && (active===first||active===heading.current||!focusable.includes(active as HTMLElement))){
            e.preventDefault();last?.focus();
          }else if(!e.shiftKey && (active===last||active===heading.current||!focusable.includes(active as HTMLElement))){
            e.preventDefault();first.focus();
          }
        }
      }}
    >
      <header className="surface-header">
        <h2 id={id} ref={heading} tabIndex={-1} className={headingContent?"surface-title-hidden":undefined}>
          {title}
        </h2>
        {headingContent}
        {headerActions}
        <button
          className="button surface-close"
          type="button"
          aria-label="Закрыть"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>
      {onSubmit ? (
        <form onSubmit={onSubmit} onChange={onChange}>
          <div className="surface-body">{children}</div>
          {footer && <footer className="surface-footer">{footer}</footer>}
        </form>
      ) : (
        <><div className="surface-body">{children}</div>{footer&&<footer className="surface-footer">{footer}</footer>}</>
      )}
    </section>
    </>
  );
}
