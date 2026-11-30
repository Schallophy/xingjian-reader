# 行间 · Xingjian

> 一个安静、离线、无后端的 Markdown 阅读器。文件只在浏览器里解析，不会上传。

行间是一个单页静态工具：打开本地 `.md` 文件，得到适合长时间阅读的排版、目录、阅读进度和打印视图。没有构建步骤、没有账号、没有服务端。

## 功能

- 拖放或选择本地 `.md` 文件；大小上限 4 MB
- GFM 表格、代码块、引用、图片和链接
- 自动生成目录，支持章节定位和当前章节高亮
- 阅读进度指示、深浅色主题、正文字号调节
- 代码块一键复制
- 打印 / 导出 PDF 的排版样式
- 记住最近阅读、主题和字号（浏览器本地）
- 原始 HTML 默认不执行，降低 Markdown 文件带来的脚本风险

## 使用

双击 `index.html`，把 Markdown 文件拖进窗口，或点击“选择文件”。不需要安装依赖，也不需要启动服务器。

如果想让页面通过 URL 打开同源文档，或浏览器限制 `file://`，可以把这个目录交给任意静态文件服务器托管。`?doc=<同源相对路径>` 会在通过 HTTP 访问时自动载入文档；`?theme=paper|night` 可以直接指定主题。

## 在线版本

<https://schallophy.github.io/xingjian-reader/>

由 GitHub Pages 托管，`main` 分支根目录即发布内容。`.nojekyll` 让 GitHub 直接原样发布静态文件，不经过 Jekyll 处理。

## 隐私

- 文件使用 `FileReader` 在浏览器本地读取，不会上传。
- “最近阅读”的 Markdown 内容、主题和字号会保存在浏览器 `localStorage`；清除站点数据即可移除。
- 页面自身不发起网络请求；但 Markdown 中如果引用了远程图片或外部链接，浏览器仍可能加载/打开它们。

## 浏览器

面向现代 Chrome、Edge、Firefox 和 Safari。依赖 `FileReader`、`URLSearchParams`、`fetch`、CSS Grid 和现代 Unicode 正则；不支持 IE。

## 目录

```text
index.html              页面骨架和初始主题
assets/app.js           文件读取、渲染、目录、主题、字号、进度
assets/styles.css       阅读排版、响应式、打印样式
assets/favicon.svg      站点图标
vendor/markdown-it.min.js  Markdown 解析器（MIT，已本地化）
```

## 开发

没有构建步骤，也没有运行时依赖。修改 `assets/app.js` 或 `assets/styles.css` 后刷新页面即可；`vendor/markdown-it.min.js` 固定为 14.1.0。

阅读器默认使用系统中文字体（宋体 / 苹方等），不打包字体文件。

## 许可

[MIT](LICENSE)。Markdown 解析器 `markdown-it` 同样以 MIT 许可分发，版权与许可全文见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
