(function () {
  'use strict';

  if (!window.markdownit) {
    document.body.innerHTML = '<p class="noscript">Markdown 解析器未加载，请确认 vendor/markdown-it.min.js 存在。</p>';
    return;
  }

  var md = window.markdownit({
    html: false,
    linkify: true,
    breaks: false,
    typographer: false
  });

  var defaultLinkOpen = md.renderer.rules.link_open || function (tokens, idx, options, env, self) {
    return self.renderToken(tokens, idx, options);
  };
  md.renderer.rules.link_open = function (tokens, idx, options, env, self) {
    var href = tokens[idx].attrGet('href') || '';
    if (/^https?:\/\//i.test(href)) {
      tokens[idx].attrSet('target', '_blank');
      tokens[idx].attrSet('rel', 'noopener noreferrer');
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  var STORE_THEME = 'xingjian:theme';
  var STORE_SIZE = 'xingjian:size';
  var STORE_LAST = 'xingjian:last';
  var SIZES = [16, 17, 18, 19, 20, 21];
  var MAX_FILE = 4 * 1024 * 1024;

  var els = {
    article: byId('article'),
    welcome: byId('welcome'),
    workspace: byId('workspace'),
    tocPane: byId('toc-pane'),
    toc: byId('toc'),
    tocToggle: byId('toc-toggle'),
    docName: byId('doc-name'),
    docMeta: byId('doc-meta'),
    openBtn: byId('open-btn'),
    themeBtn: byId('theme-btn'),
    sizeDown: byId('size-down'),
    sizeUp: byId('size-up'),
    printBtn: byId('print-btn'),
    fileInput: byId('file-input'),
    dropZone: byId('drop-zone'),
    dropOverlay: byId('drop-overlay'),
    toast: byId('toast'),
    progressFill: byId('progress-fill'),
    progressLabel: byId('progress-label'),
    resumeBox: byId('resume-box'),
    welcomeFoot: byId('welcome-foot'),
    brandHome: byId('brand-home'),
    brandHomeMobile: byId('brand-home-mobile')
  };

  var state = {
    current: null,
    headings: [],
    tocLinks: new Map(),
    hasDoc: false,
    sizeIndex: 2,
    loading: false
  };

  var toastTimer = 0;
  var scrollRaf = 0;
  var dragDepth = 0;
  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function byId(id) {
    return document.getElementById(id);
  }

  function init() {
    initSize();
    updateThemeButton();
    bindEvents();
    var stored = readLast();
    if (stored) {
      state.current = stored;
    }
    renderResume();

    var queryDoc = new URLSearchParams(location.search).get('doc');
    if (queryDoc) {
      loadRemote(queryDoc, { auto: true });
    }
    updateReadingState();
  }

  function bindEvents() {
    els.openBtn.addEventListener('click', openPicker);
    els.dropZone.addEventListener('click', openPicker);
    els.dropZone.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openPicker();
      }
    });

    els.fileInput.addEventListener('change', function () {
      var file = els.fileInput.files && els.fileInput.files[0];
      els.fileInput.value = '';
      if (file) {
        readFile(file);
      }
    });

    els.themeBtn.addEventListener('click', function () {
      setTheme(currentTheme() === 'night' ? 'paper' : 'night');
    });

    els.sizeDown.addEventListener('click', function () {
      setSize(state.sizeIndex - 1);
    });
    els.sizeUp.addEventListener('click', function () {
      setSize(state.sizeIndex + 1);
    });

    els.printBtn.addEventListener('click', function () {
      if (!state.hasDoc) {
        toast('先打开一篇文档');
        return;
      }
      window.print();
    });

    els.tocToggle.addEventListener('click', function () {
      if (!state.hasDoc) {
        return;
      }
      var open = els.tocPane.classList.toggle('is-open');
      els.tocToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    els.brandHome.addEventListener('click', showWelcome);
    els.brandHomeMobile.addEventListener('click', showWelcome);

    els.toc.addEventListener('click', function (event) {
      var link = event.target.closest('a[data-target]');
      if (!link) {
        return;
      }
      event.preventDefault();
      var target = document.getElementById(link.dataset.target);
      if (target) {
        goToHeading(target, link.dataset.target);
      }
    });

    els.article.addEventListener('click', function (event) {
      var link = event.target.closest('a[href^="#"]');
      if (!link) {
        return;
      }
      var raw = link.getAttribute('href');
      var id = raw.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch (e) {}
      var target = document.getElementById(id);
      if (target) {
        event.preventDefault();
        goToHeading(target, id);
      }
    });

    document.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'o') {
        event.preventDefault();
        openPicker();
      }
      if (event.key === 'Escape') {
        closeMobileToc();
      }
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 900) {
        closeMobileToc();
      }
      onScroll();
    });

    document.addEventListener('dragenter', function (event) {
      if (!hasFiles(event)) {
        return;
      }
      event.preventDefault();
      dragDepth += 1;
      els.dropOverlay.hidden = false;
      els.dropZone.classList.add('is-over');
    });

    document.addEventListener('dragover', function (event) {
      if (hasFiles(event)) {
        event.preventDefault();
      }
    });

    document.addEventListener('dragleave', function (event) {
      if (!hasFiles(event)) {
        return;
      }
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        els.dropOverlay.hidden = true;
        els.dropZone.classList.remove('is-over');
      }
    });

    document.addEventListener('drop', function (event) {
      if (!hasFiles(event)) {
        return;
      }
      event.preventDefault();
      dragDepth = 0;
      els.dropOverlay.hidden = true;
      els.dropZone.classList.remove('is-over');
      var files = event.dataTransfer && event.dataTransfer.files;
      if (files && files.length) {
        readFile(files[0]);
      }
    });
  }

  function hasFiles(event) {
    var types = event.dataTransfer && event.dataTransfer.types;
    if (!types) {
      return false;
    }
    return Array.prototype.indexOf.call(types, 'Files') !== -1;
  }

  function openPicker() {
    els.fileInput.click();
  }

  function readFile(file) {
    var textish = /\.(md|markdown|mdx|txt)$/i.test(file.name) ||
      /^text\//i.test(file.type || '');
    if (!textish) {
      toast('请选择 Markdown 或文本文件');
      return;
    }
    if (file.size > MAX_FILE) {
      toast('文件太大，上限 4 MB');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || '');
      if (!text.trim()) {
        toast('文件是空的');
        return;
      }
      showDoc(text, { name: file.name });
    };
    reader.onerror = function () {
      toast('读取文件失败');
    };
    reader.readAsText(file, 'utf-8');
  }

  function loadRemote(path, options) {
    options = options || {};
    if (state.loading) {
      return;
    }
    if (!/\.(md|markdown|mdx|txt)(\?.*)?$/i.test(path)) {
      toast('只支持 Markdown 或文本文件');
      return;
    }
    state.loading = true;

    fetch(path, { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        return response.text();
      })
      .then(function (text) {
        if (!text.trim()) {
          throw new Error('empty');
        }
        showDoc(text, {
          name: fileName(path),
          sourcePath: path
        });
      })
      .catch(function () {
        toast('打不开这份文档');
        if (options.auto) {
          history.replaceState(null, '', location.pathname);
        }
      })
      .finally(function () {
        state.loading = false;
      });
  }

  function showDoc(markdown, options) {
    options = options || {};
    var text = String(markdown).replace(/^\uFEFF/, '');
    if (!text.trim()) {
      toast('文档是空的');
      return;
    }

    var html = md.render(text);
    els.article.innerHTML = html;

    var headings = assignHeadingIds();
    buildToc(headings);
    wrapTables();
    lazyImages();
    var plain = els.article.textContent.replace(/\s+/g, '');
    addCopyButtons();

    var h1 = headings.filter(function (item) {
      return item.level === 1;
    })[0];
    var title = h1 ? h1.text : stripExt(options.name || '未命名文档');
    var count = plain.length;
    var minutes = Math.max(1, Math.ceil(count / 350));

    state.hasDoc = true;
    state.current = {
      name: options.name || '未命名文档',
      title: title,
      markdown: text,
      sourcePath: options.sourcePath || null,
      at: Date.now()
    };
    saveLast(state.current);

    els.welcome.hidden = true;
    els.article.hidden = false;
    els.workspace.classList.remove('is-welcome');
    document.body.classList.add('has-doc');
    closeMobileToc();

    els.docName.textContent = title;
    els.docName.title = options.name || title;
    els.docMeta.textContent = (options.name || '未命名文档') + '，' +
      formatCount(count) + '，' + minutes + ' 分钟';
    document.title = title + ' · 行间';

    if (options.sourcePath) {
      history.replaceState(null, '', '?doc=' + encodeURIComponent(options.sourcePath));
    } else {
      history.replaceState(null, '', location.pathname);
    }

    jumpToTop();
    els.article.classList.remove('doc-in');
    void els.article.offsetWidth;
    if (!reduceMotion) {
      els.article.classList.add('doc-in');
    }
    updateReadingState();
  }

  function assignHeadingIds() {
    var used = new Set();
    var list = Array.prototype.slice.call(
      els.article.querySelectorAll('h1, h2, h3, h4')
    );
    return list.map(function (el) {
      var text = el.textContent.trim();
      var id = el.id;
      if (id) {
        if (used.has(id)) {
          var n = 2;
          while (used.has(id + '-' + n)) {
            n += 1;
          }
          id = id + '-' + n;
          el.id = id;
        }
      } else {
        id = uniqueSlug(text, used);
        el.id = id;
      }
      used.add(id);
      return {
        el: el,
        id: id,
        text: text,
        level: Number(el.tagName.slice(1))
      };
    });
  }

  function uniqueSlug(text, used) {
    var base = String(text).trim().toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
    if (!base) {
      base = 'section';
    }
    var slug = base;
    var n = 2;
    while (used.has(slug)) {
      slug = base + '-' + n;
      n += 1;
    }
    used.add(slug);
    return slug;
  }

  function buildToc(headings) {
    var list = headings.filter(function (item) {
      return item.level === 2 || item.level === 3;
    });
    if (!list.length) {
      list = headings.filter(function (item) {
        return item.level === 1 || item.level === 2;
      });
    }
    var meaningful = list.filter(function (item) {
      var text = item.text.trim().toLowerCase();
      return text !== '目录' && text !== 'contents' && text !== 'table of contents';
    });
    if (meaningful.length) {
      list = meaningful;
    }

    els.toc.textContent = '';
    state.headings = list;
    state.tocLinks = new Map();

    if (!list.length) {
      els.workspace.classList.add('no-toc');
      els.tocToggle.hidden = true;
      return;
    }

    els.workspace.classList.remove('no-toc');
    els.tocToggle.hidden = false;

    list.forEach(function (item) {
      var link = document.createElement('a');
      link.href = '#' + item.id;
      link.dataset.target = item.id;
      link.className = item.level === 3 ? 'lvl-3' : 'lvl-2';
      link.textContent = item.text;
      els.toc.appendChild(link);
      state.tocLinks.set(item.id, link);
    });
  }

  function wrapTables() {
    Array.prototype.forEach.call(els.article.querySelectorAll('table'), function (table) {
      if (table.parentElement && table.parentElement.classList.contains('table-scroll')) {
        return;
      }
      var wrap = document.createElement('div');
      wrap.className = 'table-scroll';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  function lazyImages() {
    Array.prototype.forEach.call(els.article.querySelectorAll('img'), function (img) {
      img.loading = 'lazy';
    });
  }

  function addCopyButtons() {
    Array.prototype.forEach.call(els.article.querySelectorAll('pre'), function (pre) {
      if (pre.querySelector('.copy-code')) {
        return;
      }
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'copy-code';
      button.textContent = '复制';
      button.setAttribute('aria-label', '复制代码');
      button.addEventListener('click', function () {
        var code = pre.querySelector('code');
        var source = code ? code.innerText : pre.innerText;
        copyText(source).then(function (ok) {
          toast(ok ? '已复制' : '复制失败');
        });
      });
      pre.appendChild(button);
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () {
        return true;
      }).catch(fallbackCopy.bind(null, text));
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {}
    document.body.removeChild(area);
    return ok;
  }

  function goToHeading(target, id) {
    target.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start'
    });
    history.replaceState(null, '', location.pathname + location.search + '#' + id);
    closeMobileToc();
  }

  function showWelcome() {
    state.hasDoc = false;
    els.article.hidden = true;
    els.welcome.hidden = false;
    els.workspace.classList.add('is-welcome');
    document.body.classList.remove('has-doc');
    els.docName.textContent = '未打开文档';
    els.docName.title = '';
    els.docMeta.textContent = '';
    document.title = '行间 · Markdown 阅读器';
    els.tocToggle.hidden = true;
    closeMobileToc();
    renderResume();
    setProgress(0);
    history.replaceState(null, '', location.pathname);
    jumpToTop();
  }

  function renderResume() {
    var last = state.current;
    if (!last) {
      last = readLast();
    }
    els.resumeBox.textContent = '';
    if (!last || typeof last.markdown !== 'string' || !last.markdown.trim()) {
      els.resumeBox.hidden = true;
      els.welcomeFoot.hidden = true;
      return;
    }
    els.resumeBox.hidden = false;
    els.welcomeFoot.hidden = false;

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'resume-card';

    var title = document.createElement('span');
    title.className = 'resume-title';
    title.textContent = '继续阅读《' + (last.title || stripExt(last.name || '未命名')) + '》';

    var meta = document.createElement('span');
    meta.className = 'resume-meta';
    meta.textContent = (last.name || '本地文件') + '，' +
      formatWhen(last.at) + '打开';

    button.appendChild(title);
    button.appendChild(meta);
    button.addEventListener('click', function () {
      showDoc(last.markdown, {
        name: last.name,
        sourcePath: last.sourcePath || null
      });
    });
    els.resumeBox.appendChild(button);
  }

  function saveLast(doc) {
    if (!doc || doc.markdown.length > 1200000) {
      return;
    }
    try {
      localStorage.setItem(STORE_LAST, JSON.stringify(doc));
    } catch (e) {}
  }

  function readLast() {
    try {
      var raw = localStorage.getItem(STORE_LAST);
      if (!raw) {
        return null;
      }
      var data = JSON.parse(raw);
      if (!data || typeof data.markdown !== 'string' || !data.markdown.trim()) {
        return null;
      }
      return data;
    } catch (e) {
      return null;
    }
  }

  function initSize() {
    var saved = NaN;
    try {
      saved = parseInt(localStorage.getItem(STORE_SIZE) || '', 10);
    } catch (e) {}
    var index = SIZES.indexOf(saved);
    if (index < 0) {
      index = 2;
    }
    state.sizeIndex = index;
    applySize();
  }

  function setSize(index) {
    if (index < 0 || index >= SIZES.length || index === state.sizeIndex) {
      return;
    }
    state.sizeIndex = index;
    applySize();
    try {
      localStorage.setItem(STORE_SIZE, String(SIZES[index]));
    } catch (e) {}
  }

  function applySize() {
    var size = SIZES[state.sizeIndex];
    document.documentElement.style.setProperty('--reading-size', size + 'px');
    els.sizeDown.disabled = state.sizeIndex === 0;
    els.sizeUp.disabled = state.sizeIndex === SIZES.length - 1;
  }

  function currentTheme() {
    return document.documentElement.dataset.theme === 'night' ? 'night' : 'paper';
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(STORE_THEME, theme);
    } catch (e) {}
    updateThemeButton();
  }

  function updateThemeButton() {
    var night = currentTheme() === 'night';
    els.themeBtn.title = night ? '切换到浅色模式' : '切换到深色模式';
    els.themeBtn.setAttribute('aria-label', els.themeBtn.title);
  }

  function closeMobileToc() {
    els.tocPane.classList.remove('is-open');
    els.tocToggle.setAttribute('aria-expanded', 'false');
  }

  function onScroll() {
    if (scrollRaf) {
      return;
    }
    scrollRaf = window.requestAnimationFrame(function () {
      scrollRaf = 0;
      updateReadingState();
    });
  }

  function updateReadingState() {
    if (!state.hasDoc) {
      setProgress(0);
      return;
    }
    var root = document.documentElement;
    var max = root.scrollHeight - window.innerHeight;
    var pct = max > 0 ? Math.min(100, Math.max(0, window.scrollY / max * 100)) : 100;
    setProgress(pct);

    var active = null;
    for (var i = 0; i < state.headings.length; i += 1) {
      var rect = state.headings[i].el.getBoundingClientRect();
      if (rect.top <= 120) {
        active = state.headings[i];
      } else {
        break;
      }
    }

    state.tocLinks.forEach(function (link, id) {
      link.classList.toggle('is-active', !!active && active.id === id);
    });

    if (active && window.innerWidth > 900) {
      var activeLink = state.tocLinks.get(active.id);
      if (activeLink) {
        var paneRect = els.tocPane.getBoundingClientRect();
        var linkRect = activeLink.getBoundingClientRect();
        if (linkRect.top < paneRect.top + 18 || linkRect.bottom > paneRect.bottom - 18) {
          els.tocPane.scrollTop += linkRect.top - paneRect.top - 42;
        }
      }
    }
  }

  function setProgress(pct) {
    var value = Math.max(0, Math.min(100, pct));
    els.progressFill.style.height = value + '%';
    els.progressLabel.textContent = Math.round(value) + '%';
    document.documentElement.style.setProperty('--progress', value + '%');
  }

  function jumpToTop() {
    var previous = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    window.requestAnimationFrame(function () {
      document.documentElement.style.scrollBehavior = previous;
    });
  }

  function formatCount(count) {
    if (count >= 10000) {
      return '约 ' + (count / 10000).toFixed(1).replace(/\.0$/, '') + ' 万字';
    }
    return '约 ' + count + ' 字';
  }

  function formatWhen(timestamp) {
    if (!timestamp) {
      return '';
    }
    try {
      return new Date(timestamp).toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }) + ' ';
    } catch (e) {
      return '';
    }
  }

  function stripExt(name) {
    return String(name).replace(/\.(md|markdown|mdx|txt)$/i, '');
  }

  function fileName(path) {
    var clean = String(path).split('?')[0].split('#')[0];
    var name = clean.split('/').pop() || clean;
    try {
      return decodeURIComponent(name);
    } catch (e) {
      return name;
    }
  }

  function toast(message) {
    window.clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 2000);
  }

  init();
})();
