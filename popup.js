let settings = {};
let currentTab = null;
let todayFilename = null;

init();

async function init() {
  settings = await chrome.storage.sync.get(['token', 'owner', 'repo', 'branch']);
  if (!settings.branch) settings.branch = 'main';

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = tab;
  document.getElementById('url').value = tab.url || '';

  document.getElementById('token').value = settings.token || '';
  document.getElementById('owner').value = settings.owner || '';
  document.getElementById('repo').value = settings.repo || '';
  document.getElementById('branch').value = settings.branch;

  document.querySelectorAll('.tab').forEach(t => {
    t.addEventListener('click', () => switchPanel(t.dataset.panel));
  });

  document.getElementById('saveBtn').addEventListener('click', save);
  document.getElementById('saveSettingsBtn').addEventListener('click', saveSettings);
  document.getElementById('testBtn').addEventListener('click', testConnection);

  if (settings.owner && settings.repo) {
    document.getElementById('repoLink').href =
      `https://github.com/${settings.owner}/${settings.repo}`;
  }

  if (settings.token && settings.owner && settings.repo) {
    checkTodayFile();
  }
}

function switchPanel(name) {
  document.querySelectorAll('.tab').forEach(t =>
    t.classList.toggle('active', t.dataset.panel === name)
  );
  document.querySelectorAll('.panel').forEach(p =>
    p.classList.toggle('active', p.id === name)
  );
  if (name === 'history') loadHistory();
}

function getDateParts() {
  const d = new Date();
  return {
    year: d.getFullYear(),
    mm: String(d.getMonth() + 1).padStart(2, '0'),
    dd: String(d.getDate()).padStart(2, '0')
  };
}

function getMMDD() {
  const d = getDateParts();
  return `${d.mm}${d.dd}`;
}

function sanitizeTitle(s) {
  return s.replace(/[\/\\?%*:|"<>]/g, '').replace(/\s+/g, '-').trim();
}

function showMsg(elId, text, type) {
  document.getElementById(elId).innerHTML =
    `<div class="msg ${type}">${text}</div>`;
}

function clearMsg(elId) {
  document.getElementById(elId).innerHTML = '';
}

async function checkTodayFile() {
  const mmdd = getMMDD();
  const url = `https://api.github.com/repos/${settings.owner}/${settings.repo}/contents?ref=${settings.branch}`;

  try {
    const res = await fetch(url, {
      headers: { Authorization: `token ${settings.token}` }
    });
    if (!res.ok) return;
    const files = await res.json();
    if (!Array.isArray(files)) return;

    const re = new RegExp(`^(.+-)?${mmdd}\\.md$`);
    const match = files.find(f => f.type === 'file' && re.test(f.name));
    if (match) {
      todayFilename = match.name;
      document.getElementById('titleField').classList.add('hidden');
      const info = document.getElementById('todayInfo');
      info.textContent = `今日文件: ${match.name}`;
      info.classList.remove('hidden');
    }
  } catch (e) {}
}

function buildEntry(url, pageTitle, content) {
  const heading = `### ${pageTitle || ''}`.trimEnd();
  const parts = [heading];
  const body = [];

  if (url) {
    body.push(`- [${pageTitle || url}](${url})`);
    if (content) {
      body.push(content.split('\n').map(l => `> ${l}`).join('\n'));
    }
  } else if (content) {
    body.push(content);
  }

  if (body.length > 0) {
    parts.push('', body.join('\n'));
  }
  return parts.join('\n');
}

async function save() {
  if (!settings.token || !settings.owner || !settings.repo) {
    showMsg('saveMsg', '请先在「设置」配置 GitHub', 'error');
    return;
  }

  const url = document.getElementById('url').value.trim();
  const userTitle = document.getElementById('title').value.trim();
  const content = document.getElementById('content').value.trim();

  const mmdd = getMMDD();
  let filename;

  if (todayFilename) {
    filename = todayFilename;
  } else if (userTitle) {
    filename = `${sanitizeTitle(userTitle)}-${mmdd}.md`;
  } else {
    filename = `${mmdd}.md`;
  }

  const pageTitle = url
    ? (url === currentTab.url ? (currentTab.title || '') : '')
    : '';
  const entryText = buildEntry(url, pageTitle, content);

  showMsg('saveMsg', '保存中...', 'loading');

  try {
    const apiUrl = `https://api.github.com/repos/${settings.owner}/${settings.repo}/contents/${encodeURIComponent(filename)}?ref=${settings.branch}`;
    const getRes = await fetch(apiUrl, {
      headers: { Authorization: `token ${settings.token}` }
    });

    let sha = null;
    let existing = '';

    if (getRes.ok) {
      const file = await getRes.json();
      sha = file.sha;
      existing = decodeBase64(file.content);
    } else if (getRes.status !== 404) {
      const err = await getRes.json();
      showMsg('saveMsg', `读取失败: ${err.message}`, 'error');
      return;
    }

    let newContent;
    if (existing) {
      newContent = existing.replace(/\s+$/, '') + '\n\n' + entryText + '\n';
    } else {
      newContent = `# ${mmdd}\n\n${entryText}\n`;
    }

    const commitTitle =
      pageTitle || (content ? content.slice(0, 30) : '空记录');

    const putUrl = `https://api.github.com/repos/${settings.owner}/${settings.repo}/contents/${encodeURIComponent(filename)}`;
    const putRes = await fetch(putUrl, {
      method: 'PUT',
      headers: {
        Authorization: `token ${settings.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: `Add: ${commitTitle}`,
        content: encodeBase64(newContent),
        branch: settings.branch,
        ...(sha && { sha })
      })
    });

    if (putRes.ok) {
      showMsg('saveMsg', '已保存', 'success');
      todayFilename = filename;
      document.getElementById('titleField').classList.add('hidden');
      const info = document.getElementById('todayInfo');
      info.textContent = `今日文件: ${filename}`;
      info.classList.remove('hidden');
      document.getElementById('content').value = '';
      document.getElementById('title').value = '';
    } else {
      const err = await putRes.json();
      showMsg('saveMsg', `保存失败: ${err.message}`, 'error');
    }
  } catch (e) {
    showMsg('saveMsg', `错误: ${e.message}`, 'error');
  }
}

async function loadHistory() {
  const list = document.getElementById('historyList');
  list.innerHTML = '';

  if (!settings.token || !settings.owner || !settings.repo) {
    showMsg('historyMsg', '请先配置设置', 'error');
    return;
  }

  showMsg('historyMsg', '加载中...', 'loading');

  try {
    const url = `https://api.github.com/repos/${settings.owner}/${settings.repo}/contents?ref=${settings.branch}`;
    const res = await fetch(url, {
      headers: { Authorization: `token ${settings.token}` }
    });

    if (res.status === 404) {
      showMsg('historyMsg', '还没有记录', 'loading');
      return;
    }
    if (!res.ok) {
      const err = await res.json();
      showMsg('historyMsg', err.message, 'error');
      return;
    }

    const files = await res.json();
    const mds = (Array.isArray(files) ? files : [])
      .filter(f => f.type === 'file' && /^(.+-)?\d{4}\.md$/.test(f.name));

    mds.sort((a, b) => {
      const ad = (a.name.match(/(\d{4})\.md$/) || [])[1] || '';
      const bd = (b.name.match(/(\d{4})\.md$/) || [])[1] || '';
      return bd.localeCompare(ad);
    });

    const top = mds.slice(0, 8);
    if (top.length === 0) {
      showMsg('historyMsg', '还没有记录', 'loading');
      return;
    }

    clearMsg('historyMsg');
    top.forEach(f => {
      const item = document.createElement('div');
      item.className = 'history-item';
      item.textContent = f.name;
      item.addEventListener('click', () => {
        chrome.tabs.create({ url: f.html_url });
      });
      list.appendChild(item);
    });
  } catch (e) {
    showMsg('historyMsg', e.message, 'error');
  }
}

async function saveSettings() {
  const token = document.getElementById('token').value.trim();
  const owner = document.getElementById('owner').value.trim();
  const repo = document.getElementById('repo').value.trim();
  const branch = document.getElementById('branch').value.trim() || 'main';

  await chrome.storage.sync.set({ token, owner, repo, branch });
  settings = { token, owner, repo, branch };
  showMsg('settingsMsg', '已保存', 'success');
}

async function testConnection() {
  const token = document.getElementById('token').value.trim();
  const owner = document.getElementById('owner').value.trim();
  const repo = document.getElementById('repo').value.trim();

  if (!token || !owner || !repo) {
    showMsg('settingsMsg', '请填写所有字段', 'error');
    return;
  }

  showMsg('settingsMsg', '测试中...', 'loading');

  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: { Authorization: `token ${token}` }
    });
    if (res.ok) showMsg('settingsMsg', '连接成功', 'success');
    else if (res.status === 401) showMsg('settingsMsg', 'Token 无效', 'error');
    else if (res.status === 404) showMsg('settingsMsg', '仓库不存在', 'error');
    else showMsg('settingsMsg', `错误 ${res.status}`, 'error');
  } catch (e) {
    showMsg('settingsMsg', e.message, 'error');
  }
}

function encodeBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  bytes.forEach(b => binary += String.fromCharCode(b));
  return btoa(binary);
}

function decodeBase64(b64) {
  const binary = atob(b64.replace(/\n/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
