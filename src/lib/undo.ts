import { toast } from "./ui";

interface Step {
  text: string;
  back: () => void;
}
const steps: Step[] = [];

function run(step: Step) {
  const at = steps.indexOf(step);
  if (at < 0) return;
  steps.splice(at, 1);
  step.back();
  toast(`Back again: ${step.text}`);
}

export function done(text: string, short: string, back: () => void): () => void {
  const step = { text: short, back };
  steps.push(step);
  if (steps.length > 40) steps.shift();
  const away = toast(text, { text: "Undo", run: () => run(step) });
  return () => {
    const at = steps.indexOf(step);
    if (at >= 0) steps.splice(at, 1);
    away();
  };
}

export function undo() {
  const last = steps.at(-1);
  if (last) run(last);
  else toast("There is nothing to undo");
}
