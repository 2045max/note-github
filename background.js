// 扩展安装时显示欢迎信息
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({
      url: 'popup.html'
    });
  }
});

// 监听扩展消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'saveNote') {
    // 处理保存请求
    saveToGitHub(request, sendResponse);
    return true; // 异步处理
  }
});

async function saveToGitHub(request, sendResponse) {
  try {
    const data = await chrome.storage.sync.get([
      'githubToken',
      'repoOwner',
      'repoName',
      'fileName'
    ]);

    if (!data.githubToken) {
      sendResponse({ success: false, error: '未配置 GitHub Token' });
      return;
    }

    const { title, url, tags, note } = request;
    const { githubToken, repoOwner, repoName, fileName } = data;

    // 获取当前文件内容
    const getResponse = await fetch(
      `https://api.github.com/repos/${repoOwner}/${repoName}/contents/${fileName || 'bookmarks.md'}`,
      {
        headers: {
          Authorization: `token ${githubToken}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      }
    );

    let sha = '';
    let content = '# 我的网站收藏\n';

    if (getResponse.ok) {
      const file = await getResponse.json();
      sha = file.sha;
      content = atob(file.content);
    }

    // 构建新条目
    const date = new Date().toISOString().split('T')[0];
    let entry = `\n- [${title}](${url}) - ${date}`;
    if (tags) entry += ` #${tags}`;
    if (note) entry += `\n  > ${note}`;

    const newContent = content + entry;

    // 更新文件
    const updateResponse = await fetch(
      `https://api.github.com/repos/${repoOwner}/${repoName}/contents/${fileName || 'bookmarks.md'}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `token ${githubToken}`,
          'Accept': 'application/vnd.github.v3+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: `Add: ${title}`,
          content: btoa(newContent),
          ...(sha && { sha })
        })
      }
    );

    if (updateResponse.ok) {
      sendResponse({ success: true });
    } else {
      const error = await updateResponse.json();
      sendResponse({ success: false, error: error.message });
    }
  } catch (error) {
    sendResponse({ success: false, error: error.message });
  }
}
