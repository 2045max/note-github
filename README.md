# GitHub Notes

一键把网页和笔记保存到 GitHub。

## 安装

1. 打开 Chrome → `chrome://extensions/`
2. 右上角开启「开发者模式」
3. 点「加载已解压的扩展程序」→ 选择本目录

## 配置

1. 在 https://github.com/settings/tokens 生成 Token，勾选 `repo` 权限
2. 准备一个 GitHub 仓库（比如 `note-github`）
3. 点扩展图标 → 设置标签：填 Token / 仓库所有者 / 仓库名 / 分支
4. 点「测试连接」确认 → 点「保存设置」

## 使用

点扩展图标，打开「保存」标签：
- **链接**：自动填当前网页 URL，可以清空
- **今日标题**（仅当天首次出现）：可填可不填
- **内容**：可填可不填
- 点「保存」

随便填或全空都能保存。

## 文件组织

```
myrepo/
├── 0428.md
├── huggingface-0429.md   ← 当天首次保存输了"huggingface"
└── 0501.md
```

文件直接放在仓库根目录，每天一个文件，所有保存按顺序追加进去。

## 文件内格式

```markdown
# 0429

### Hugging Face

- [Hugging Face](https://huggingface.co)
> 模型仓库挺有用

### 

今天想做个 Chrome 扩展...

### GitHub Copilot

- [GitHub Copilot](https://github.com/...)
```

每条记录用 `###` 三级标题开头，之间空一行。
