import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { tokenContextLayout, type TokenAnchor } from "./tokenContextLayout";
import { X } from "lucide-react";
import { surfaceLayout, viewportAboveDock, type Anchor, type Viewport, type SurfaceKind } from "./surfaceLayout";

export const SurfaceEditorContext = createContext(false);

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
  className,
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
  className?: string;
 }) {
  const ref = useRef<HTMLElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    id = useId();
  const [rawView, setView] = useState(viewport),
    [height, setHeight] = useState(0),[dockTop,setDockTop]=useState<number|undefined>(undefined);
  const view=viewportAboveDock(rawView,dockTop);
  const tokenLayout = tokenAnchor ? tokenContextLayout(view, height, tokenAnchor) : null;
  const surfaceKind=kind??(preview?"preview":editor?"dialog":anchor||tokenAnchor?"popover":"drawer");
  const modal = !preview && (editor || surfaceKind === "dialog" || surfaceKind === "library");
  const suspended = useContext(SurfaceEditorContext) && !editor;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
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
    opener.current = previous;
    const element = ref.current;
    if (!modal && !suspended) heading.current?.focus({ preventScroll: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      visualViewport?.removeEventListener("resize", update);
      visualViewport?.removeEventListener("scroll", update);
      if (
        !modal && previous?.isConnected &&
        (document.activeElement === document.body ||
          element?.contains(document.activeElement))
      )
        previous.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(()=>{
    if(className!=="object-context")return;
    const dock=ref.current?.closest(".workspace")?.querySelector<HTMLElement>(".workspace-sections,.player-token-picker");
    if(!dock)return;
    const update=()=>setDockTop(getComputedStyle(dock).visibility==="hidden"?undefined:dock.getBoundingClientRect().top);
    update();const observer=new ResizeObserver(update);observer.observe(dock);
    window.addEventListener("resize",update);window.visualViewport?.addEventListener("resize",update);window.visualViewport?.addEventListener("scroll",update);
    return()=>{observer.disconnect();window.removeEventListener("resize",update);window.visualViewport?.removeEventListener("resize",update);window.visualViewport?.removeEventListener("scroll",update);};
  },[className]);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!modal || !dialog) return;
    if (suspended) {
      dialog.close();
      return;
    }
    const target = lastFocus.current?.isConnected ? lastFocus.current : heading.current;
    if (!dialog.open) dialog.showModal();
    target?.focus({preventScroll:true});
    return () => {
      if (dialog.open) dialog.close();
      if (opener.current?.isConnected) opener.current.focus({preventScroll:true});
    };
  }, [modal, suspended]);
  useLayoutEffect(() => {
    if (!preview || suspended) return;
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
  }, [preview, suspended, layout.left, layout.top, layout.sheet]);
  const content = (
    <section
      ref={ref}
      className={["ui-surface",className].filter(Boolean).join(" ")}
      hidden={suspended}
      onFocusCapture={e => {lastFocus.current=e.target as HTMLElement;}}
      data-token-context={!!tokenAnchor || undefined}
      data-token-x={tokenAnchor?.x}
      data-token-y={tokenAnchor?.y}
      data-token-radius={tokenAnchor?.radius}
      data-editor={editor || undefined}
      data-preview={preview || undefined}
      data-sheet={layout.sheet}
      data-kind={surfaceKind}
      data-expanded={surfaceKind==="library"?expanded:undefined}
      role={modal?undefined:"dialog"}
      aria-labelledby={id}
      style={{
        left: layout.left,
        top: layout.top,
        width: layout.width,
        maxHeight: layout.maxHeight,
        height: surfaceKind === "library" ? layout.maxHeight : undefined,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if (e.key === "Tab" && modal) {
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
  );
  return modal ? <dialog ref={dialogRef} className="surface-layer" aria-labelledby={id}
    onCancel={e=>{e.preventDefault();onClose();}}
    onClick={e=>{if(e.target===e.currentTarget)onClose();}}>{content}</dialog> : content;
}
