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
