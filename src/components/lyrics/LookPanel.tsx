import { PaletteIcon } from "@phosphor-icons/react";
import { Popover } from "radix-ui";
import type { CSSProperties } from "react";
import {
  type Back,
  FONTS,
  type FontId,
  LOOKS,
  type Look,
  type LookId,
  lookStyle,
  type Sing,
  sameLook,
} from "@/lib/looks";
import { type LyricStyle, useUi } from "@/lib/ui";
import { Slide, Tabs } from "../ui";

const STYLES: [LyricStyle, string][] = [
  ["flow", "Flow"],
  ["line", "One line"],
  ["drift", "Drift"],
  ["along", "Sing along"],
];
const BACKS: [Back, string][] = [
  ["glow", "Glow"],
  ["melt", "Melted"],
  ["cover", "Cover"],
  ["black", "Black"],
];
const SINGS: [Sing, string][] = [
  ["fill", "Fill up"],
  ["pop", "Pop"],
  ["glow", "Shine"],
];
const SIDES: [Look["align"], string][] = [
  ["left", "Left"],
  ["center", "Middle"],
];

export function LookPanel({
  look,
  open,
  onOpen,
}: {
  look: Look;
  open: boolean;
  onOpen: (on: boolean) => void;
}) {
  const set = (values: Partial<Look>) => useUi.getState().set({ look: { ...look, ...values } });
  return (
    <Popover.Root open={open} onOpenChange={onOpen}>
      <Popover.Trigger asChild>
        <button type="button" className="notch-key" aria-label="Look of the lyrics">
          <PaletteIcon size={17} weight="light" />
          Look
        </button>
      </Popover.Trigger>
      <Popover.Portal container={document.querySelector<HTMLElement>(".stage")}>
        <Popover.Content
          className="look"
          sideOffset={10}
          collisionPadding={16}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="look-all" role="radiogroup" aria-label="Ready looks">
            {(Object.entries(LOOKS) as [LookId, (typeof LOOKS)[LookId]][]).map(
              ([id, { name, look: ready }]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={sameLook(look, ready)}
                  data-back={ready.back}
                  style={lookStyle(ready) as CSSProperties}
                  onClick={() => set({ ...ready, style: look.style })}
                >
                  <span>{name}</span>
                </button>
              ),
            )}
          </div>
          <div className="look-row">
            <span>Style</span>
            <Tabs
              label="Style"
              value={look.style}
              options={STYLES}
              onChange={(style) => set({ style })}
            />
          </div>
          <div className="look-row">
            <span>Background</span>
            <Tabs
              label="Background"
              value={look.back}
              options={BACKS}
              onChange={(back) => set({ back })}
            />
          </div>
          <div className="look-row">
            <span>Words</span>
            <Tabs
              label="Words"
              value={look.sing}
              options={SINGS}
              onChange={(sing) => set({ sing })}
            />
            <Tabs
              label="Side"
              value={look.align}
              options={SIDES}
              onChange={(align) => set({ align })}
            />
          </div>
          <div className="look-row">
            <span>Size</span>
            <Slide
              label="Size"
              value={look.size - 0.6}
              max={0.9}
              step={0.05}
              live
              say={(v) => `${Math.round((v + 0.6) * 100)} %`}
              onChange={(v) => set({ size: Math.round((v + 0.6) * 20) / 20 })}
            />
            <output>{Math.round(look.size * 100)} %</output>
          </div>
          <div className="look-fonts" role="radiogroup" aria-label="Font">
            {(Object.entries(FONTS) as [FontId, (typeof FONTS)[FontId]][]).map(([id, { name }]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={look.font === id}
                style={lookStyle({ ...look, font: id, size: 1 }) as CSSProperties}
                onClick={() => set({ font: id })}
              >
                {name}
              </button>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
