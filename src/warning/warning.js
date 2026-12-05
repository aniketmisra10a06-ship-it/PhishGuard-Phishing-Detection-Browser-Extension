import { api } from '../lib/browser-api.js';

const params = new URLSearchParams(location.search);
const blockedUrl = params.get('u') ?? '';
const back = Math.max(1, Number(params.get('back')) || 1);

document.getElementById('url').textContent = blockedUrl;

async function loadReasons() {
  const { report } = await api.runtime.sendMessage({ type: 'getReport' });
  const list = document.getElementById('signals');
  for (const s of report?.signals ?? []) {
    const li = document.createElement('li');
    const t = document.createElement('div');
    t.className = 't';
    t.textContent = s.title;
    const d = document.createElement('div');
    d.className = 'd';
    d.textContent = s.detail;
    li.append(t, d);
    list.append(li);
  }
}

document.getElementById('back').addEventListener('click', () => {
  // The warning replaced the bad page in this tab, so the history entry before it is the safe page.
  if (history.length > back) history.go(-back);
  else location.replace('about:blank');
});

document.getElementById('proceed').addEventListener('click', async () => {
  await api.runtime.sendMessage({
    type: 'proceed',
    url: blockedUrl,
    alwaysTrust: document.getElementById('always').checked,
  });
});

loadReasons();
