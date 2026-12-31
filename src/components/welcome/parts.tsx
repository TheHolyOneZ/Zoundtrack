import { ArrowLeftIcon, ArrowRightIcon } from "@phosphor-icons/react";
import { type CSSProperties, createContext, Fragment, type ReactNode, useContext } from "react";

export interface Way {
  next: (done?: boolean) => void;
  back: () => void;
  key: string;
}
export const WayTo = createContext<Way>({ next: () => {}, back: () => {}, key: "" });
export const useWay = () => useContext(WayTo);

export function Title({ children, huge }: { children: string; huge?: boolean }) {
  return (
    <h1 className="welcome-title" data-huge={huge || undefined}>
      {children.split(" ").map((word, i) => (
        <Fragment key={i}>
          <span>
            <i style={{ "--n": i } as CSSProperties}>{word}</i>
          </span>{" "}
        </Fragment>
      ))}
    </h1>
  );
}

export function Choice({
  name,
  about,
  on,
  color = "#f4f2f5",
  many,
  off,
  onPick,
  onPeek,
}: {
  name: string;
  about: string;
  on: boolean;
  color?: string;
  many?: boolean;
  off?: boolean;
  onPick: () => void;
  onPeek?: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="welcome-choice"
      role={many ? "checkbox" : "radio"}
      aria-checked={on}
      disabled={off}
      style={{ "--hue": color } as CSSProperties}
      onClick={onPick}
      onPointerEnter={() => onPeek?.(true)}
      onPointerLeave={() => onPeek?.(false)}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && onPeek?.(true)}
      onBlur={() => onPeek?.(false)}
    >
      <i aria-hidden="true" />
      <span>
        <b>{name}</b>
        <small>{about}</small>
      </span>
    </button>
  );
}

export function Go({
  children,
  onClick,
  disabled,
  id,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <button
      type="button"
      id={id}
      className="welcome-go"
      data-go=""
      disabled={disabled}
      onClick={onClick}
    >
      {children}
      <ArrowRightIcon size={17} weight="bold" />
    </button>
  );
}
export function Quiet({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="welcome-quiet" onClick={onClick}>
      {children}
    </button>
  );
}
export function Foot({ children, onBack }: { children?: ReactNode; onBack?: () => void }) {
  const { back } = useWay();
  return (
    <footer className="welcome-foot">
      <button type="button" className="welcome-back" aria-label="Back" onClick={onBack ?? back}>
        <ArrowLeftIcon size={17} />
      </button>
      {children}
    </footer>
  );
}
