import './progress.css';

type EvidenceStatus = 'pass' | 'active' | 'pending' | 'blocked' | 'fail';
type CriticStatus = 'pending' | 'revise' | 'competitive' | 'wow';

interface StageRecord {
  kicker: string;
  title: string;
  summary: string;
  percent: number;
}

interface GateRecord {
  label: string;
  status: EvidenceStatus;
  detail: string;
}

interface MetricRecord {
  label: string;
  value: string | number | null;
  unit: string;
  target: string;
  status: EvidenceStatus;
}

interface CriticRecord {
  scope: string;
  round: number;
  status: CriticStatus;
  verdict: string;
  biggestGap: string;
}

interface UpdateRecord {
  at: string;
  title: string;
  detail: string;
}

interface CaptureRecord {
  label: string;
  status: EvidenceStatus;
  note: string;
  href: string | null;
}

interface ProgressRecord {
  project: string;
  updatedAt: string;
  branch: string;
  stage: StageRecord;
  mission: string;
  scope: {
    in: string[];
    out: string[];
  };
  gates: GateRecord[];
  metrics: MetricRecord[];
  critics: CriticRecord[];
  updates: UpdateRecord[];
  captures: CaptureRecord[];
}

const evidenceStatuses: readonly EvidenceStatus[] = [
  'pass',
  'active',
  'pending',
  'blocked',
  'fail',
];

const criticStatuses: readonly CriticStatus[] = [
  'pending',
  'revise',
  'competitive',
  'wow',
];

function required<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (node === null) {
    throw new Error('Progress page is missing required node ' + selector);
  }
  return node;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProgressRecord(value: unknown): value is ProgressRecord {
  if (!isRecord(value) || !isRecord(value.stage) || !isRecord(value.scope)) {
    return false;
  }
  return (
    typeof value.project === 'string' &&
    typeof value.updatedAt === 'string' &&
    typeof value.branch === 'string' &&
    typeof value.stage.title === 'string' &&
    typeof value.stage.percent === 'number' &&
    Array.isArray(value.gates) &&
    Array.isArray(value.metrics) &&
    Array.isArray(value.critics) &&
    Array.isArray(value.updates) &&
    Array.isArray(value.captures) &&
    Array.isArray(value.scope.in) &&
    Array.isArray(value.scope.out)
  );
}

function safeEvidenceStatus(status: EvidenceStatus): EvidenceStatus {
  return evidenceStatuses.includes(status) ? status : 'pending';
}

function safeCriticStatus(status: CriticStatus): CriticStatus {
  return criticStatuses.includes(status) ? status : 'pending';
}

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return timestamp;
  }
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}

function makeTextElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function renderGates(gates: GateRecord[]): void {
  const container = required<HTMLDivElement>('#gate-list');
  const fragment = document.createDocumentFragment();

  for (const gate of gates) {
    const status = safeEvidenceStatus(gate.status);
    const row = document.createElement('article');
    row.className = 'gate';
    row.dataset.status = status;

    const mark = document.createElement('span');
    mark.className = 'gate-mark';
    mark.setAttribute('aria-hidden', 'true');

    const copy = document.createElement('div');
    copy.append(
      makeTextElement('span', 'gate-title', gate.label),
      makeTextElement('span', 'gate-detail', gate.detail),
    );

    const chip = makeTextElement('span', 'status-chip', status);
    chip.dataset.status = status;

    row.append(mark, copy, chip);
    fragment.append(row);
  }

  container.replaceChildren(fragment);
  const passed = gates.filter((gate) => gate.status === 'pass').length;
  required<HTMLSpanElement>('#gate-count').textContent =
    String(passed) + ' / ' + String(gates.length);
}

function renderMetrics(metrics: MetricRecord[]): void {
  const container = required<HTMLDivElement>('#metric-grid');
  const fragment = document.createDocumentFragment();

  for (const metric of metrics) {
    const status = safeEvidenceStatus(metric.status);
    const card = document.createElement('article');
    card.className = 'metric';
    card.dataset.status = status;

    const rawValue =
      metric.value === null || metric.value === ''
        ? 'Awaiting run'
        : String(metric.value) + (metric.unit === '' ? '' : ' ' + metric.unit);

    card.append(
      makeTextElement('span', 'metric-label', metric.label),
      makeTextElement('strong', 'metric-value', rawValue),
      makeTextElement('span', 'metric-target', metric.target),
    );
    fragment.append(card);
  }

  container.replaceChildren(fragment);
}

function renderCritics(critics: CriticRecord[]): void {
  const container = required<HTMLDivElement>('#critic-list');
  const fragment = document.createDocumentFragment();

  for (const critic of critics) {
    const status = safeCriticStatus(critic.status);
    const card = document.createElement('article');
    card.className = 'critic-card';
    card.dataset.status = status;

    const topline = document.createElement('div');
    topline.className = 'critic-topline';
    topline.append(
      makeTextElement('span', 'critic-scope', critic.scope),
      makeTextElement('span', 'critic-round', 'Round ' + String(critic.round)),
    );

    card.append(
      topline,
      makeTextElement('p', 'critic-verdict', critic.verdict),
      makeTextElement('p', 'critic-gap', 'Largest gap — ' + critic.biggestGap),
    );
    fragment.append(card);
  }

  container.replaceChildren(fragment);
}

function renderUpdates(updates: UpdateRecord[]): void {
  const container = required<HTMLOListElement>('#update-list');
  const fragment = document.createDocumentFragment();

  for (const update of updates) {
    const item = document.createElement('li');
    item.className = 'update';

    const time = document.createElement('time');
    time.dateTime = update.at;
    time.textContent = formatTimestamp(update.at);

    const copy = document.createElement('div');
    copy.append(
      makeTextElement('span', 'update-title', update.title),
      makeTextElement('p', 'update-detail', update.detail),
    );
    item.append(time, copy);
    fragment.append(item);
  }

  container.replaceChildren(fragment);
}

function renderCaptures(captures: CaptureRecord[]): void {
  const container = required<HTMLDivElement>('#capture-list');
  const fragment = document.createDocumentFragment();

  for (const capture of captures) {
    const status = safeEvidenceStatus(capture.status);
    const card =
      capture.href === null
        ? document.createElement('article')
        : document.createElement('a');
    card.className = 'capture';
    card.dataset.status = status;

    if (card instanceof HTMLAnchorElement && capture.href !== null) {
      card.href = capture.href;
      card.target = '_blank';
      card.rel = 'noreferrer';
    }

    const copy = document.createElement('div');
    copy.append(
      makeTextElement('span', 'capture-label', capture.label),
      makeTextElement('p', 'capture-note', capture.note),
    );
    card.append(copy, makeTextElement('span', 'capture-status', status));
    fragment.append(card);
  }

  container.replaceChildren(fragment);
}

function renderScope(selector: string, items: string[]): void {
  const list = required<HTMLUListElement>(selector);
  const fragment = document.createDocumentFragment();
  for (const item of items) {
    fragment.append(makeTextElement('li', '', item));
  }
  list.replaceChildren(fragment);
}

function render(record: ProgressRecord): void {
  document.title = record.project + ' — Field Record';
  required<HTMLElement>('#stage-kicker').textContent = record.stage.kicker;
  required<HTMLHeadingElement>('#stage-title').textContent = record.stage.title;
  required<HTMLParagraphElement>('#stage-summary').textContent = record.stage.summary;
  required<HTMLSpanElement>('#branch-label').textContent = record.branch;
  required<HTMLParagraphElement>('#mission-summary').textContent = record.mission;

  const updatedAt = required<HTMLTimeElement>('#updated-at');
  updatedAt.dateTime = record.updatedAt;
  updatedAt.textContent = 'Updated ' + formatTimestamp(record.updatedAt);

  const percent = Math.round(Math.min(100, Math.max(0, record.stage.percent)));
  required<HTMLSpanElement>('#stage-percent').textContent = String(percent) + '%';
  required<HTMLDivElement>('#stage-meter').style.setProperty(
    '--stage-progress',
    String(percent) + '%',
  );

  renderGates(record.gates);
  renderMetrics(record.metrics);
  renderCritics(record.critics);
  renderUpdates(record.updates);
  renderCaptures(record.captures);
  renderScope('#scope-in', record.scope.in);
  renderScope('#scope-out', record.scope.out);
}

const connection = required<HTMLDivElement>('#connection');
const connectionLabel = required<HTMLSpanElement>('#connection-label');
let activeController: AbortController | null = null;

function setConnection(state: 'loading' | 'live' | 'error', label: string): void {
  connection.dataset.state = state;
  connectionLabel.textContent = label;
}

async function refresh(): Promise<void> {
  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;

  if (connection.dataset.state !== 'live') {
    setConnection('loading', 'Reading field notes');
  }

  try {
    const response = await fetch('/progress.json?stamp=' + String(Date.now()), {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error('Progress request returned ' + String(response.status));
    }
    const data: unknown = await response.json();
    if (!isProgressRecord(data)) {
      throw new Error('Progress record does not match the expected shape');
    }
    render(data);
    setConnection('live', 'Live repository record');
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return;
    }
    setConnection('error', 'Record unavailable — retrying');
    console.error(error);
  } finally {
    if (activeController === controller) {
      activeController = null;
    }
  }
}

void refresh();
window.setInterval(() => {
  if (document.visibilityState === 'visible') {
    void refresh();
  }
}, 5000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    void refresh();
  }
});
