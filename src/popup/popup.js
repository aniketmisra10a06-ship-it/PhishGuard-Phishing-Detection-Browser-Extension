import { api } from '../lib/browser-api.js';

const $ = (id) => document.getElementById(id);

const LABELS = {
  safe: 'No threats detected',
  trusted: 'Trusted by you',
  suspicious: 'Suspicious page',
  dangerous: 'Dangerous page',
  unsupported: 'Not a web page',
  unknown: 'No data for this tab yet',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text; // textContent only: report data derives from untrusted pages
  return node;
}

function render(report, tab) {
  const verdict = report?.verdict ?? 'unknown';
  $('verdict').className = `verdict ${verdict}`;
  $('verdict-label').textContent = LABELS[verdict] ?? verdict;
  $('verdict-host').textContent = report?.hostname ?? '';

  if (report && verdict !== 'unsupported') {
    $('score-wrap').hidden = false;
    $('score-bar').style.width = `${report.score}%`;
    $('score-text').textContent = `Risk ${report.score}/100`;
  }

  const signals = report?.signals ?? [];
  $('signals-section').hidden = signals.length === 0;
  const list = $('signals');
  list.replaceChildren();
  for (const s of signals) {
    const li = el('li');
    const title = el('div', 't');
    title.append(el('span', `sev ${s.severity}`, s.severity), document.createTextNode(s.title));
    li.append(title, el('div', 'd', s.detail));
    list.append(li);
  }

  const chain = report?.chain ?? [];
  $('chain-section').hidden = chain.length < 2;
  const ol = $('chain');
  ol.replaceChildren();
  for (const hop of chain) ol.append(el('li', '', hop.url));

  if (report?.note) {
    $('note').hidden = false;
    $('note').textContent = report.note;
  }

  const trusted = verdict === 'trusted';
  $('trust').hidden = trusted || verdict === 'unsupported' || !report;
  $('untrust').hidden = !trusted;

  $('trust').onclick = () => act('trust', tab);
  $('untrust').onclick = () => act('untrust', tab);
}

async function act(type, tab) {
  await api.runtime.sendMessage({ type, url: tab.url, tabId: tab.id });
  await load();
}

async function load() {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (!tab) return render(null, null);
  const { report } = await api.runtime.sendMessage({ type: 'getReport', tabId: tab.id });
  render(report, tab);
}

$('open-options').addEventListener('click', (e) => {
  e.preventDefault();
  api.runtime.openOptionsPage();
});

load();
