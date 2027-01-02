/**
 * The pieces a form is built from, shared by the panel at rest and by a task in
 * progress.
 */
import { helpFor } from "./help.js";

let nextId = 0;

/**
 * A labelled control — and the label is a sibling, never a parent.
 *
 * This wrapped the control in a `<label>` at first, which reads well and is
 * wrong for a `<select>`. A label containing a form control forwards clicks to
 * it, so a click that lands *on* the select fires twice: once natively, opening
 * the menu, and once from the label, closing it again. The symptom is a
 * dropdown that only stays open while the mouse button is held down, which is
 * exactly what it looked like.
 *
 * So the label points at the control by `for` instead. Checkboxes keep their
 * wrapping label, where the pattern is idiomatic and the double-click is
 * harmless — a checkbox has no menu to close.
 */
/** What the map had to say about this control, if anything. */
export function noteLine(text: string): HTMLElement {
  const note = document.createElement("p");
  note.className = "field-note";
  note.textContent = text;
  return note;
}

export function field(
  label: string,
  control: HTMLElement,
  hint?: string,
  topic?: string,
  note?: string,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "field";

  // `slider()` hands back a span around its input, so the thing to point at is
  // not always the element passed in.
  const target =
    control instanceof HTMLSelectElement || control instanceof HTMLInputElement
      ? control
      : control.querySelector<HTMLElement>("select, input");
  const name = document.createElement("label");
  name.className = "field-label";
  name.textContent = label;
  if (target !== null) {
    if (target.id === "") target.id = `f${(nextId += 1)}`;
    name.htmlFor = target.id;
  }

  const help = topic === undefined ? null : helpFor(topic);
  if (help === null) {
    wrap.append(name);
  } else {
    // The label and its `?` share a line, so the explanation sits beside the
    // thing it explains rather than under it.
    const row = document.createElement("div");
    row.className = "field-head";
    row.append(name, help);
    wrap.append(row);
  }
  wrap.append(control);
  if (hint !== undefined) {
    const text = document.createElement("span");
    text.className = "field-hint";
    text.textContent = hint;
    wrap.append(text);
  }
  if (note !== undefined) wrap.append(noteLine(note));
  return wrap;
}

export function select(
  options: readonly { value: string; label: string }[],
  value: string,
  onChange: (value: string) => void,
): HTMLSelectElement {
  const element = document.createElement("select");
  for (const option of options) {
    const node = document.createElement("option");
    node.value = option.value;
    node.textContent = option.label;
    element.append(node);
  }
  element.value = value;
  element.addEventListener("change", () => onChange(element.value));
  return element;
}

export const named = (names: readonly string[]): { value: string; label: string }[] =>
  names.map((name) => ({ value: name, label: name }));

export function checkbox(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
  note?: string,
): HTMLElement {
  const wrap = document.createElement("label");
  wrap.className = "check";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = checked;
  box.addEventListener("change", () => onChange(box.checked));
  const text = document.createElement("span");
  text.textContent = label;
  wrap.append(box, text);
  if (note === undefined) return wrap;

  // Wrapped, because the note goes *under* the box and its label rather than
  // beside them — and a label element laying out two lines of its own would put
  // the checkbox in the middle of them.
  const stack = document.createElement("div");
  stack.className = "check-stack";
  stack.append(wrap, noteLine(note));
  return stack;
}

/**
 * A control with a line under it saying what it does.
 *
 * Grey like a field's hint and not amber like a note: a note is what this map
 * had to say, and this is the same on every map. It is a description and not
 * part of the label, so a screen reader says the name first, then this.
 */
export function explained(control: HTMLElement, text: string): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "explained";
  const hint = document.createElement("span");
  hint.className = "field-hint";
  hint.id = `h${(nextId += 1)}`;
  hint.textContent = text;
  control.querySelector("input")?.setAttribute("aria-describedby", hint.id);
  wrap.append(control, hint);
  return wrap;
}

export function slider(
  value: number,
  [low, high, step]: readonly [number, number, number],
  onChange: (value: number) => void,
): HTMLElement {
  const wrap = document.createElement("span");
  wrap.className = "slider";
  const range = document.createElement("input");
  range.type = "range";
  range.min = String(low);
  range.max = String(high);
  range.step = String(step);
  range.value = String(value);
  const readout = document.createElement("output");
  readout.textContent = String(value);
  range.addEventListener("input", () => {
    readout.textContent = range.value;
  });
  // On `change` and not on `input`: a change rebuilds the form, and rebuilding it
  // mid-drag takes the slider out from under the pointer.
  range.addEventListener("change", () => onChange(Number(range.value)));
  wrap.append(range, readout);
  return wrap;
}

/** A labelled number input on one line, clamped to its range on change. */
export function numberField(
  label: string,
  value: number,
  [low, high, step]: readonly [number, number, number],
  description: string,
  onChange: (value: number) => void,
): HTMLElement {
  const wrap = document.createElement("label");
  wrap.className = "centre-field";
  const name = document.createElement("span");
  name.textContent = label;
  const input = document.createElement("input");
  input.type = "number";
  input.min = String(low);
  input.max = String(high);
  input.step = String(step);
  input.value = String(value);
  input.setAttribute("aria-label", description);
  input.addEventListener("change", () => {
    const next = Number(input.value);
    if (Number.isFinite(next)) onChange(Math.min(high, Math.max(low, next)));
  });
  wrap.append(name, input);
  return wrap;
}

export function button(label: string, onClick: () => void): HTMLElement {
  const element = document.createElement("button");
  // A form's default button type is "submit", which reloads the page.
  element.type = "button";
  element.className = "action";
  element.textContent = label;
  element.addEventListener("click", onClick);
  return element;
}

/** The icon list, with the plain mark at the top of it. */
export function iconSelect(
  icons: readonly string[],
  value: string,
  onChange: (value: string) => void,
): HTMLSelectElement {
  return select(
    [{ value: "", label: "none — a plain mark" }, ...named(icons)],
    value,
    onChange,
  );
}

export function chip(text: string, title: string, onClick: () => void): HTMLElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "chip";
  element.title = title;
  element.setAttribute("aria-label", title);
  element.textContent = text;
  element.addEventListener("click", onClick);
  return element;
}

export function remove(title: string, onClick: () => void): HTMLElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "chip mark-remove";
  element.title = title;
  element.setAttribute("aria-label", title);
  element.textContent = "×";
  element.addEventListener("click", onClick);
  return element;
}
