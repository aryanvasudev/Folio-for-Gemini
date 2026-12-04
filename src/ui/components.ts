export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | boolean | undefined>,
  ...children: Array<Node | string | null | undefined>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === false) continue;
      if (value === true) {
        node.setAttribute(key, '');
      } else {
        node.setAttribute(key, value);
      }
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export interface SliderControlOptions {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  formatValue: (value: number) => string;
  onLiveInput: (value: number) => void;
  onCommit: (value: number) => void;
}

export function createSliderRow(opts: SliderControlOptions): HTMLElement {
  const readout = el('span', { class: 'folio-readout' }, opts.formatValue(opts.value));
  const label = el('label', { class: 'folio-label', for: opts.id }, opts.label);
  const input = el('input', {
    id: opts.id,
    class: 'folio-range',
    type: 'range',
    min: String(opts.min),
    max: String(opts.max),
    step: String(opts.step),
    value: String(opts.value),
  });

  input.addEventListener('input', () => {
    const next = Number.parseFloat(input.value);
    readout.textContent = opts.formatValue(next);
    opts.onLiveInput(next);
  });

  input.addEventListener('change', () => {
    const next = Number.parseFloat(input.value);
    readout.textContent = opts.formatValue(next);
    opts.onCommit(next);
  });

  return el(
    'div',
    { class: 'folio-slider-row' },
    el('div', { class: 'folio-slider-head' }, label, readout),
    input,
  );
}

export interface ToggleControlOptions {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function createToggleRow(opts: ToggleControlOptions): HTMLElement {
  const input = el('input', {
    id: opts.id,
    class: 'folio-check',
    type: 'checkbox',
    checked: opts.checked,
  });

  input.addEventListener('change', () => {
    opts.onChange(input.checked);
  });

  const textWrap = el(
    'span',
    { class: 'folio-toggle-text' },
    el('span', { class: 'folio-label' }, opts.label),
    opts.hint ? el('span', { class: 'folio-toggle-hint' }, opts.hint) : null,
  );

  return el('label', { class: 'folio-toggle-row', for: opts.id }, textWrap, input);
}

export function createSection(
  title: string,
  rightSlot?: Node | string | null,
  ...children: Array<Node | null | undefined>
): HTMLElement {
  const header = el(
    'div',
    { class: 'folio-section-title' },
    el('span', undefined, title),
    rightSlot ?? null,
  );
  return el('section', { class: 'folio-section' }, header, ...children);
}
