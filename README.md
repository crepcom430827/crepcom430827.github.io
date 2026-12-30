# crepcom.ink

[博客首页](https://crepcom.ink/) · [知练刷题](https://crepcom.ink/quiz/)

`source` 分支保存 Hexo 源码，`main` 分支保存 GitHub Pages 发布的静态网页。

## 本地预览

```sh
git clone --branch source --single-branch git@github.com:crepcom430827/crepcom430827.github.io.git blog
cd blog
git submodule update --init themes/butterfly
npm ci
npm run server
```

文章在 `source/_posts/`，首页在 `source/index.md`，主题设置在 `_config.butterfly.yml`。使用 `npm run build` 生成 `public/`。部分文章没有在文件头指定日期，换机后重新生成时请先核对日期和文章链接。

`source/quiz/index.html` 是已公开的刷题页。私人课件、题库管理目录和本地备份不随源码发布。

在 `source` 分支提交后，用 `git push origin source` 备份源码。网页发布单独进行。

## 桌面知识库

- 在 `source/index.md` 编辑首页标题、栏目文案和科研标签，在 `layout/library.ejs` 调整布局。医学课程按文章标签统计，学期取自同名课程目录和「大三上」这类标签。新科目的图标映射在 `scripts/library.js`。
- `source/library/` 存放样式、交互脚本和插画。Butterfly 通过 `_config.butterfly.yml` 加载它们。无需改主题子模块。
- 构建时从文章正文生成 `public/library/search.json`，首次打开搜索时加载。按 `Ctrl + K` 或 `⌘ + K` 搜索，空格分隔多个关键词。最近搜索只保存在当前浏览器，可在搜索面板清空。
- 医学笔记可用 Obsidian 引用块标注重点。支持 `[!note]`、`[!important]`、`[!warning]`、`[!tip]`。

  ```md
  > [!important] 考试重点
  > 在这里写正文。
  ```
