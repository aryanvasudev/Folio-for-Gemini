const SVG_NS = 'http://www.w3.org/2000/svg';

export type SpriteIconId =
  | 'check'
  | 'edit'
  | 'trash'
  | 'refresh'
  | 'download'
  | 'copy'
  | 'upload';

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

const SPRITE_PATHS: Record<SpriteIconId, string> = {
  check: 'M3.5 8.5 6.5 11.5 12.5 4.5',
  edit: 'M11.2 2.8a1.4 1.4 0 0 1 2 2L5.5 12.5 2.5 13.5l1-3z',
  trash: 'M3.5 4.5h9M6 4.5V3h4v1.5M5 4.5l.6 8.5h4.8l.6-8.5',
  refresh: 'M12.8 6.5A5 5 0 0 0 3.7 5M3.2 9.5a5 5 0 0 0 9.1 1.5M13 3.5v3h-3M3 12.5v-3h3',
  download: 'M8 2.5v8M5 7.5l3 3 3-3M3 12.5h10',
  copy: 'M5.5 5.5h7v8h-7zM3.5 10.5h-1v-8h7v1',
  upload: 'M8 10.5v-8M5 5.5l3-3 3 3M3 12.5h10',
};

export function createIconSprite(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ui-sprite');
  svg.setAttribute('aria-hidden', 'true');

  for (const [id, d] of Object.entries(SPRITE_PATHS)) {
    const symbol = document.createElementNS(SVG_NS, 'symbol');
    symbol.setAttribute('id', `folio-icon-${id}`);
    symbol.setAttribute('viewBox', '0 0 16 16');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    symbol.appendChild(path);
    svg.appendChild(symbol);
  }
  return svg;
}

export function createBrandIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ui-brand-icon');
  svg.setAttribute('viewBox', '0 0 128 128');
  svg.setAttribute('aria-hidden', 'true');

  const defs = document.createElementNS(SVG_NS, 'defs');
  const grad = document.createElementNS(SVG_NS, 'linearGradient');
  grad.setAttribute('id', 'folio-brand-grad');
  grad.setAttribute('x1', '0.15');
  grad.setAttribute('y1', '0');
  grad.setAttribute('x2', '0.85');
  grad.setAttribute('y2', '1');
  const stop1 = document.createElementNS(SVG_NS, 'stop');
  stop1.setAttribute('offset', '0');
  stop1.setAttribute('stop-color', '#EBC878');
  const stop2 = document.createElementNS(SVG_NS, 'stop');
  stop2.setAttribute('offset', '1');
  stop2.setAttribute('stop-color', '#C29840');
  grad.append(stop1, stop2);
  defs.appendChild(grad);
  svg.appendChild(defs);

  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('x', '4');
  bg.setAttribute('y', '4');
  bg.setAttribute('width', '120');
  bg.setAttribute('height', '120');
  bg.setAttribute('rx', '30');
  bg.setAttribute('fill', '#1F2123');

  const border = document.createElementNS(SVG_NS, 'rect');
  border.setAttribute('x', '4.75');
  border.setAttribute('y', '4.75');
  border.setAttribute('width', '118.5');
  border.setAttribute('height', '118.5');
  border.setAttribute('rx', '29.25');
  border.setAttribute('fill', 'none');
  border.setAttribute('stroke', '#36393D');
  border.setAttribute('stroke-width', '1.5');

  const markGroup = document.createElementNS(SVG_NS, 'g');
  markGroup.setAttribute('transform', 'translate(0 5)');

  const dome = document.createElementNS(SVG_NS, 'path');
  dome.setAttribute('fill', 'url(#folio-brand-grad)');
  dome.setAttribute('d', 'M22 58 A42 42 0 0 1 106 58 Z');
  markGroup.appendChild(dome);

  const bars: ReadonlyArray<[string, string, string, string]> = [
    ['24.77', '65.00', '78.46', '1.0'],
    ['32.70', '78.00', '62.61', '0.78'],
    ['54.89', '91.00', '18.22', '0.56'],
  ];
  for (const [x, y, width, opacity] of bars) {
    const bar = document.createElementNS(SVG_NS, 'rect');
    bar.setAttribute('x', x);
    bar.setAttribute('y', y);
    bar.setAttribute('width', width);
    bar.setAttribute('height', '8');
    bar.setAttribute('rx', '4.0');
    bar.setAttribute('fill', 'url(#folio-brand-grad)');
    bar.setAttribute('opacity', opacity);
    markGroup.appendChild(bar);
  }

  svg.append(bg, border, markGroup);
  return svg;
}

export function createIcon(id: SpriteIconId): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ui-icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#folio-icon-${id}`);
  svg.appendChild(use);
  return svg;
}

function buildSwitchControl(
  id: string,
  checked: boolean,
  ariaLabel?: string,
): { control: HTMLElement; input: HTMLInputElement } {
  const input = el('input', {
    id,
    class: 'ui-switch-input',
    type: 'checkbox',
    role: 'switch',
    checked,
    'aria-label': ariaLabel,
  }) as HTMLInputElement;

  const track = el(
    'span',
    { class: 'ui-switch-track', 'aria-hidden': 'true' },
    el('span', { class: 'ui-switch-knob' }),
  );

  return {
    control: el('span', { class: 'ui-switch-control' }, input, track),
    input,
  };
}

export interface MasterSwitchOptions {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function createMasterSwitch(opts: MasterSwitchOptions): {
  root: HTMLElement;
  setChecked: (checked: boolean) => void;
} {
  const labelText = el('span', { class: 'ui-master-label' }, opts.checked ? 'On' : 'Off');
  const { control, input } = buildSwitchControl(opts.id, opts.checked, 'Toggle Folio for Gemini');

  input.addEventListener('change', () => {
    labelText.textContent = input.checked ? 'On' : 'Off';
    opts.onChange(input.checked);
  });

  const root = el(
    'label',
    {
      class: 'ui-master-switch',
      for: opts.id,
      title: 'Toggle Folio for Gemini (Alt+Shift+F)',
    },
    labelText,
    control,
  );

  return {
    root,
    setChecked: (checked: boolean) => {
      input.checked = checked;
      labelText.textContent = checked ? 'On' : 'Off';
    },
  };
}

export interface SwitchRowOptions {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function createSwitchRow(opts: SwitchRowOptions): HTMLElement {
  const { control, input } = buildSwitchControl(opts.id, opts.checked);
  input.addEventListener('change', () => {
    opts.onChange(input.checked);
  });

  const textWrap = el(
    'span',
    { class: 'ui-row-text' },
    el('span', { class: 'ui-label' }, opts.label),
    opts.hint ? el('span', { class: 'ui-hint' }, opts.hint) : null,
  );

  return el('label', { class: 'ui-row ui-switch-row', for: opts.id }, textWrap, control);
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

function calcFillPercent(value: number, min: number, max: number): string {
  if (max <= min) return '0%';
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return `${pct.toFixed(2)}%`;
}

export function createSliderRow(opts: SliderControlOptions): HTMLElement {
  const readout = el('span', { class: 'ui-readout' }, opts.formatValue(opts.value));
  const label = el('label', { class: 'ui-label', for: opts.id }, opts.label);
  const input = el('input', {
    id: opts.id,
    class: 'ui-range',
    type: 'range',
    min: String(opts.min),
    max: String(opts.max),
    step: String(opts.step),
    value: String(opts.value),
  }) as HTMLInputElement;

  input.style.setProperty('--fill', calcFillPercent(opts.value, opts.min, opts.max));

  const syncVisuals = (next: number) => {
    readout.textContent = opts.formatValue(next);
    input.style.setProperty('--fill', calcFillPercent(next, opts.min, opts.max));
  };

  input.addEventListener('input', () => {
    const next = Number.parseFloat(input.value);
    syncVisuals(next);
    opts.onLiveInput(next);
  });

  input.addEventListener('change', () => {
    const next = Number.parseFloat(input.value);
    syncVisuals(next);
    opts.onCommit(next);
  });

  const rangeWrap = el(
    'div',
    { class: 'ui-range-wrap' },
    el('span', { class: 'ui-range-ticks', 'aria-hidden': 'true' }),
    input,
  );

  return el(
    'div',
    { class: 'ui-slider-row' },
    el('div', { class: 'ui-slider-head' }, label, readout),
    rangeWrap,
  );
}

export interface SelectOption {
  value: string;
  label: string;
  selected?: boolean;
}

export function createSelect(opts: {
  id?: string;
  ariaLabel: string;
  options: SelectOption[];
  onChange: (value: string) => void;
}): { wrap: HTMLElement; select: HTMLSelectElement } {
  const select = el(
    'select',
    { id: opts.id, class: 'ui-select', 'aria-label': opts.ariaLabel },
    ...opts.options.map((o) =>
      el('option', { value: o.value, selected: Boolean(o.selected) }, o.label),
    ),
  ) as HTMLSelectElement;

  select.addEventListener('change', () => {
    opts.onChange(select.value);
  });

  return {
    wrap: el('div', { class: 'ui-select-wrap' }, select),
    select,
  };
}

export function createTextInput(opts: {
  value?: string;
  placeholder?: string;
  ariaLabel: string;
  maxLength?: number;
}): HTMLInputElement {
  return el('input', {
    type: 'text',
    class: 'ui-input',
    value: opts.value ?? '',
    placeholder: opts.placeholder,
    maxlength: opts.maxLength ? String(opts.maxLength) : undefined,
    'aria-label': opts.ariaLabel,
  }) as HTMLInputElement;
}

export function createTextarea(opts: {
  placeholder?: string;
  ariaLabel: string;
}): HTMLTextAreaElement {
  return el('textarea', {
    class: 'ui-textarea',
    placeholder: opts.placeholder,
    'aria-label': opts.ariaLabel,
  }) as HTMLTextAreaElement;
}

export function createColorField(opts: {
  id: string;
  label: string;
  value: string;
  normalize: (raw: string, fallback: string) => string;
  onLiveInput: (hex: string) => void;
  onCommit: (hex: string) => void;
}): HTMLElement {
  const picker = el('input', {
    id: opts.id,
    type: 'color',
    class: 'ui-color-swatch',
    value: opts.value,
    'aria-label': opts.label,
  }) as HTMLInputElement;

  const hexInput = el('input', {
    type: 'text',
    class: 'ui-input ui-hex-input',
    value: opts.value,
    maxlength: '7',
    'aria-label': `${opts.label} hex code`,
  }) as HTMLInputElement;

  picker.addEventListener('input', () => {
    const hex = opts.normalize(picker.value, opts.value);
    hexInput.value = hex;
    opts.onLiveInput(hex);
  });

  picker.addEventListener('change', () => {
    const hex = opts.normalize(picker.value, opts.value);
    hexInput.value = hex;
    opts.onCommit(hex);
  });

  const commitHexInput = () => {
    const hex = opts.normalize(hexInput.value, opts.value);
    hexInput.value = hex;
    picker.value = hex;
    opts.onCommit(hex);
  };

  hexInput.addEventListener('change', commitHexInput);
  hexInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitHexInput();
    }
  });

  return el(
    'div',
    { class: 'ui-color-field' },
    el('label', { class: 'ui-label', for: opts.id }, opts.label),
    el('div', { class: 'ui-color-inputs' }, picker, hexInput),
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'danger' | 'icon';

export function createButton(opts: {
  label: string;
  variant?: ButtonVariant;
  icon?: SpriteIconId;
  full?: boolean;
  title?: string;
  ariaLabel?: string;
  onClick: () => void;
}): HTMLButtonElement {
  const variant = opts.variant ?? 'secondary';
  const classes =
    variant === 'text'
      ? ['ui-btn-text']
      : variant === 'icon'
        ? ['ui-btn-icon']
        : ['ui-btn'];

  if (variant === 'primary') classes.push('ui-btn-primary');
  if (variant === 'danger') classes.push('ui-btn-danger');
  if (opts.full) classes.push('ui-btn-full');

  const btn = el(
    'button',
    {
      type: 'button',
      class: classes.join(' '),
      title: opts.title,
      'aria-label': opts.ariaLabel ?? (variant === 'icon' ? opts.label : undefined),
    },
    opts.icon ? createIcon(opts.icon) : null,
    variant === 'icon' ? null : opts.label,
  ) as HTMLButtonElement;

  btn.addEventListener('click', opts.onClick);
  return btn;
}

export function createFileTrigger(opts: {
  accept: string;
  label: string;
  ariaLabel: string;
  onFile: (file: File) => void;
}): HTMLElement {
  const input = el('input', {
    type: 'file',
    accept: opts.accept,
    class: 'ui-file-input',
    'aria-label': opts.ariaLabel,
  }) as HTMLInputElement;

  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    opts.onFile(file);
    input.value = '';
  });

  return el(
    'label',
    { class: 'ui-file-wrap' },
    input,
    el('span', { class: 'ui-btn' }, createIcon('upload'), opts.label),
  );
}

export function createSegmentedControl<T extends string>(opts: {
  ariaLabel: string;
  items: ReadonlyArray<{ id: T; label: string }>;
  activeId: T;
  onSelect: (id: T) => void;
}): HTMLElement {
  return el(
    'div',
    { class: 'ui-segmented', role: 'group', 'aria-label': opts.ariaLabel },
    ...opts.items.map((item) => {
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'ui-seg-btn',
          'aria-pressed': opts.activeId === item.id ? 'true' : 'false',
        },
        item.label,
      );
      btn.addEventListener('click', () => opts.onSelect(item.id));
      return btn;
    }),
  );
}

export function createSelectableRow(opts: {
  selected: boolean;
  title: string;
  meta?: string;
  swatch?: { bg: string; fg: string };
  pickTitle?: string;
  onSelect: () => void;
  actions?: HTMLElement[];
}): HTMLElement {
  const mark = el(
    'span',
    { class: 'ui-list-mark', 'aria-hidden': 'true' },
    opts.selected ? createIcon('check') : null,
  );

  const swatch = opts.swatch
    ? el(
        'span',
        {
          class: 'ui-list-swatch',
          style: `background:${opts.swatch.bg};color:${opts.swatch.fg}`,
          'aria-hidden': 'true',
        },
        'Aa',
      )
    : null;

  const pickBtn = el(
    'button',
    {
      type: 'button',
      class: 'ui-list-pick',
      title: opts.pickTitle ?? opts.title,
    },
    mark,
    swatch,
    el('span', { class: 'ui-list-name' }, opts.title),
  );
  pickBtn.addEventListener('click', opts.onSelect);

  const right = opts.actions?.length
    ? el('div', { class: 'ui-inline-row' }, ...opts.actions)
    : opts.meta
      ? el('span', { class: 'ui-list-meta' }, opts.meta)
      : null;

  return el(
    'div',
    { class: `ui-list-row${opts.selected ? ' is-selected' : ''}` },
    pickBtn,
    right,
  );
}

export function createGroup(
  title: string,
  rightSlot?: Node | null,
  ...children: Array<Node | null | undefined>
): HTMLElement {
  const head = el(
    'div',
    { class: 'ui-group-head' },
    el('h2', { class: 'ui-group-title' }, title),
    rightSlot ?? null,
  );
  return el('section', { class: 'ui-group' }, head, ...children);
}

export function createEmptyState(text: string): HTMLElement {
  return el('p', { class: 'ui-empty' }, text);
}
