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

## 课程与阅读记录

- 在 `layout/chapters.json` 维护科目下的章节顺序。数字匹配文件名开头的讲次，例如 `12` 同时收录 `12.子宫肿瘤（一）` 和 `12.子宫肿瘤（二）`。如需单独排序，填写不带扩展名的完整文件名。未匹配的笔记归入「其他笔记」。
- 课程目录沿用原有标签链接，保留旧的分页地址。分类根据文件名判断，可在文章头部用 `study_type` 指定 `基础医学`、`临床医学` 或 `CBL 病例`。
- 「我的学习」位于 `/study/`。阅读位置、已读状态、收藏和专注模式字号保存在当前浏览器的本网站存储中，不会同步到其他设备。清除网站数据会丢失这些记录。本地预览与线上域名各自独立。
- 记录默认使用相对于 `source/_posts/` 的路径去掉扩展名作为标识。移动或重命名文章时，可在新文件头部填写 `study_id` 并沿用原标识。每篇文章的标识应唯一。
- 从搜索结果或章节链接进入时优先跳到指定位置。正常打开未读笔记会恢复上次位置，滚动到正文末尾自动标记已读。手动标为未读会重置位置并保留收藏。
