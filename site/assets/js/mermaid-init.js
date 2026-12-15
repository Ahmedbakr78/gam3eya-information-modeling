/* Render the Mermaid diagrams in documentation pages, theme-aware.
   mermaid.min.js is vendored locally (MIT) -- no CDN, works offline. */
(function () {
  'use strict';
  if (!window.mermaid) return;

  function isDark() {
    var t = document.documentElement.dataset.theme || 'auto';
    if (t === 'auto') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return t === 'dark';
  }

  function themeVars(dark) {
    if (dark) {
      return {
        background: '#0a0e13', mainBkg: '#121923', primaryColor: '#123a34',
        primaryTextColor: '#e9eef4', primaryBorderColor: '#2dd4bf',
        lineColor: '#3a4b5c', secondaryColor: '#2a2416', tertiaryColor: '#18212c',
        edgeLabelBackground: '#0f141b', titleColor: '#e9eef4',
        attributeBackgroundColorOdd: '#121923', attributeBackgroundColorEven: '#0f141b',
        nodeBorder: '#2dd4bf', clusterBkg: '#0f141b', clusterBorder: '#1f2a36',
        actorBkg: '#121923', actorBorder: '#2dd4bf', actorTextColor: '#e9eef4',
        signalColor: '#9aa7b6', signalTextColor: '#e9eef4',
        labelBoxBkgColor: '#18212c', labelBoxBorderColor: '#2dd4bf', labelTextColor: '#e9eef4',
        noteBkgColor: '#2a2416', noteTextColor: '#f5e6c4', noteBorderColor: '#f0b429'
      };
    }
    return {
      background: '#f6f5f1', mainBkg: '#ffffff', primaryColor: '#e6f4f1',
      primaryTextColor: '#12161c', primaryBorderColor: '#0e7c6b',
      lineColor: '#b9b2a4', secondaryColor: '#fdf4e3', tertiaryColor: '#f0eee8',
      edgeLabelBackground: '#fbfaf7', titleColor: '#12161c',
      attributeBackgroundColorOdd: '#ffffff', attributeBackgroundColorEven: '#f7f6f2',
      nodeBorder: '#0e7c6b', clusterBkg: '#fbfaf7', clusterBorder: '#e2dfd6',
      actorBkg: '#ffffff', actorBorder: '#0e7c6b', actorTextColor: '#12161c',
      signalColor: '#5e6673', signalTextColor: '#12161c',
      labelBoxBkgColor: '#f0eee8', labelBoxBorderColor: '#0e7c6b', labelTextColor: '#12161c',
      noteBkgColor: '#fdf4e3', noteTextColor: '#4a3a16', noteBorderColor: '#a86a12'
    };
  }

  function prepare() {
    document.querySelectorAll('.prose pre > code.language-mermaid').forEach(function (code) {
      var pre = code.parentElement;
      var div = document.createElement('div');
      div.className = 'mermaid';
      div.dataset.kind = (code.textContent.trim().split(/\s+/)[0] || '');
      div.dataset.src = code.textContent;
      div.textContent = code.textContent;
      pre.replaceWith(div);
    });
  }

  function render() {
    var nodes = Array.from(document.querySelectorAll('.mermaid'));
    if (!nodes.length) return;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'loose',
      theme: 'base',
      fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
      themeVariables: Object.assign(themeVars(isDark()), { fontSize: '15px' }),
      flowchart: { nodeSpacing: 14, rankSpacing: 16, padding: 5, diagramPadding: 5, wrappingWidth: 150, useMaxWidth: true }
    });
    nodes.forEach(function (n) {
      n.removeAttribute('data-processed');
      // textContent, not innerHTML: sources such as <<interface>> must not be parsed as HTML tags.
      n.textContent = n.dataset.src;
    });
    mermaid.run({ nodes: nodes }).catch(function (err) {
      nodes.forEach(function (n) { n.classList.add('mermaid-error'); });
      console.warn('Mermaid could not render a diagram:', err);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    prepare();
    render();
    document.addEventListener('themechange', render);
  });
})();
