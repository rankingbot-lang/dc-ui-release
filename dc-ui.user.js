// ==UserScript==
// @name         디시인사이드 UI 변경
// @namespace    https://gall.dcinside.com
// @version      2.3.0
// @description  디시인사이드 전반적인 UI 변경, 단축키, 개념글 알림, 광고 숨김, 디시 리캡, 차단 닉네임 숨김
// @author       rankingbot
// @license      MIT
// @homepageURL  https://sleazyfork.org/ko/scripts/581303
// @icon         https://nstatic.dcinside.com/dc/w/images/logo_icon.ico
// @match        https://gall.dcinside.com/*/board/lists*
// @match        https://gall.dcinside.com/board/lists*
// @match        https://gall.dcinside.com/*/board/view*
// @match        https://gall.dcinside.com/board/view*
// @match        https://gallog.dcinside.com/*
// @resource     dcui-fontawesome https://cdnjs.cloudflare.com/ajax/libs/font-awesome/4.6.0/fonts/fontawesome-webfont.woff2#sha256=c1732796c9dfafddff16db9660e67a879d723f376b0160cccad730c6c414eed3
// @run-at       document-start
// @grant        GM_openInTab
// @grant        GM_addValueChangeListener
// @grant        window.close
// @grant        GM_getValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_getResourceURL
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      dcimg2.dcinside.co.kr
// @connect      m.dcinside.com
// @connect      search.dcinside.com
// ==/UserScript==

(function () {
  "use strict";

  const SCRIPT_VERSION = "2.3.0";
  const THEME_ENABLED_KEY = "dcui:enabled";
  const LIST_SIZE_PREFERENCE_KEY = "dcui:list-size-preference";
  const ALARM_COLLAPSED_KEY = "dcui:alarm-collapsed";
  const SETTINGS_COLLAPSED_KEY = "dcui:settings-collapsed";
  const GALLERY_COVER_HIDDEN_KEY = "dcui:gallery-cover-hidden";
  const USER_IDENTIFIER_VISIBLE_KEY = "dcui:user-identifier-visible";
  const GUEST_POST_FILTER_KEY = "dcui:hide-guest-posts";
  const MOBILE_IP_PREFIXES = ["39.7", "110.70", "118.235", "175.223", "211.36", "211.234", "211.235",
    "106.101", "106.102", "106.103", "223.32", "223.33", "223.38", "223.39", "223.62", "223.63"];
  const VPN_IP_PREFIXES = ["146.70", "185.156", "193.148", "212.102", "45.83", "138.199", "104.28"];
  const GUEST_WRITER = '.ub-writer:not([data-uid]:not([data-uid=""]))';
  const NETWORK_IPS = [...MOBILE_IP_PREFIXES, ...VPN_IP_PREFIXES].map(ip => `[data-ip="${ip}"]`).join(",");
  const AUTHOR_POST_FILTERS = [
    { id: "dcui-hide-new-account-posts", key: "dcui:hide-new-account-posts", label: "깡계 글 숨기기",
      selector: '.ub-writer .writer_nikcon img:is([src$="/newnik.gif"],[src$="/fix_newnik.gif"],[src*="/newnik.gif?"],[src*="/fix_newnik.gif?"])' },
    { id: "dcui-hide-guest-posts", key: GUEST_POST_FILTER_KEY, label: "유동 글 전체 숨기기",
      selector: `${GUEST_WRITER}[data-ip]:not([data-ip=""])` },
    { id: "dcui-hide-network-posts", key: GUEST_POST_FILTER_KEY, value: "network", label: "통피·VPN 추정 글 숨기기",
      selector: `${GUEST_WRITER}:is(${NETWORK_IPS})` },
  ];
  const CONCEPT_ALARM_ENABLED_KEY = "dcui:concept-alarm-enabled";
  const FEATURED_KEY = "dcui:featured-hidden";
  const SETTINGS_PREFIX = "dcui:gallery-settings:";
  const SETTING_DEFAULTS = {
    [FEATURED_KEY]: false, [GALLERY_COVER_HIDDEN_KEY]: false, [USER_IDENTIFIER_VISIBLE_KEY]: false,
    [CONCEPT_ALARM_ENABLED_KEY]: true, [GUEST_POST_FILTER_KEY]: false, [AUTHOR_POST_FILTERS[0].key]: false,
  };
  const settingsGallery = new URLSearchParams(location.search).get("id");
  const settingsKey = SETTINGS_PREFIX + settingsGallery;

  function globalSetting(key) {
    const value = GM_getValue(key);
    if (value !== undefined) return value;
    return key === FEATURED_KEY
      ? GM_getValue("dcui:featured-realtime-collapsed", false) === true &&
        GM_getValue("dcui:featured-concept-collapsed", false) === true
      : SETTING_DEFAULTS[key];
  }

  function effectiveSetting(key) {
    return GM_getValue(settingsKey, {})[key] ?? globalSetting(key);
  }

  function mountScopedControls(container, controls) {
    const bar = document.createElement('div');
    bar.className = 'dcui-setting-scope';
    bar.innerHTML = '<button type="button">전체 설정</button><button type="button">현재 갤</button>';
    const [all, here] = bar.children;
    const style = document.createElement('style');
    style.textContent = `
      #dcui-sidebar .dcui-setting-scope { display:flex; border-bottom:1px solid var(--dcui-color-border); }
      #dcui-sidebar .dcui-setting-scope button { flex:1; background:transparent; border:0; font:inherit; font-size:12px; min-height:29px; color:var(--dcui-color-muted); cursor:pointer; }
      #dcui-sidebar .dcui-setting-scope button[aria-pressed=true] { font-weight:bold; color:var(--dcui-color-link); box-shadow:inset 0 -2px var(--dcui-color-link); }
      #dcui-sidebar .dcui-scope-row { display:flex; align-items:center; }
      #dcui-sidebar .dcui-scope-row > :first-child { flex:1; min-width:0; }
      html.dcui-enabled #dcui-sidebar .setting_list li.dcui-custom-setting > button.dcui-inherit,
      #dcui-sidebar button.dcui-inherit { width:25px; padding:0; justify-content:center; color:var(--dcui-color-link); font-size:15px; border:0; background:none; cursor:pointer; }
      #dcui-sidebar .dcui-inherit::before { content:'↶'; }
      html.dcui-enabled #dcui-sidebar button.dcui-inherit[hidden] { display:none!important; }
    `;
    document.head.append(style);
    container.before(bar);
    const initial = GM_getValue(settingsKey, {});
    let local = controls.some(c => Object.hasOwn(initial, c.key));
    function render() {
      const overrides = GM_getValue(settingsKey, {});
      all.setAttribute('aria-pressed', String(!local));
      here.setAttribute('aria-pressed', String(local));
      const keys = new Set();
      for (const c of controls) {
        const own = Object.hasOwn(overrides, c.key);
        if (own) keys.add(c.key);
        c.input.checked = (local && own ? overrides[c.key] : globalSetting(c.key)) === (c.value ?? true);
        c.reset.hidden = !(local && own && (c.key !== GUEST_POST_FILTER_KEY || c.input.checked || (!overrides[c.key] && !c.value)));
      }
      here.textContent = keys.size ? '현재 갤 (' + keys.size + ')' : '현재 갤';
    }
    function save(c, reset) {
      const previous = effectiveSetting(c.key);
      const value = c.input.checked ? (c.value ?? true) : false;
      if (local) {
        const entries = GM_getValue(settingsKey, {});
        if (reset || value === globalSetting(c.key)) delete entries[c.key];
        else entries[c.key] = value;
        if (Object.keys(entries).length) GM_setValue(settingsKey, entries);
        else GM_deleteValue(settingsKey);
      } else GM_setValue(c.key, value);
      const next = effectiveSetting(c.key);
      if (next !== previous) c.apply(next);
      render();
    }
    for (const c of controls) {
      c.input.addEventListener('change', () => save(c, false));
      c.reset = document.createElement('button');
      c.reset.type = 'button';
      c.reset.className = 'dcui-inherit';

      c.reset.title = c.label + ' 전체 설정 따르기';
      c.reset.setAttribute('aria-label', c.reset.title);
      c.reset.onclick = () => save(c, true);
      c.row.classList.add('dcui-scope-row');
      c.row.append(c.reset);
    }
    all.onclick = () => { local = false; render(); };
    here.onclick = () => { local = true; render(); };
    render();
    return render;
  }

  const PINNED_SETTINGS_KEY = "dcui:pinned-settings";
  function mountSettingsPins(card, list) {
    const toggle = card.querySelector('.dcui-gallery-settings-toggle');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'dcui-settings-edit';
    edit.textContent = '편집';
    toggle.before(edit);
    const rows = [...list.children].map(row => {
      const label = row.querySelector('label,button')?.textContent.replace(/NEW/gi,'').trim();
      const id = row.querySelector('input,button')?.id || row.id ||
        (label?.includes('머리말') ? 'head-tail' : label?.includes('차단 설정') ? 'user-block' :
          label?.includes('동영상 설정') ? 'video-settings' : '');
      return {row, label, id};
    });
    const editor = document.createElement('div');
    editor.className = 'dcui-pin-editor';
    editor.hidden = true;
    list.before(editor);
    const scope = card.querySelector('.dcui-setting-scope');
    let pins = GM_getValue(PINNED_SETTINGS_KEY, []);
    let draft;
    function order() {
      const pinned = pins.map(id => rows.find(r=>r.id === id)).filter(Boolean);
      const ordered = [...pinned, ...rows.filter(r=>!pinned.includes(r))];
      ordered.forEach(({row},i)=>{
        row.classList.toggle('dcui-pin-end', i === pinned.length-1);
        if (list.children[i] !== row) list.insertBefore(row,list.children[i]);
      });
    }
    function end() {
      editor.hidden = true;
      editor.replaceChildren();
      list.hidden = scope.hidden = false;
      edit.textContent = '편집';
      toggle.textContent = '숨기기';
      edit.focus();
    }
    function paint() {
      for (const button of editor.querySelectorAll('[data-pin]')) {
        const on = draft.includes(button.dataset.pin);
        button.setAttribute('aria-pressed',String(on));
        button.lastChild.textContent = on ? '★' : '☆';
      }
    }
    edit.onclick = () => {
      if (!editor.hidden) {
        pins = draft;
        GM_setValue(PINNED_SETTINGS_KEY,pins);
        order();
        end();
        return;
      }
      SettingsModalView.close();
      draft = [...pins];
      editor.hidden = false;
      list.hidden = scope.hidden = true;
      edit.textContent = '완료';
      toggle.textContent = '취소';
      for (const {id,label,row} of rows) {
        if (!id || !label || row.hidden || row.style.display==='none') continue;
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.pin = id;
        const icon = document.createElement('span');
        icon.setAttribute('aria-hidden','true');
        b.append(label,icon);
        b.onclick = () => {
          draft = draft.includes(id) ? draft.filter(k=>k!==id) : [...draft,id];
          paint();
        };
        editor.append(b);
      }
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.textContent = '고정 모두 해제';
      clear.onclick = () => { draft=[]; paint(); };
      editor.append(clear);
      paint();
    };
    toggle.addEventListener('click', event=>{
      if (editor.hidden) return;
      event.stopImmediatePropagation();
      end();
    },true);
    if (pins.length) order();
    return () => { pins = GM_getValue(PINNED_SETTINGS_KEY, []); order(); };
  }

  function settingsSnapshot() {
    const globals = Object.fromEntries(Object.keys(SETTING_DEFAULTS).map(k => [k,globalSetting(k)]));
    const galleries = Object.fromEntries(GM_listValues().filter(k => k.startsWith(SETTINGS_PREFIX))
      .map(k => [k.slice(SETTINGS_PREFIX.length),GM_getValue(k,{})]));
    return {format:'dcui-settings', version:1, globals, galleries, pins:GM_getValue(PINNED_SETTINGS_KEY,[])};
  }

  function validateSettings(data) {
    const record = obj => obj && typeof obj === 'object' && !Array.isArray(obj);
    const valid = obj => record(obj) && Object.entries(obj).every(([k,v]) =>
      Object.hasOwn(SETTING_DEFAULTS,k) && (typeof v === 'boolean' || (k === GUEST_POST_FILTER_KEY && v === 'network')));
    if (!record(data) || data.format !== 'dcui-settings' || data.version !== 1 ||
        !valid(data.globals) || Object.keys(data.globals).length !== Object.keys(SETTING_DEFAULTS).length ||
        !record(data.galleries) || !Object.entries(data.galleries).every(([id,values]) =>
          /^[a-zA-Z0-9_-]{1,100}$/.test(id) && valid(values)) ||
        !Array.isArray(data.pins) || data.pins.length > 100 || new Set(data.pins).size !== data.pins.length ||
        !data.pins.every(id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id))) {
      throw new Error('지원하지 않는 설정 파일입니다.');
    }
    return data;
  }

  function mountSettingsManager(card, controls, refresh, refreshPins) {
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'dcui-manage-settings';
    open.textContent = '설정 관리';
    card.querySelector('.dcui-gallery-settings-body').append(open);
    open.onclick = () => {
      SettingsModalView.close();
      const dialog = document.createElement('dialog');
      dialog.className = 'dcui-settings-manager';
      dialog.setAttribute('aria-label','DC UI 설정 관리');
      dialog.innerHTML = `<header><strong>DC UI 설정 관리</strong><button data-close>닫기</button></header>
        <p>백업에는 전체 설정, 갤러리별 설정과 갤러리 ID, 상단 고정 순서가 들어갑니다.</p>
        <div class="dcui-manage-actions"><button data-export>백업 저장</button><button data-import>불러오기</button><button data-reset>선택 초기화</button></div>
        <input hidden type="file" accept=".json,application/json">
        <div data-changes></div><p role="status"></p><button hidden data-apply></button>`;
      card.append(dialog);
      const get = selector => dialog.querySelector(selector);
      const status = get('[role=status]');
      const changes = get('[data-changes]');
      const apply = get('[data-apply]');
      const file = get('input');
      get('[data-close]').onclick = () => dialog.close();
      dialog.onclose = () => dialog.remove();
      get('[data-export]').onclick = () => {
        const a = document.createElement('a');
        const blob = new Blob([JSON.stringify(settingsSnapshot(),null,2)],{type:'application/json'});
        a.href = URL.createObjectURL(blob);
        a.download = 'dcui-settings-' + new Date().toISOString().slice(0,10) + '.json';
        a.hidden = true;
        dialog.append(a);
        a.click();
        a.remove();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      };
      let previewId = 0;
      function clear() {
        previewId++;
        changes.replaceChildren();
        status.textContent = '';
        apply.hidden = true;
        apply.onclick = null;
      }
      function preview(imported) {
        clear();
        const current = settingsSnapshot();
        const updates = [];
        const describe = (key,value) => key === GUEST_POST_FILTER_KEY
          ? (value === 'network' ? '통피·VPN' : value ? '전체 숨김' : '모두 표시')
          : value ? '켜짐' : '꺼짐';
        function add(key, label, oldValue, value) {
          if (JSON.stringify(oldValue) === JSON.stringify(value)) return;
          const row = document.createElement('label');
          const input = document.createElement('input');
          input.type = 'checkbox';
          input.checked = !!imported;
          input.onchange = count;
          row.append(input, label);
          changes.append(row);
          updates.push({input,key,value});
        }
        const target = imported?.globals ?? SETTING_DEFAULTS;
        for (const [key,value] of Object.entries(target)) {
          const name = key === GUEST_POST_FILTER_KEY ? '유동 글' : controls.find(c=>c.key===key).label;
          const old = current.globals[key];
          add(key,name+' · '+describe(key,old)+' → '+describe(key,value),old,value);
        }
        const nextPins = imported?.pins ?? [];
        add(PINNED_SETTINGS_KEY,'상단 고정 · '+current.pins.length+'개 → '+nextPins.length+'개',current.pins,nextPins);
        const galleries = imported?.galleries ?? Object.fromEntries(Object.keys(current.galleries).map(id=>[id,{}]));
        for (const [id,values] of Object.entries(galleries)) {
          const old = Object.hasOwn(current.galleries,id) ? current.galleries[id] : {};
          add(SETTINGS_PREFIX+id,'갤러리 '+id+' · '+Object.keys(old).length+'개 → '+Object.keys(values).length+'개',old,values);
        }
        function count() {
          const n = updates.filter(u=>u.input.checked).length;
          status.textContent = updates.length ? n+'개 선택' : '변경할 설정이 없습니다.';
          apply.disabled = !n;
        }
        count();
        apply.hidden = !updates.length;
        apply.textContent = imported ? '선택한 설정 불러오기' : '선택한 설정 초기화';
        apply.onclick = () => {
          const before = new Map(controls.map(c=>[c.key,effectiveSetting(c.key)]));
          const selected = updates.filter(u=>u.input.checked);
          for (const {key,value} of selected) {
            if (key.startsWith(SETTINGS_PREFIX) && !Object.keys(value).length) GM_deleteValue(key);
            else GM_setValue(key,value);
          }
          for (const [key,old] of before) {
            const value = effectiveSetting(key);
            if (old !== value) controls.find(c=>c.key===key).apply(value);
          }
          refresh();
          refreshPins();
          clear();
          status.textContent = selected.length+'개 변경했습니다.';
        };
      }
      get('[data-reset]').onclick = () => preview(null);
      get('[data-import]').onclick = () => { clear(); file.value=''; file.click(); };
      file.onchange = async () => {
        clear();
        const id = previewId;
        const source = file.files[0];
        if (!source) return;
        try {
          if (source.size > 2_000_000) throw new Error();
          const text = await source.text();
          if (id === previewId && dialog.open) preview(validateSettings(JSON.parse(text)));
        } catch {
          if (id !== previewId || !dialog.open) return;
          clear();
          status.textContent = 'DC UI 설정 백업 파일을 확인해 주세요.';
        }
      };
      dialog.showModal();
    };
  }

  const NATIVE_ALARM_INSTALL_KEY = "dcui:native-alarm-install";
  const FAVORITE_SHORTCUT_CACHE_KEY = "dcui:favorite-shortcuts-cache";
  const FAVORITE_SHORTCUT_CACHE_READY_KEY = "dcui:favorite-shortcuts-cache-ready";
  const UI_CONFIG = Object.freeze({
    listSize: Object.freeze({
      defaultValue: "30",
      allowedValues: Object.freeze(["30", "50", "100"]),
    }),
  });
  const VALID_LIST_SIZES = new Set(UI_CONFIG.listSize.allowedValues);
  const PAGE_RE = /^\/(?:(mini|mgallery|person)\/)?board\/(lists|view)\/?$/;

  let configuredListSize = "";
  const ListSizeConfig = Object.freeze({
    normalize(value) {
      const normalized = String(value ?? "");
      return VALID_LIST_SIZES.has(normalized) ? normalized : "";
    },

    get() {
      if (configuredListSize) return configuredListSize;
      const savedSize = this.normalize(GM_getValue(LIST_SIZE_PREFERENCE_KEY, ""));
      configuredListSize = savedSize || UI_CONFIG.listSize.defaultValue;
      if (!savedSize) GM_setValue(LIST_SIZE_PREFERENCE_KEY, Number(configuredListSize));
      return configuredListSize;
    },

    set(value) {
      const normalized = this.normalize(value);
      if (!normalized) return this.get();
      configuredListSize = normalized;
      GM_setValue(LIST_SIZE_PREFERENCE_KEY, Number(normalized));
      syncConfiguredListLinks();
      return configuredListSize;
    },

    apply(url) {
      url.searchParams.set("list_num", this.get());
      return url;
    },
  });

  function galleryBoardHref(rawHref, baseHref = location.href) {
    try {
      const url = new URL(rawHref, baseHref);
      const shortcut = url.pathname.match(/^\/(?:(mini|mgallery|person)\/)?([^/]+)\/?$/);
      if (url.origin === location.origin && shortcut) {
        const prefix = shortcut[1] ? `/${shortcut[1]}` : "";
        url.pathname = `${prefix}/board/lists/`;
        url.search = `?id=${encodeURIComponent(shortcut[2])}`;
      }
      if (url.origin !== location.origin || !/\/(?:(?:mini|mgallery|person)\/)?board\/(?:lists|view)\/?$/.test(url.pathname)) {
        return url.href;
      }
      return ListSizeConfig.apply(url).href;
    } catch (_error) {
      return String(rawHref || "");
    }
  }

  function syncConfiguredListLinks() {
    const selectors = [
      "#dcui-gallery-strip a[href]",
      "#dcui-sidebar .dcui-favorite-shortcut a[href]",
      "#dcui-sidebar [data-role='sideConcept'][href]",
      ".dcui-board-nav a[href]:not(.dcui-native-tab)",
    ];
    document.querySelectorAll(selectors.join(",")).forEach((link) => {
      const normalizedHref = galleryBoardHref(link.href);
      if (normalizedHref !== link.href) link.href = normalizedHref;
    });
    const nativeListUrl = document.getElementById("list_url");
    if (nativeListUrl && "value" in nativeListUrl) {
      const normalizedValue = galleryBoardHref(nativeListUrl.value);
      if (normalizedValue && normalizedValue !== nativeListUrl.value) nativeListUrl.value = normalizedValue;
    }
  }

  const BoardNavigationController = Object.freeze({
    rawHrefFromControl(control) {
      if (control instanceof HTMLAnchorElement) return control.getAttribute("href") || "";
      const onclick = control?.getAttribute?.("onclick") || "";
      return onclick.match(/\bgoList\s*\(\s*(['"])(.*?)\1/)?.[2] || "";
    },

    navigate(event) {
      if (!document.documentElement.classList.contains("dcui-enabled")) return;
      if (event.type === "click" && event.button !== 0) return;
      if (event.type === "auxclick" && event.button !== 1) return;

      const control = event.target.closest?.("a[href], button[onclick*='goList']");
      if (!control || control.closest("#dcui-theme-toggle")) return;
      const rawHref = this.rawHrefFromControl(control);
      if (!rawHref || /^javascript:/i.test(rawHref) || rawHref.startsWith("#")) return;

      let originalUrl;
      try {
        originalUrl = new URL(rawHref, location.href);
      } catch (_error) {
        return;
      }
      if (originalUrl.origin !== location.origin || !PAGE_RE.test(originalUrl.pathname)) return;
      const normalizedHref = galleryBoardHref(originalUrl.href);
      if (normalizedHref === originalUrl.href) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      const openInNewTab = event.type === "auxclick"
        || event.ctrlKey || event.metaKey || event.shiftKey
        || control.getAttribute("target") === "_blank";
      if (openInNewTab) window.open(normalizedHref, "_blank", "noopener");
      else location.assign(normalizedHref);
    },

    mount() {
      if (!initialThemeEnabled || window.__dcuiListNavigationBound) return;
      window.__dcuiListNavigationBound = true;
      document.addEventListener("click", (event) => this.navigate(event), true);
      document.addEventListener("auxclick", (event) => this.navigate(event), true);
    },
  });

  const PageContext = Object.freeze({
    fromLocation(currentLocation = location) {
      const match = currentLocation.pathname.match(PAGE_RE);
      if (!match) return null;

      const galleryType = match[1] === "mgallery" ? "minor" : (match[1] || "major");
      const galleryId = new URL(currentLocation.href).searchParams.get("id") || "unknown";
      const isRealtimeBest = galleryType === "major" && galleryId === "dcbest";
      const boardBasePath = currentLocation.pathname.replace(/(?:lists|view)\/?$/, "");
      const listUrl = new URL(`${boardBasePath}lists/`, currentLocation.origin);
      listUrl.searchParams.set("id", galleryId);
      ListSizeConfig.apply(listUrl);
      const conceptUrl = new URL(listUrl);
      conceptUrl.searchParams.set("exception_mode", "recommend");
      const noticeUrl = new URL(listUrl);
      noticeUrl.searchParams.set("exception_mode", "notice");
      const writeUrl = new URL(`${boardBasePath}write/`, currentLocation.origin);
      writeUrl.searchParams.set("id", galleryId);

      return Object.freeze({
        pageType: match[2] === "view" ? "view" : "list",
        galleryType,
        galleryId,
        galleryKey: `${galleryType}:${galleryId}`,
        isRealtimeBest,
        urls: Object.freeze({
          galleryHome: currentLocation.origin,
          list: listUrl.href,
          concept: conceptUrl.href,
          notice: noticeUrl.href,
          write: writeUrl.href,
        }),
      });
    },
  });

  if (location.origin === "https://gallog.dcinside.com") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", mountGallogRecap, { once: true });
    } else {
      mountGallogRecap();
    }
    return;
  }

  const pageContext = PageContext.fromLocation();

  if (!pageContext) return;
  const initialThemeEnabled = GM_getValue(THEME_ENABLED_KEY, true) !== false;
  if (window.__dcuiInitialized) return;
  window.__dcuiInitialized = true;
  initializeNativeAlarmInstall();
  BoardNavigationController.mount();

  const earlyShield = initialThemeEnabled ? document.createElement("style") : null;
  let earlyShieldObserver = null;
  if (earlyShield) {
    earlyShield.id = "dcui-early-shield";
    earlyShield.textContent = "html.dcui-booting body{visibility:hidden!important}";
    const installEarlyShield = () => {
      if (!document.documentElement || earlyShield.isConnected) return false;
      document.documentElement.classList.add("dcui-booting");
      document.documentElement.appendChild(earlyShield);
      return true;
    };
    if (!installEarlyShield() && typeof MutationObserver === "function") {
      earlyShieldObserver = new MutationObserver(() => {
        if (!installEarlyShield()) return;
        earlyShieldObserver.disconnect();
        earlyShieldObserver = null;
      });
      earlyShieldObserver.observe(document, { childList: true, subtree: true });
    }
  }

  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  const AUTOMATED_REQUEST_PAUSED_KEY = "dcui:automated-request-paused";
  const AUTOMATED_REQUEST_LAST_AT_KEY = "dcui:automated-request-last-at";
  const AUTOMATED_REQUEST_NAVIGATION_AT_KEY = "dcui:navigation-last-at";
  const AUTOMATED_REQUEST_LOCK_NAME = "dcui:automated-request";
  let automatedRequestLifecycle = new AbortController();

  class EmptyAutomatedResponseError extends Error {
    constructor() {
      super("디시 자동 요청에서 빈 응답을 받았습니다.");
      this.name = "EmptyAutomatedResponseError";
    }
  }

  const AutomatedRequestCoordinator = Object.freeze({
    minGapMs: 5000,

    isPaused() {
      return GM_getValue(AUTOMATED_REQUEST_PAUSED_KEY, false) === true;
    },

    pauseOnEmpty() {
      GM_setValue(AUTOMATED_REQUEST_PAUSED_KEY, true);
    },

    resume() {
      GM_setValue(AUTOMATED_REQUEST_PAUSED_KEY, false);
      this.resetLifecycle();
    },

    noteNavigation() {
      GM_setValue(AUTOMATED_REQUEST_NAVIGATION_AT_KEY, Date.now());
    },

    lastNavigationAt() {
      return Number(GM_getValue(AUTOMATED_REQUEST_NAVIGATION_AT_KEY, 0)) || 0;
    },

    stopLifecycle() {
      automatedRequestLifecycle.abort();
    },

    resetLifecycle() {
      if (!automatedRequestLifecycle.signal.aborted) return;
      automatedRequestLifecycle = new AbortController();
    },

    signal() {
      return automatedRequestLifecycle.signal;
    },

    abortError() {
      return new DOMException("디시 자동 요청이 중지되었습니다.", "AbortError");
    },

    requireNonEmpty(value) {
      const text = String(value || "");
      if (text.trim()) return text;
      this.pauseOnEmpty();
      throw new EmptyAutomatedResponseError();
    },

    wait(delay, signal) {
      if (!(delay > 0)) return Promise.resolve();
      return new Promise((resolveWait, rejectWait) => {
        if (signal.aborted) {
          rejectWait(this.abortError());
          return;
        }
        const timer = window.setTimeout(() => {
          signal.removeEventListener("abort", abort);
          resolveWait();
        }, delay);
        const abort = () => {
          window.clearTimeout(timer);
          rejectWait(this.abortError());
        };
        signal.addEventListener("abort", abort, { once: true });
      });
    },

    async run(task, { force = false, shouldRun = null, navigationGapMs = this.minGapMs,
      automatedGapMs = this.minGapMs } = {}) {
      const signal = this.signal();
      const execute = async () => {
        if (signal.aborted) throw this.abortError();
        if (this.isPaused() && !force) throw new EmptyAutomatedResponseError();
        if (typeof shouldRun === "function" && !await shouldRun()) return undefined;
        const lastAt = Number(GM_getValue(AUTOMATED_REQUEST_LAST_AT_KEY, 0)) || 0;
        const now = Date.now();
        const automatedGap = Math.max(0, automatedGapMs - (now - lastAt));
        const navigationGap = Math.max(0, Number(navigationGapMs) - (now - this.lastNavigationAt()));
        await this.wait(Math.max(automatedGap, navigationGap), signal);
        if (signal.aborted) throw this.abortError();
        if (this.isPaused() && !force) throw new EmptyAutomatedResponseError();
        GM_setValue(AUTOMATED_REQUEST_LAST_AT_KEY, Date.now());
        return task(signal);
      };

      if (navigator.locks?.request) {
        return navigator.locks.request(
          AUTOMATED_REQUEST_LOCK_NAME,
          { mode: "exclusive", signal },
          execute,
        );
      }
      return execute();
    },
  });

  function initializeNativeAlarmInstall() {
    if (GM_getValue(NATIVE_ALARM_INSTALL_KEY, null) !== null) return;
    // Older releases have no install marker. Any existing userscript data means
    // an upgrade: never infer a new installation from the missing marker alone.
    const fresh = typeof GM_listValues === "function" && GM_listValues().length === 0;
    GM_setValue(NATIVE_ALARM_INSTALL_KEY, fresh ? "pending" : "preserved");
  }

  const NativeAlarmInstall = Object.freeze({
    async apply() {
      if (GM_getValue(NATIVE_ALARM_INSTALL_KEY, "preserved") !== "pending") return;
      const panel = document.getElementById("alarmConf");
      const rtbest = panel?.querySelector('.setting_onoff > button[data-id="rtbest"]');
      if (!rtbest) return;
      const preserveUserChoice = () => {
        if (GM_getValue(NATIVE_ALARM_INSTALL_KEY, "") === "pending") {
          GM_setValue(NATIVE_ALARM_INSTALL_KEY, "preserved");
        }
      };
      panel.addEventListener("click", preserveUserChoice, true);
      try {
        await AutomatedRequestCoordinator.run(async (signal) => {
          // Recheck after the shared request lock and delay, including other tabs.
          if (GM_getValue(NATIVE_ALARM_INSTALL_KEY, "") !== "pending" || !rtbest.isConnected) return;
          if (!rtbest.classList.contains("on")) {
            GM_setValue(NATIVE_ALARM_INSTALL_KEY, "already-off");
            return;
          }
          const page = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
          if (typeof page.jQuery?.ajax !== "function" || typeof page.get_cookie !== "function") return;
          const controls = [...panel.querySelectorAll(".setting_onoff > button")];
          const conf = Object.fromEntries(controls.map(node => [node.dataset.id, Number(node.classList.contains("on"))]));
          if (!["popup", "reply", "reReply", "pum"].every(key => key in conf)) return;
          conf.rtbest = 0;
          const data = { ci_t: page.get_cookie("ci_c"), conf };
          if (!data.ci_t) return;
          const cell = typeof page.rtb_get === "function" ? page.rtb_get("rtb_cell") : null;
          if (cell) {
            data.rtb_cell = cell;
            data.rtb_gt = page._GALLERY_TYPE_ || "";
          }
          // Persist before sending: an interrupted/failed save must not be
          // retried on every reload or overwrite a later manual preference.
          GM_setValue(NATIVE_ALARM_INSTALL_KEY, "saving");
          const buttons = [...panel.querySelectorAll("button")].map(node => ({ node, disabled: node.disabled }));
          buttons.forEach(({ node }) => { node.disabled = true; });
          try {
            await new Promise((resolveSave, rejectSave) => {
              const request = page.jQuery.ajax({
                url: "//gall.dcinside.com/ajax/alarm_ajax/conf_update?jsoncallback=?",
                type: "GET", cache: false, dataType: "json", data, timeout: 15000,
                success: (result) => {
                  try {
                    AutomatedRequestCoordinator.requireNonEmpty(result);
                    if (result !== "0000") throw new Error("실베 알림 설정 저장 실패");
                    resolveSave();
                  } catch (error) { rejectSave(error); }
                },
                error: (xhr, status) => {
                  try {
                    if (xhr.status > 0) AutomatedRequestCoordinator.requireNonEmpty(xhr.responseText);
                    throw new Error(`실베 알림 설정 저장 실패: ${status}`);
                  } catch (error) { rejectSave(error); }
                },
              });
              const abort = () => request.abort();
              signal.addEventListener("abort", abort, { once: true });
              request.always(() => signal.removeEventListener("abort", abort));
            });
            GM_setValue(NATIVE_ALARM_INSTALL_KEY, "saved");
            rtbest.classList.remove("on");
            const label = rtbest.querySelector(".blind");
            if (label) label.textContent = "off";
            if ("rtb_conf_prev" in page) page.rtb_conf_prev = 0;
          } catch (error) {
            GM_setValue(NATIVE_ALARM_INSTALL_KEY, "failed");
            throw error;
          } finally {
            buttons.forEach(({ node, disabled }) => { node.disabled = disabled; });
          }
        });
      } catch (error) {
        if (error.name !== "AbortError") console.warn("[DC UI] 실베 알림 초기 저장을 완료하지 못했습니다. 내 알림 > 설정에서 확인해 주세요.", error);
      } finally {
        panel.removeEventListener("click", preserveUserChoice, true);
      }
    },
  });

  const AdBlocker = Object.freeze({
    adNodeSelector: [
      "#ad-layer",
      "#ad-pop-layer",
      "#ad-layer-closer",
      "#ad-pop-layer-closer",
      ".banner_box:has(> script[src*='addc.dcinside.com/NetInsight/'])",
      ".banner_box:has(> a[href*='addc.dcinside.com'][href*='/click/dcinside/pc/list@top_'])",
      "script[src*='addc.dcinside.com/NetInsight/']",
      ".banner_box > a[href*='addc.dcinside.com'][href*='/click/dcinside/pc/list@top_']",
      ".con_banner.writing_banbox",
      ".stickyunit",
      "#gfp_sf_align > #ad-element",
      "#gfp_sf_align > .native_image_wrap",
      ".cm_ad[data-ad-node]",
      ".cm_ad.creative_ready",
      ".cm_ad[data-ad-node] > .link_ad",
      ".cm_ad[data-ad-node] > .icon_ad",
      ".view_ad_wrap > .power_link",
      ".cmt_list > li.power_link.cmt_power_link",
      ".kakao_ad_area",
      ".ad_bottom_list",
      ".google-auto-placed",
      "ins.adsbygoogle",
      "[id^='criteo-']",
      "[id^='google_ads_']",
      "[id^='div-gpt-ad']",
      "iframe[id^='ad_frame']",
      "iframe[src*='ad.xc.netinsight.co.kr']",
      "iframe[src*='ad.adnmore.co.kr']",
      "iframe[src*='doubleclick.net']",
      "iframe[src*='googlesyndication.com']",
      "script[src*='ad.xc.netinsight.co.kr']",
      "script[src*='static.criteo.net']",
      "script[src*='c.xc.netinsight.co.kr']",
      "script[src*='pagead2.googlesyndication.com']",
      "script[src*='t1.kakaocdn.net/kas/']",
      "script[src*='ssl.pstatic.net/tveta/']",
      "link[href*='ssl.pstatic.net/tveta/']",
      "script[src*='ad.adnmore.co.kr']",
    ].join(","),

    protectedContentSelector: [
      ".view_content_wrap",
      ".writing_view_box",
      ".write_div",
      ".gallview_contents",
      ".view_comment",
      ".cmt_wrap",
      ".dcui-comments",
      "table.gall_list",
    ].join(","),

    knownContainerSelector: [
      "#ad-layer",
      "#ad-layer-closer",
      ".banner_box:has(> script[src*='addc.dcinside.com/NetInsight/'])",
      ".banner_box:has(> a[href*='addc.dcinside.com'][href*='/click/dcinside/pc/list@top_'])",
      ".con_banner.writing_banbox",
      ".stickyunit",
      ".cm_ad[data-ad-node]",
      ".cm_ad.creative_ready",
      ".ad_bottom_list",
    ].join(","),

    containerFor(node) {
      const known = node.closest?.(this.knownContainerSelector);
      if (known) {
        const containsProtectedContent = known.matches(this.protectedContentSelector)
          || Boolean(known.querySelector(this.protectedContentSelector));
        if (containsProtectedContent && known !== node) return node;
        return known;
      }
      const criteo = node.matches?.("[id^='criteo-']") ? node : node.closest?.("[id^='criteo-']");
      if (criteo) return criteo;
      // 광고 스크립트가 들어온 시점에는 본문 컨테이너가 아직 비어 있을 수 있다.
      // 부모의 현재 내용만 보고 광고 래퍼로 승격하면 이후 채워질 본문까지 삭제하므로
      // 명시적으로 일치한 광고 노드 자체만 제거한다.
      return node;
    },

    removeFrom(root) {
      if (!(root instanceof Element || root instanceof Document || root instanceof DocumentFragment)) return;
      const matches = [];
      if (root instanceof Element && root.matches(this.adNodeSelector)) matches.push(root);
      root.querySelectorAll?.(this.adNodeSelector).forEach((node) => matches.push(node));
      for (const node of [...new Set(matches)]) {
        if (!node.isConnected) continue;
        const target = this.containerFor(node);
        if (!target) continue;
        const containsProtectedContent = target.matches?.(this.protectedContentSelector)
          || Boolean(target.querySelector?.(this.protectedContentSelector));
        if (containsProtectedContent) continue;
        target.remove();
      }
    },

    mount() {
      if (!initialThemeEnabled || window.__dcuiAdBlockerMounted) return;
      window.__dcuiAdBlockerMounted = true;
      this.removeFrom(document);
      if (typeof MutationObserver !== "function") return;
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          record.addedNodes.forEach((node) => this.removeFrom(node));
        }
      });
      observer.observe(document, { childList: true, subtree: true });
      window.__dcuiAdBlockerObserver = observer;
    },
  });

  AdBlocker.mount();

  const DcAdapter = Object.freeze({
    query(selector, root = document) {
      return root.querySelector(selector);
    },

    queryAll(selector, root = document) {
      return Array.from(root.querySelectorAll(selector));
    },

    issueAnchor(root = document) {
      return this.query(".gall_issuebox .issue_gallinfo, #issue_setting, .gall_issuebox .issue_setting", root);
    },

    siteRoot(root = document) {
      return this.query("#top", root);
    },

    contentWrap(root = document) {
      return this.query("#top > .wrap_inner", root);
    },

    container(root = document) {
      return this.query("#container", root);
    },

    leftContent(root = document) {
      return this.query("#container > .left_content, #container > section:first-of-type", root);
    },

    rightContent(root = document) {
      return this.query("#container > .right_content", root);
    },

    searchWrap(root = document) {
      return this.query("#search_wrap", root);
    },

    galleryTitle(root = document) {
      return this.query(".page_head h2 a", root);
    },

    loginLink(root = document) {
      return this.query(".dcheader .btn_top_loginout", root);
    },

    logo(root = document) {
      return this.query(".dcheader .dclogo, .dcheader .dc_logo", root);
    },

    loginBox(root = document) {
      return this.query("#login_box", root);
    },

    nativeAlarmLink(root = document) {
      return this.queryAll("#login_box .user_option a", root)
        .find((link) => cleanText(link.textContent).includes("알림")) || null;
    },

    nativeAlarmPanel(root = document) {
      return this.query("#alarmList", root);
    },

    ownGallogUrl(root = document) {
      const profileBase = (rawHref) => {
        try {
          const url = new URL(rawHref);
          if (url.hostname !== "gallog.dcinside.com") return "";
          const profileId = url.pathname.split("/").filter(Boolean)[0] || "";
          if (!/^[a-zA-Z0-9_-]+$/.test(profileId)) return "";
          return `https://gallog.dcinside.com/${profileId}`;
        } catch (_error) {
          return "";
        }
      };
      const directProfileBase = this.queryAll("#login_box a[href*='gallog.dcinside.com/']", root)
        .map((link) => profileBase(link.href))
        .find(Boolean) || "";
      if (directProfileBase) return directProfileBase;

      const gallogTrigger = this.query("#login_box .writer_nikcon", root);
      const triggerSource = gallogTrigger?.getAttribute("onclick") || gallogTrigger?.getAttribute("title") || "";
      const matchedId = triggerSource.match(/gallog\.dcinside\.com\/([a-zA-Z0-9_-]+)/)?.[1];
      return matchedId ? `https://gallog.dcinside.com/${matchedId}` : "https://gallog.dcinside.com/";
    },

    listRoot(root = document) {
      return this.query(".gall_listwrap", root);
    },

    listTable(root = document) {
      return this.query("table.gall_list", root);
    },

    postRows(root = document) {
      return this.queryAll("tr.ub-content[data-no]", root);
    },

    articleRoot(root = document) {
      return this.query(".view_content_wrap", root);
    },

    articleHeader(root = document) {
      return this.query(".gallview_head", root);
    },

    articleBody(root = document) {
      return this.query(".gallview_contents", root);
    },

    commentRoot(root = document) {
      return this.query("#focus_cmt.view_comment, .view_comment:not(.image_comment), .view_comment", root);
    },
  });

  const AnchoredPopupController = Object.freeze({
    openingClass(popupClass) {
      return popupClass === "dcui-relation-popup"
        ? "dcui-relation-popup-opening"
        : "";
    },

    armOpening(popupClass) {
      const className = this.openingClass(popupClass);
      if (!className) return;
      document.documentElement.classList.add(className);
      if (document.documentElement.__dcuiPopupOpeningTimer) {
        window.clearTimeout(document.documentElement.__dcuiPopupOpeningTimer);
      }
      document.documentElement.__dcuiPopupOpeningTimer = window.setTimeout(() => {
        document.documentElement.classList.remove(className);
        document.documentElement.__dcuiPopupOpeningTimer = 0;
      }, 10000);
    },

    clearOpening(popupClass) {
      const className = this.openingClass(popupClass);
      if (className) document.documentElement.classList.remove(className);
      if (document.documentElement.__dcuiPopupOpeningTimer) {
        window.clearTimeout(document.documentElement.__dcuiPopupOpeningTimer);
        document.documentElement.__dcuiPopupOpeningTimer = 0;
      }
    },

    isShown(popup) {
      if (!popup?.isConnected) return false;
      const style = getComputedStyle(popup);
      return style.display !== "none"
        && style.visibility !== "hidden"
        && Number(style.opacity) !== 0;
    },

    isVisiblyOpen(popup) {
      if (!this.isShown(popup)) return false;
      const rect = popup.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    },

    rememberOrigin(popup) {
      if (popup.__dcuiAnchoredPopupOrigin) return;
      popup.__dcuiAnchoredPopupOrigin = {
        parent: popup.parentNode,
        nextSibling: popup.nextSibling,
        style: popup.getAttribute("style"),
      };
    },

    clearAlignmentTracking(popup) {
      for (const timer of popup?.__dcuiAnchoredPopupAlignmentTimers || []) {
        window.clearTimeout(timer);
      }
      if (popup) popup.__dcuiAnchoredPopupAlignmentTimers = [];
      popup?.__dcuiAnchoredPopupResizeObserver?.disconnect();
      if (popup) popup.__dcuiAnchoredPopupResizeObserver = null;
    },

    restoreOrigin(popup) {
      const origin = popup?.__dcuiAnchoredPopupOrigin;
      if (!origin?.parent?.isConnected || !popup.isConnected) return false;
      popup.__dcuiAnchoredPopupCloseObserver?.disconnect();
      popup.__dcuiAnchoredPopupCloseObserver = null;
      this.clearAlignmentTracking(popup);
      if (origin.nextSibling?.parentNode === origin.parent) {
        origin.parent.insertBefore(popup, origin.nextSibling);
      } else {
        origin.parent.appendChild(popup);
      }
      popup.classList.remove(
        "dcui-anchored-popup",
        "dcui-manager-report-popup",
        "dcui-relation-popup",
      );
      if (origin.style === null) popup.removeAttribute("style");
      else popup.setAttribute("style", origin.style);
      popup.style.setProperty("display", "none");
      return true;
    },

    trackAlignment(popup, anchor, popupClass = "") {
      this.clearAlignmentTracking(popup);
      const resolveAnchor = () => (typeof anchor === "function" ? anchor() : anchor);
      const align = () => {
        if (!this.isShown(popup)) return;
        this.position(popup, resolveAnchor(), popupClass);
      };
      popup.__dcuiAnchoredPopupAlignmentTimers = [50, 150, 400, 1000, 2500]
        .map((delay) => window.setTimeout(align, delay));
      if (typeof ResizeObserver !== "function") return;
      const observer = new ResizeObserver(align);
      const popupHost = DcAdapter.leftContent();
      const popupAnchor = resolveAnchor();
      if (popupHost) observer.observe(popupHost);
      if (popupAnchor && popupAnchor !== popupHost) observer.observe(popupAnchor);
      popup.__dcuiAnchoredPopupResizeObserver = observer;
    },

    watchClose(popup) {
      popup.__dcuiAnchoredPopupCloseObserver?.disconnect();
      if (typeof MutationObserver !== "function") return;
      const observer = new MutationObserver(() => {
        if (this.isShown(popup)) return;
        observer.disconnect();
        this.restoreOrigin(popup);
      });
      observer.observe(popup, {
        attributes: true,
        attributeFilter: ["class", "style", "hidden"],
      });
      popup.__dcuiAnchoredPopupCloseObserver = observer;
    },

    position(popup, anchor, popupClass = "") {
      const openingClass = this.openingClass(popupClass);
      const openingHidden = Boolean(
        popup?.isConnected
        && openingClass
        && document.documentElement.classList.contains(openingClass)
        && getComputedStyle(popup).display !== "none",
      );
      if (!this.isShown(popup) && !openingHidden) return false;
      const popupHost = DcAdapter.leftContent() || document.body;
      const popupAnchor = anchor?.isConnected ? anchor : popupHost;
      if (getComputedStyle(popupHost).position === "static") {
        popupHost.style.setProperty("position", "relative", "important");
      }
      this.rememberOrigin(popup);
      popup.classList.add("dcui-anchored-popup");
      if (popupClass) popup.classList.add(popupClass);
      if (popup.parentElement !== popupHost) popupHost.appendChild(popup);

      const popupRect = popup.getBoundingClientRect();
      if (popupRect.width <= 0 || popupRect.height <= 0) return false;
      const hostRect = popupHost.getBoundingClientRect();
      const anchorRect = popupAnchor.getBoundingClientRect();
      const listRect = DcAdapter.listRoot()?.getBoundingClientRect();
      const top = Math.max(0, anchorRect.bottom - hostRect.top + popupHost.scrollTop + 5);
      const right = Math.max(0, hostRect.right - (listRect?.right || hostRect.right));
      popup.style.setProperty("--dcui-anchored-popup-top", `${Math.round(top)}px`);
      popup.style.setProperty("--dcui-anchored-popup-right", `${Math.round(right)}px`);
      popup.style.setProperty("position", "absolute", "important");
      popup.style.setProperty("top", "var(--dcui-anchored-popup-top)", "important");
      popup.style.setProperty("right", "var(--dcui-anchored-popup-right)", "important");
      popup.style.setProperty("bottom", "auto", "important");
      popup.style.setProperty("left", "auto", "important");
      popup.style.setProperty("margin", "0", "important");
      popup.style.setProperty("transform", "none", "important");
      popup.style.setProperty("z-index", "10020", "important");
      this.clearOpening(popupClass);
      this.watchClose(popup);
      return true;
    },

    watch(trigger, popupSelector, anchor, popupClass = "") {
      trigger.__dcuiAnchoredPopupObserver?.disconnect();
      if (trigger.__dcuiAnchoredPopupTimer) {
        window.clearTimeout(trigger.__dcuiAnchoredPopupTimer);
      }
      const resolveAnchor = () => (typeof anchor === "function" ? anchor() : anchor) || trigger;
      const finish = () => {
        const popup = document.querySelector(popupSelector);
        if (!this.position(popup, resolveAnchor(), popupClass)) return false;
        this.trackAlignment(popup, resolveAnchor, popupClass);
        return true;
      };
      if (finish() || typeof MutationObserver !== "function") return;

      const observer = new MutationObserver(() => {
        if (!finish()) return;
        observer.disconnect();
        if (trigger.__dcuiAnchoredPopupTimer) {
          window.clearTimeout(trigger.__dcuiAnchoredPopupTimer);
          trigger.__dcuiAnchoredPopupTimer = 0;
        }
        if (trigger.__dcuiAnchoredPopupObserver === observer) {
          trigger.__dcuiAnchoredPopupObserver = null;
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style"],
      });
      trigger.__dcuiAnchoredPopupObserver = observer;
      trigger.__dcuiAnchoredPopupTimer = window.setTimeout(() => {
        finish();
        observer.disconnect();
        if (trigger.__dcuiAnchoredPopupObserver === observer) {
          trigger.__dcuiAnchoredPopupObserver = null;
        }
        trigger.__dcuiAnchoredPopupTimer = 0;
      }, 10000);
    },

    pageFunctionReady(functionName) {
      if (!functionName) return true;
      try {
        if (typeof unsafeWindow !== "undefined") {
          return typeof unsafeWindow[functionName] === "function";
        }
      } catch {
        // A non-Tampermonkey injection test has no page-world bridge.
      }
      return true;
    },

    clearPendingClick(trigger) {
      if (trigger.__dcuiNativeReadyTimer) {
        window.clearTimeout(trigger.__dcuiNativeReadyTimer);
        trigger.__dcuiNativeReadyTimer = 0;
      }
      delete trigger.dataset.dcuiNativeClickPending;
      trigger.removeAttribute("aria-busy");
    },

    queueNativeClick(trigger, functionName) {
      if (trigger.dataset.dcuiNativeClickPending === "true") return;
      trigger.dataset.dcuiNativeClickPending = "true";
      trigger.setAttribute("aria-busy", "true");
      const startedAt = Date.now();
      const check = () => {
        if (!trigger.isConnected || Date.now() - startedAt >= 10000) {
          this.clearPendingClick(trigger);
          return;
        }
        if (!this.pageFunctionReady(functionName)) {
          trigger.__dcuiNativeReadyTimer = window.setTimeout(check, 25);
          return;
        }
        this.clearPendingClick(trigger);
        trigger.dataset.dcuiNativeClickReplay = "true";
        try {
          trigger.click();
        } finally {
          delete trigger.dataset.dcuiNativeClickReplay;
        }
      };
      check();
    },

    watchAfterNativeClick(trigger, popupSelector, anchor, popupClass) {
      if (trigger.__dcuiAnchoredPopupPostClickTimer) {
        window.clearTimeout(trigger.__dcuiAnchoredPopupPostClickTimer);
      }
      trigger.__dcuiAnchoredPopupPostClickTimer = window.setTimeout(() => {
        trigger.__dcuiAnchoredPopupPostClickTimer = 0;
        this.watch(trigger, popupSelector, anchor, popupClass);
      }, 0);
    },

    refreshInPlace({ popup, trigger, popupSelector, anchor, popupClass }) {
      if (!popup || !trigger) return;
      trigger.__dcuiAnchoredPopupRefreshObserver?.disconnect();
      if (trigger.__dcuiAnchoredPopupRefreshTimer) {
        window.clearTimeout(trigger.__dcuiAnchoredPopupRefreshTimer);
      }
      const resolveAnchor = () => (typeof anchor === "function" ? anchor() : anchor) || trigger;
      const merge = () => {
        const replacement = Array.from(document.querySelectorAll(popupSelector))
          .find((candidate) => candidate !== popup);
        if (!replacement) return false;
        popup.replaceChildren(...replacement.childNodes);
        popup.className = replacement.className;
        replacement.remove();
        popup.style.setProperty("display", "block", "important");
        const popupHost = DcAdapter.leftContent() || document.body;
        if (popup.parentElement !== popupHost) popupHost.appendChild(popup);
        if (!this.position(popup, resolveAnchor(), popupClass)) return false;
        this.trackAlignment(popup, resolveAnchor, popupClass);
        return true;
      };
      const finish = () => {
        if (!merge()) return false;
        trigger.__dcuiAnchoredPopupRefreshObserver?.disconnect();
        trigger.__dcuiAnchoredPopupRefreshObserver = null;
        if (trigger.__dcuiAnchoredPopupRefreshTimer) {
          window.clearTimeout(trigger.__dcuiAnchoredPopupRefreshTimer);
          trigger.__dcuiAnchoredPopupRefreshTimer = 0;
        }
        return true;
      };
      queueMicrotask(finish);
      if (typeof MutationObserver !== "function") return;
      const observer = new MutationObserver(finish);
      observer.observe(document.body, { childList: true, subtree: true });
      trigger.__dcuiAnchoredPopupRefreshObserver = observer;
      trigger.__dcuiAnchoredPopupRefreshTimer = window.setTimeout(() => {
        finish();
        observer.disconnect();
        if (trigger.__dcuiAnchoredPopupRefreshObserver === observer) {
          trigger.__dcuiAnchoredPopupRefreshObserver = null;
        }
        trigger.__dcuiAnchoredPopupRefreshTimer = 0;
      }, 10000);
    },

    closeFromTrigger(popup, closeSelector = "") {
      if (!this.isShown(popup)) return false;
      const closeButton = closeSelector ? popup.querySelector(closeSelector) : null;
      closeButton?.click();
      if (this.isShown(popup)) popup.style.setProperty("display", "none", "important");
      if (popup.isConnected) this.restoreOrigin(popup);
      return !this.isShown(popup);
    },

    bind({
      trigger,
      popupSelector,
      anchor,
      popupClass = "",
      nativeFunction = "",
      closeSelector = "",
    }) {
      if (!trigger || !popupSelector || trigger.dataset.dcuiAnchoredPopupBound === popupSelector) return;
      trigger.dataset.dcuiAnchoredPopupBound = popupSelector;
      trigger.addEventListener("click", (event) => {
        if (!document.documentElement.classList.contains("dcui-enabled")) return;
        const openPopup = document.querySelector(popupSelector);
        if (this.isVisiblyOpen(openPopup)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          this.closeFromTrigger(openPopup, closeSelector);
          return;
        }
        if (trigger.dataset.dcuiNativeClickReplay === "true") {
          this.watchAfterNativeClick(trigger, popupSelector, anchor, popupClass);
          return;
        }
        if (nativeFunction && !this.pageFunctionReady(nativeFunction)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          this.queueNativeClick(trigger, nativeFunction);
          return;
        }
        this.watchAfterNativeClick(trigger, popupSelector, anchor, popupClass);
      }, true);
    },
  });

  function bindEarlyAnchoredPopupClicks() {
    let pendingPointerActivation = null;
    const recoverableTriggerFromEvent = (event) => event.target.closest?.(
      ".btn_mngadmin_report, .gall_issuebox .relate, .dcui-submanager-toggle, button.smallestgag[onclick*='mini_member_join']",
    ) || null;

    document.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || GM_getValue(THEME_ENABLED_KEY, true) === false) return;
      const trigger = recoverableTriggerFromEvent(event);
      if (!trigger) return;
      pendingPointerActivation = {
        trigger,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        moved: false,
        clickObserved: false,
      };
    }, true);

    document.addEventListener("pointermove", (event) => {
      const pending = pendingPointerActivation;
      if (!pending || pending.pointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 8) {
        pending.moved = true;
      }
    }, true);

    document.addEventListener("pointerup", (event) => {
      const pending = pendingPointerActivation;
      if (!pending || pending.pointerId !== event.pointerId) return;
      window.setTimeout(() => {
        if (pendingPointerActivation === pending) pendingPointerActivation = null;
        if (pending.moved || pending.clickObserved || !pending.trigger.isConnected) return;
        pending.trigger.click();
      }, 0);
    }, true);

    document.addEventListener("pointercancel", (event) => {
      if (pendingPointerActivation?.pointerId === event.pointerId) {
        pendingPointerActivation = null;
      }
    }, true);

    document.addEventListener("click", (event) => {
      const activationTarget = recoverableTriggerFromEvent(event);
      if (activationTarget && pendingPointerActivation?.trigger === activationTarget) {
        pendingPointerActivation.clickObserved = true;
      }
      const memberJoinTrigger = event.target.closest?.("button.smallestgag[onclick*='mini_member_join']");
      if (memberJoinTrigger) {
        if (memberJoinTrigger.dataset.dcuiNativeClickReplay === "true") return;
        if (GM_getValue(THEME_ENABLED_KEY, true) === false) return;
        if (!AnchoredPopupController.pageFunctionReady("mini_member_join")) {
          event.preventDefault();
          event.stopImmediatePropagation();
          AnchoredPopupController.queueNativeClick(memberJoinTrigger, "mini_member_join");
        }
        return;
      }
      const managerPopupAction = event.target.closest?.([
        "#pop_manage_report_list [onclick*='get_manage_report']",
        "#pop_manage_report_list a[href*='get_manage_report']",
      ].join(","));
      if (managerPopupAction) {
        const reportTrigger = document.querySelector(".dcui-manager-line .btn_mngadmin_report")
          || document.querySelector(".btn_mngadmin_report");
        const currentPopup = managerPopupAction.closest("#pop_manage_report_list");
        if (reportTrigger) {
          AnchoredPopupController.refreshInPlace({
            popup: currentPopup,
            trigger: reportTrigger,
            popupSelector: "#pop_manage_report_list",
            anchor: () => document.querySelector(".dcui-manager-line") || reportTrigger,
            popupClass: "dcui-manager-report-popup",
          });
        }
        return;
      }
      const trigger = event.target.closest?.(".btn_mngadmin_report, .gall_issuebox .relate");
      if (!trigger) return;
      if (trigger.matches(".gall_issuebox .relate")
        && !AnchoredPopupController.isVisiblyOpen(document.querySelector("#relation_popup"))) {
        AnchoredPopupController.armOpening("dcui-relation-popup");
      }
      if (trigger.dataset.dcuiAnchoredPopupBound) return;
      if (GM_getValue(THEME_ENABLED_KEY, true) === false) return;
      const isManager = trigger.matches(".btn_mngadmin_report");
      const config = isManager
        ? {
            popupSelector: "#pop_manage_report_list",
            popupClass: "dcui-manager-report-popup",
            nativeFunction: "get_manage_report",
            closeSelector: ".poply_whiteclose",
            anchor: () => document.querySelector(".dcui-manager-line")
              || trigger.closest(".info_cont, .minor_intro_box, .mini_intro_box, .person_intro_box")
              || trigger,
          }
        : {
            popupSelector: "#relation_popup",
            popupClass: "dcui-relation-popup",
            nativeFunction: "open_relation",
            closeSelector: ".poply_bgblueclose",
            anchor: () => trigger.closest(".page_head") || trigger,
          };
      const openPopup = document.querySelector(config.popupSelector);
      if (AnchoredPopupController.isVisiblyOpen(openPopup)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        AnchoredPopupController.closeFromTrigger(openPopup, config.closeSelector);
        return;
      }
      if (trigger.dataset.dcuiNativeClickReplay === "true") {
        AnchoredPopupController.watchAfterNativeClick(
          trigger,
          config.popupSelector,
          config.anchor,
          config.popupClass,
        );
        return;
      }
      if (!AnchoredPopupController.pageFunctionReady(config.nativeFunction)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        AnchoredPopupController.queueNativeClick(trigger, config.nativeFunction);
        return;
      }
      AnchoredPopupController.watchAfterNativeClick(
        trigger,
        config.popupSelector,
        config.anchor,
        config.popupClass,
      );
    }, true);

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || !event.target.closest?.("#pop_manage_report_list")) return;
      const reportTrigger = document.querySelector(".dcui-manager-line .btn_mngadmin_report")
        || document.querySelector(".btn_mngadmin_report");
      const currentPopup = event.target.closest("#pop_manage_report_list");
      if (!reportTrigger || !currentPopup) return;
      AnchoredPopupController.refreshInPlace({
        popup: currentPopup,
        trigger: reportTrigger,
        popupSelector: "#pop_manage_report_list",
        anchor: () => document.querySelector(".dcui-manager-line") || reportTrigger,
        popupClass: "dcui-manager-report-popup",
      });
    }, true);
  }

  bindEarlyAnchoredPopupClicks();

  const ThemeController = Object.freeze({
    isEnabled() {
      return GM_getValue(THEME_ENABLED_KEY, true) !== false;
    },

    init(context) {
      const root = document.documentElement;
      root.classList.add("dcui-ready", `dcui-page-${context.pageType}`, `dcui-gallery-${context.galleryType}`);
      root.classList.toggle("dcui-realtime-best", context.isRealtimeBest);
      root.dataset.dcuiVersion = SCRIPT_VERSION;
      this.injectBaseStyle();
      root.classList.toggle("dcui-enabled", this.isEnabled());
      this.mountScreenToggle();
    },

    setEnabled(enabled) {
      GM_setValue(THEME_ENABLED_KEY, Boolean(enabled));
      document.documentElement.classList.toggle("dcui-enabled", Boolean(enabled));
    },

    mountScreenToggle(target = null) {
      if (!this.isEnabled()) this.restoreNativeDarkMode();
      if (!target && this.isEnabled()) {
        target = document.querySelector("#dcui-shell [data-role='themeToggleMount']");
      }
      let button = document.getElementById("dcui-theme-toggle");
      if (!button) {
        button = document.createElement("button");
        button.id = "dcui-theme-toggle";
        button.type = "button";
        button.setAttribute("role", "switch");
        button.innerHTML = `
          <span class="dcui-theme-toggle-label">UI변경</span>
          <span class="dcui-theme-toggle-track" aria-hidden="true">
            <span class="dcui-theme-toggle-thumb"></span>
          </span>
        `;
        button.addEventListener("click", () => {
          if (button.dataset.dcuiThemeTransitioning === "true") return;
          button.dataset.dcuiThemeTransitioning = "true";
          const thumb = button.querySelector(".dcui-theme-toggle-thumb");
          if (thumb) getComputedStyle(thumb).transform;
          GM_setValue(THEME_ENABLED_KEY, !this.isEnabled());
          this.syncScreenToggle(button);
          window.setTimeout(() => location.reload(), 220);
        });
      }
      this.syncScreenToggle(button);
      this.placeScreenToggle(button, target);
      return button;
    },

    restoreNativeDarkMode() {
      const nativeDarkMode = document.querySelector("#dcui-shell .dcui-native-dark-mode");
      const anchor = document.getElementById("dcui-native-dark-mode-anchor");
      if (!nativeDarkMode || !anchor) return;
      nativeDarkMode.classList.remove("dcui-native-dark-mode");
      anchor.replaceWith(nativeDarkMode);
    },

    syncScreenToggle(button) {
      const enabled = this.isEnabled();
      button.setAttribute("aria-checked", String(enabled));
      button.setAttribute("aria-label", `UI 변경 ${enabled ? "끄기" : "켜기"}`);
      button.title = enabled ? "디시인사이드 원본 UI로 전환" : "새 UI로 전환";
    },

    placeScreenToggle(button, target = null) {
      if (target) {
        document.getElementById("dcui-native-theme-toggle-mount")?.remove();
        document.getElementById("dcui-native-theme-toggle-list")?.remove();
        target.appendChild(button);
        return;
      }

      const nativeDarkMode = document.querySelector("#top > .dcheader .area_links > .darkmodebox, .dcheader .area_links > .darkmodebox");
      if (nativeDarkMode) {
        document.getElementById("dcui-native-theme-toggle-mount")?.remove();
        let list = document.getElementById("dcui-native-theme-toggle-list");
        if (!list) {
          list = document.createElement("ul");
          list.id = "dcui-native-theme-toggle-list";
          list.className = "fl dcui-theme-toggle-list";
          const item = document.createElement("li");
          item.id = "dcui-native-theme-toggle-item";
          list.appendChild(item);
          nativeDarkMode.insertAdjacentElement("afterend", list);
        }
        list.querySelector("#dcui-native-theme-toggle-item")?.appendChild(button);
        return;
      }
      document.body.appendChild(button);
    },

    injectBaseStyle() {
      if (document.getElementById("dcui-base-style")) return;

      const style = document.createElement("style");
      style.id = "dcui-base-style";
      style.textContent = `
        html.dcui-ready {
          --dcui-page-width: 1050px;
          --dcui-content-width: 840px;
          --dcui-sidebar-width: 190px;
          --dcui-column-gap: 20px;
          --dcui-color-text: #333;
          --dcui-color-text-strong: #222;
          --dcui-color-text-soft: #555;
          --dcui-color-muted: #777;
          --dcui-color-faint: #999;
          --dcui-color-featured-title: #666;
          --dcui-color-featured-visited: #a6a6a6;
          --dcui-color-on-accent: #fff;
          --dcui-color-link: #3b4890;
          --dcui-color-link-secondary: #3262c5;
          --dcui-color-link-bright: #377ee9;
          --dcui-color-link-muted: #369;
          --dcui-color-accent: #3b4890;
          --dcui-color-nav: #29367c;
          --dcui-color-nav-light: #3b4890;
          --dcui-color-surface: #fff;
          --dcui-color-subtle: #f9f9f9;
          --dcui-color-surface-muted: #f5f5f5;
          --dcui-color-surface-strong: #eee;
          --dcui-color-surface-hover: #f3f7ff;
          --dcui-color-surface-selected: #eef0f8;
          --dcui-color-surface-notice: #fafafa;
          --dcui-color-surface-survey: #f7f9fd;
          --dcui-color-surface-ad: #fffdf7;
          --dcui-color-border: #ddd;
          --dcui-color-border-soft: #e7e7e7;
          --dcui-color-border-strong: #ccc;
          --dcui-color-border-control: #aaa;
          --dcui-color-border-accent: #29367c;
          --dcui-color-icon: #596273;
          --dcui-color-control-hover: #d4d4d4;
          --dcui-color-control-active: #e4e4e4;
          --dcui-color-toggle-track: #bbb;
          --dcui-color-control-gradient-top: #fff;
          --dcui-color-control-gradient-bottom: #f3f3f3;
          --dcui-color-control-gradient-soft-bottom: #f9f9f9;
          --dcui-color-control-highlight: #fff;
          --dcui-control-border: #b9c1dc;
          --dcui-control-border-hover: #8996c8;
          --dcui-control-border-focus: #3b4890;
          --dcui-control-addon-border: #d7dbea;
          --dcui-control-addon-surface: #f4f5fa;
          --dcui-control-radius: 3px;
          --dcui-control-shadow: 0 1px 1px rgb(40 50 100 / 5%);
          --dcui-font: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "맑은 고딕", Arial, Dotum, 돋움, sans-serif;
        }
        html.dcui-enabled {
          color: var(--dcui-color-text);
          background: var(--dcui-color-surface);
        }
        html.dcui-ready:has(#css-darkmode) {
          color-scheme: dark;
          --dcui-color-text: #ccc;
          --dcui-color-text-strong: #ddd;
          --dcui-color-text-soft: #bbb;
          --dcui-color-muted: #999;
          --dcui-color-faint: #888;
          --dcui-color-featured-title: #999;
          --dcui-color-featured-visited: #555;
          --dcui-color-on-accent: #fff;
          --dcui-color-link: #afafaf;
          --dcui-color-link-secondary: #98c7e4;
          --dcui-color-link-bright: #377ee9;
          --dcui-color-link-muted: #999;
          --dcui-color-accent: #7d8fe5;
          --dcui-color-nav: #8294ee;
          --dcui-color-nav-light: #4e5fae;
          --dcui-color-surface: #121212;
          --dcui-color-subtle: #191919;
          --dcui-color-surface-muted: #222;
          --dcui-color-surface-strong: #333;
          --dcui-color-surface-hover: #232323;
          --dcui-color-surface-selected: #232323;
          --dcui-color-surface-notice: #232323;
          --dcui-color-surface-survey: #222;
          --dcui-color-surface-ad: #222;
          --dcui-color-border: #444;
          --dcui-color-border-soft: #222;
          --dcui-color-border-strong: #555;
          --dcui-color-border-control: #666;
          --dcui-color-border-accent: #4e5fae;
          --dcui-color-icon: #aaa;
          --dcui-color-control-hover: #333;
          --dcui-color-control-active: #333;
          --dcui-color-toggle-track: #555;
          --dcui-color-control-gradient-top: #222;
          --dcui-color-control-gradient-bottom: #191919;
          --dcui-color-control-gradient-soft-bottom: #111;
          --dcui-color-control-highlight: #191919;
          --dcui-control-border: #444;
          --dcui-control-border-hover: #666;
          --dcui-control-border-focus: #aaa;
          --dcui-control-addon-border: #444;
          --dcui-control-addon-surface: #222;
          --dcui-control-shadow: 0 1px 1px rgb(0 0 0 / 28%);
        }
        /* FM Korea /lol night_mode, measured 2026-09-19. Keep DC branding
           and native dark-mode activation; apply the neutral surface palette. */
        html.dcui-enabled:has(#css-darkmode) #dcui-shell .dcui-nav-bar nav {
          background: #333;
          border-color: #444;
        }
        html.dcui-enabled:has(#css-darkmode) #dcui-shell .dcui-nav-bar a {
          color: #ddd;
          text-shadow: none;
        }
        html.dcui-enabled:has(#css-darkmode) #dcui-shell .dcui-nav-bar a:is(:hover, :focus-visible, .dcui-active) {
          color: #cece34;
          background: #363636;
        }
        html.dcui-enabled:has(#css-darkmode) #dcui-gallery-strip .dcui-gallery-strip-inner {
          background: #2b2b2b;
        }
        html.dcui-enabled:has(#css-darkmode) #dcui-shell #search_wrap .top_search,
        html.dcui-enabled:has(#css-darkmode) #dcui-shell #search_wrap .inner_search,
        html.dcui-enabled:has(#css-darkmode) #dcui-shell #search_wrap .in_keyword {
          background: var(--dcui-color-surface) !important;
        }
        html.dcui-enabled:has(#css-darkmode) .dcui-fm-bottom-menu .bottom_search,
        html.dcui-enabled:has(#css-darkmode) .dcui-fm-bottom-menu .bottom_search .inner_search,
        html.dcui-enabled:has(#css-darkmode) .dcui-fm-bottom-menu .bottom_search .in_keyword {
          background: var(--dcui-color-surface-muted) !important;
        }
        html.dcui-enabled:has(#css-darkmode) table.dcui-list-table thead th {
          background: #121212;
          border-color: #3c3c3c;
          box-shadow: inset 0 -1px 0 #191919;
        }
        html.dcui-enabled:has(#css-darkmode) table.dcui-list-table :is(.dcui-title-line, .gall_tit) > a:not(.reply_numbox) {
          color: #afafaf;
        }
        html.dcui-enabled:has(#css-darkmode) table.dcui-list-table :is(.dcui-title-line, .gall_tit) > a:not(.reply_numbox):visited {
          color: #666;
        }
        html.dcui-enabled:has(#css-darkmode) .dcui-article-body :is(.writing_view_box, .write_div),
        html.dcui-enabled:has(#css-darkmode) .dcui-comments .usertxt {
          color: #bbb;
        }
        html.dcui-enabled:has(#css-darkmode) .dcui-article-body :is(.writing_view_box, .write_div) a {
          color: #98c7e4;
        }
        html.dcui-enabled:has(#css-darkmode) #dcui-sidebar :is(#alarmList, #alarmConf),
        html.dcui-enabled:has(#css-darkmode) #dcui-sidebar :is(#alarmList, #alarmConf) > .pop_content {
          background: var(--dcui-color-surface);
          border-color: var(--dcui-color-border);
          color: var(--dcui-color-text);
        }
        html.dcui-enabled:has(#css-darkmode) #dcui-sidebar :is(#alarmList, #alarmConf) .pop_head {
          background: var(--dcui-color-surface-muted);
          border-color: var(--dcui-color-border);
        }
        html.dcui-enabled:has(#css-darkmode) #dcui-sidebar :is(#alarmList, #alarmConf) :is(h3, .notice_txt, .btn_noti_alldel, .btn_noti_setting) {
          color: var(--dcui-color-text-soft);
        }
        html.dcui-enabled:has(#css-darkmode) :is(#dcui-sidebar .setting_list, #dcui-settings-modal) input[type="checkbox"] {
          accent-color: #888;
        }
        html.dcui-enabled:has(#css-darkmode) :is(#dcui-sidebar .setting_list, #dcui-settings-modal) .checkbox .checkmark {
          background: #121212 !important;
          border-color: #666 !important;
        }
        html.dcui-enabled:has(#css-darkmode) :is(#dcui-sidebar .setting_list, #dcui-settings-modal) .checkbox input[type="checkbox"]:checked + .checkmark {
          background: #333 !important;
          border-color: #888 !important;
        }
        html.dcui-enabled:has(#css-darkmode) :is(#dcui-sidebar .setting_list, #dcui-settings-modal) .checkbox input[type="checkbox"]:checked + .checkmark::after {
          position: absolute;
          display: block;
          top: 50%;
          left: 50%;
          width: 3px;
          height: 6px;
          background: none !important;
          border: solid #ccc !important;
          border-width: 0 2px 2px 0 !important;
          box-shadow: none;
          transform: translate(-50%, -65%) rotate(45deg);
          content: "";
        }
        html.dcui-enabled:has(#css-darkmode) :is(#dcui-sidebar .setting_list, #dcui-settings-modal) .checkbox input[type="checkbox"]:not(:checked) + .checkmark::after {
          display: none;
        }
        html.dcui-enabled:has(#css-darkmode) :is(#dcui-sidebar .setting_list, #dcui-settings-modal) .checkbox input[type="checkbox"]:focus-visible + .checkmark {
          outline: 2px solid #aaa;
          outline-offset: 2px;
        }
        html.dcui-enabled body,
        html.dcui-enabled button,
        html.dcui-enabled input,
        html.dcui-enabled select,
        html.dcui-enabled textarea {
          font-family: var(--dcui-font);
        }
        html.dcui-enabled body {
          min-width: var(--dcui-page-width);
          background: var(--dcui-color-surface);
          color: var(--dcui-color-text);
        }
        html.dcui-enabled .ad_left_wing_list_top,
        html.dcui-enabled .ad_left_wing_right_top,
        html.dcui-enabled .ad_left_wing_list_top + div[style*="position:absolute"][style*="margin-left"],
        html.dcui-enabled #ad-layer,
        html.dcui-enabled #ad-pop-layer,
        html.dcui-enabled #ad-layer-closer,
        html.dcui-enabled #ad-pop-layer-closer,
        html.dcui-enabled .banner_box:has(> script[src*="addc.dcinside.com/NetInsight/"]),
        html.dcui-enabled .banner_box:has(> a[href*="addc.dcinside.com"][href*="/click/dcinside/pc/list@top_"]),
        html.dcui-enabled .con_banner.writing_banbox,
        html.dcui-enabled .stickyunit,
        html.dcui-enabled #gfp_sf_align > #ad-element,
        html.dcui-enabled #gfp_sf_align > .native_image_wrap,
        html.dcui-enabled .cm_ad[data-ad-node] > .link_ad,
        html.dcui-enabled .cm_ad[data-ad-node] > .icon_ad,
        html.dcui-enabled .view_ad_wrap > .power_link,
        html.dcui-enabled .dcui-comments .cmt_list > li.power_link.cmt_power_link,
        html.dcui-enabled .kakao_ad_area,
        html.dcui-enabled .google-auto-placed,
        html.dcui-enabled [id^="google_ads_"],
        html.dcui-enabled [id^="div-gpt-ad"],
        html.dcui-enabled [id^="criteo-"],
        html.dcui-enabled ins.adsbygoogle,
        html.dcui-enabled iframe[id^="ad_frame"],
        html.dcui-enabled iframe[src*="ad.xc.netinsight.co.kr"],
        html.dcui-enabled iframe[src*="ad.adnmore.co.kr"],
        html.dcui-enabled iframe[src*="doubleclick.net"],
        html.dcui-enabled iframe[src*="googlesyndication.com"] {
          display: none !important;
        }
        html.dcui-enabled table.gall_list tr.dcui-row-ad,
        html.dcui-enabled table.gall_list tr[data-type="icon_ad"] {
          display: none !important;
        }
        html.dcui-enabled footer.dcfoot .dc_all {
          display: none !important;
        }
        html.dcui-enabled .wrap_inner,
        html.dcui-enabled #container {
          width: var(--dcui-page-width);
        }
        html.dcui-enabled .page_head {
          border-bottom-color: var(--dcui-color-border);
        }
        html.dcui-enabled .page_head h2 a {
          color: var(--dcui-color-link);
        }
        html.dcui-enabled :focus-visible {
          outline: 2px solid var(--dcui-color-accent);
          outline-offset: 2px;
        }
        html.dcui-enabled .dcui-control-frame {
          box-sizing: border-box;
          border: 1px solid var(--dcui-control-border) !important;
          border-radius: var(--dcui-control-radius) !important;
          background: var(--dcui-color-surface) !important;
          box-shadow: var(--dcui-control-shadow) !important;
          transition: border-color 100ms ease, box-shadow 100ms ease;
        }
        html.dcui-enabled .dcui-control-frame:hover {
          border-color: var(--dcui-control-border-hover) !important;
        }
        html.dcui-enabled .dcui-control-frame:focus-visible,
        html.dcui-enabled .dcui-control-frame:focus-within {
          border-color: var(--dcui-control-border-focus) !important;
          box-shadow: 0 0 0 1px var(--dcui-control-border-focus) !important;
          outline: 0;
        }
        html.dcui-enabled .dcui-control-frame .dcui-control-addon {
          border-left: 1px solid var(--dcui-control-addon-border) !important;
          background: var(--dcui-control-addon-surface) !important;
        }
        #dcui-theme-toggle {
          position: static;
          box-sizing: border-box;
          display: inline-flex;
          height: 22px;
          align-items: center;
          gap: 5px;
          padding: 0;
          border: 0;
          background: transparent;
          box-shadow: none;
          color: var(--dcui-color-text-soft);
          font: 400 11px/22px var(--dcui-font);
          white-space: nowrap;
          cursor: pointer;
        }
        #dcui-theme-toggle .dcui-theme-toggle-label {
          line-height: 22px;
        }
        #dcui-theme-toggle .dcui-theme-toggle-track {
          position: relative;
          box-sizing: border-box;
          display: inline-block;
          width: 32px;
          height: 16px;
          flex: 0 0 32px;
          border: 1px solid var(--dcui-color-border-control);
          border-radius: 999px;
          background: var(--dcui-color-toggle-track);
          transition: border-color 160ms ease, background-color 160ms ease;
        }
        #dcui-theme-toggle .dcui-theme-toggle-thumb {
          position: absolute;
          top: 1px;
          left: 1px;
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: var(--dcui-color-surface);
          box-shadow: 0 1px 2px rgb(0 0 0 / 28%);
          transition: transform 160ms ease;
        }
        #dcui-theme-toggle[aria-checked="true"] .dcui-theme-toggle-track {
          border-color: var(--dcui-color-nav-light);
          background: var(--dcui-color-nav-light);
        }
        #dcui-theme-toggle[aria-checked="true"] .dcui-theme-toggle-thumb {
          transform: translateX(16px);
        }
        #dcui-theme-toggle:hover .dcui-theme-toggle-label,
        #dcui-theme-toggle:focus-visible .dcui-theme-toggle-label {
          color: var(--dcui-color-link);
        }
        #dcui-theme-toggle:focus-visible {
          border-radius: 3px;
          outline: 2px solid var(--dcui-color-accent);
          outline-offset: 2px;
        }
        #dcui-native-theme-toggle-list {
          margin: 0;
          overflow: visible;
        }
        .area_links #dcui-native-theme-toggle-list > li:first-child::before,
        .area_links #dcui-native-theme-toggle-list > li:last-child::before {
          display: inline;
          content: "|";
          color: var(--dcui-color-border-strong);
          font-size: 10px;
          line-height: 10px;
          padding: 0 5px 0 4px;
          vertical-align: 1px;
        }
        .dcheader .area_links #dcui-theme-toggle {
          position: relative;
          top: -1px;
          height: 18px;
          gap: 5px;
          font-size: 11px;
          line-height: 18px;
          vertical-align: top;
        }
        .dcheader .area_links #dcui-theme-toggle .dcui-theme-toggle-label {
          line-height: 18px;
        }
        body > #dcui-theme-toggle {
          position: fixed;
          z-index: 2147483646;
          top: 8px;
          right: 8px;
          padding: 2px 6px;
          border: 1px solid var(--dcui-color-border);
          border-radius: 3px;
          background: var(--dcui-color-surface);
          box-shadow: 0 2px 6px rgb(0 0 0 / 18%);
        }
      `;
      document.documentElement.appendChild(style);
    },
  });

  const CustomSettingsController = {
    writerObserver: null,

    init() {
      mountAuthorPostFilters();
      this.setFeaturedHidden(effectiveSetting(FEATURED_KEY));
      this.setGalleryCoverHidden(effectiveSetting(GALLERY_COVER_HIDDEN_KEY));
      this.setUserIdentifierVisible(effectiveSetting(USER_IDENTIFIER_VISIBLE_KEY));
    },

    mount(settingList) {
      const list = settingList?.querySelector(".inner > ul, ul");
      if (!list || list.querySelector(".dcui-custom-setting")) return;
      const controls = [
        { id:"dcui-hide-featured", label:"실베·최신 개념글 숨김", key:FEATURED_KEY, apply:v=>this.setFeaturedHidden(v) },
        { id:"dcui-hide-gallery-cover", label:"대문 이미지 숨김", key:GALLERY_COVER_HIDDEN_KEY, apply:v=>this.setGalleryCoverHidden(v) },
        { id:"dcui-show-user-identifier", label:"이용자 식별 코드 표시", key:USER_IDENTIFIER_VISIBLE_KEY, apply:v=>this.setUserIdentifierVisible(v) },
        { id:"dcui-enable-concept-alarm", label:"개념글 알림", key:CONCEPT_ALARM_ENABLED_KEY, apply:v=>ConceptAlarmController.setEnabled(v) },
        ...AUTHOR_POST_FILTERS.map(filter => ({...filter, apply:syncAuthorPostFilters})),
      ];
      const fragment = document.createDocumentFragment();
      for (const c of controls) {
        c.row = document.createElement("li");
        c.row.className = "dcui-custom-setting";
        c.row.innerHTML = `<span class="checkbox"><label for="${c.id}">${c.label}</label>
          <input type="checkbox" id="${c.id}"><em class="checkmark" aria-hidden="true"></em></span>`;
        c.input = c.row.querySelector("input");
        fragment.appendChild(c.row);
      }
      list.prepend(fragment);
      return {list, controls, refresh:mountScopedControls(list, controls)};
    },

    setFeaturedHidden(hidden) {
      const value = Boolean(hidden);
      document.documentElement.classList.toggle("dcui-featured-hidden", value);
      const input = document.getElementById("dcui-hide-featured");
      if (input) input.checked = value;
    },

    setGalleryCoverHidden(hidden) {
      const value = Boolean(hidden);
      document.documentElement.classList.toggle("dcui-gallery-cover-hidden", value);
      const input = document.getElementById("dcui-hide-gallery-cover");
      if (input) input.checked = value;
    },

    setUserIdentifierVisible(visible) {
      const value = Boolean(visible);
      document.documentElement.classList.toggle("dcui-user-identifier-visible", value);
      const input = document.getElementById("dcui-show-user-identifier");
      if (input) input.checked = value;
      if (value) {
        this.decorateWriters(document);
        this.watchWriters();
      } else {
        this.writerObserver?.disconnect();
        this.writerObserver = null;
        document.querySelectorAll(".dcui-user-identifier").forEach((node) => node.remove());
      }
    },

    decorateWriters(root) {
      const writers = [];
      if (root instanceof Element && root.matches(".ub-writer")) writers.push(root);
      root.querySelectorAll?.(".ub-writer").forEach((writer) => writers.push(writer));
      for (const writer of writers) this.decorateWriter(writer);
    },

    decorateWriter(writer) {
      const existing = writer.querySelector(":scope .dcui-user-identifier");
      const uid = cleanText(writer.dataset.uid);
      if (!uid || writer.hasAttribute("user_name")) {
        existing?.remove();
        return;
      }
      if (existing) {
        const label = `(${uid})`;
        const title = `식별 코드: ${uid}`;
        if (existing.textContent !== label) existing.textContent = label;
        if (existing.title !== title) existing.title = title;
        existing.setAttribute("role", "button");
        existing.setAttribute("aria-label", `식별 코드 ${uid} 글쓴이 메뉴 열기`);
        existing.tabIndex = 0;
        return;
      }

      const identifier = document.createElement("span");
      identifier.className = "dcui-user-identifier";
      identifier.textContent = `(${uid})`;
      identifier.title = `식별 코드: ${uid}`;
      identifier.setAttribute("role", "button");
      identifier.setAttribute("aria-label", `식별 코드 ${uid} 글쓴이 메뉴 열기`);
      identifier.tabIndex = 0;
      const container = writer.querySelector(".addbox")
        || writer.querySelector(".fl > span")
        || writer;
      container.appendChild(identifier);
    },

    watchWriters() {
      if (this.writerObserver || typeof MutationObserver !== "function" || !document.body) return;
      this.writerObserver = new MutationObserver((records) => {
        for (const record of records) {
          if (record.type === "attributes") {
            this.decorateWriter(record.target);
            continue;
          }
          const parentWriter = record.target.closest?.(".ub-writer");
          if (parentWriter) this.decorateWriter(parentWriter);
          record.addedNodes.forEach((node) => {
            if (node instanceof Element) this.decorateWriters(node);
          });
        }
      });
      this.writerObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-uid"],
      });
    },
  };

  const GalleryStripView = Object.freeze({
    mount(siteRoot, shell, beforeNode) {
      if (document.getElementById("dcui-gallery-strip")) return;

      const strip = document.createElement("section");
      strip.id = "dcui-gallery-strip";
      strip.setAttribute("aria-label", "내 갤러리 바로가기");
      strip.innerHTML = `
        <div class="dcui-gallery-strip-inner">
          <div class="dcui-gallery-strip-viewport" data-role="galleryStripViewport">
            <div class="dcui-gallery-strip-track">
              <div class="dcui-gallery-strip-group dcui-favorites" data-role="favoriteGalleries"></div>
              <div class="dcui-gallery-strip-group dcui-recents" data-role="recentGalleries"></div>
            </div>
          </div>
          <button type="button" class="dcui-gallery-strip-expand" data-role="galleryStripExpand" aria-expanded="false" aria-label="최근 방문 갤러리 펼치기">
            <span class="dcui-gallery-strip-expand-icon" aria-hidden="true"></span>
          </button>
        </div>
        <div class="dcui-gallery-strip-expanded" data-role="galleryStripExpanded" hidden>
          <div class="dcui-gallery-strip-expanded-list" data-role="galleryStripExpandedList"></div>
          <div class="dcui-gallery-strip-footer">
            <span class="dcui-gallery-strip-footer-label">최근방문:</span>
            <button type="button" data-role="galleryStripClear">전체 삭제</button>
            <button type="button" data-role="galleryStripDeleteMode" aria-pressed="false">개별 삭제</button>
          </div>
        </div>
      `;
      siteRoot.insertBefore(strip, beforeNode);
      this.injectStyle();

      const refresh = () => this.refresh(strip);
      this.bindControls(strip);
      this.bindExpandedControls(strip);
      refresh();
      window.setTimeout(refresh, 300);
      window.setTimeout(refresh, 1200);
      window.setTimeout(refresh, 3000);

      const visitHistory = document.getElementById("visit_history");
      if (visitHistory && typeof MutationObserver === "function") {
        let frame = 0;
        const observer = new MutationObserver(() => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(refresh);
        });
        observer.observe(visitHistory, { childList: true, subtree: true });
      }
    },

    refresh(strip) {
      const favoriteLinks = this.collectLinks([
        "#visit_history .bkmark_listbox a",
        "#visit_history .under_listbox.bkmark a",
      ]);
      const recentLinks = this.collectLinks([
        "#visit_history .vst_listbox a",
        "#visit_history .under_listbox.vst_list a",
      ]);
      const favoriteKeys = new Set(favoriteLinks.map((item) => this.galleryKey(item.href)).filter(Boolean));
      const uniqueRecentLinks = recentLinks.filter((item) => !favoriteKeys.has(this.galleryKey(item.href)));
      strip.__dcuiGalleryData = { favoriteLinks, recentLinks: uniqueRecentLinks };
      document.dispatchEvent(new CustomEvent("dcui:favorites-updated", {
        detail: { favoriteLinks },
      }));
      const track = strip.querySelector(".dcui-gallery-strip-track");
      let favoriteGroup = strip.querySelector('[data-role="favoriteGalleries"]');
      if (favoriteLinks.length === 0) {
        favoriteGroup?.remove();
      } else {
        if (!favoriteGroup && track) {
          favoriteGroup = document.createElement("div");
          favoriteGroup.className = "dcui-gallery-strip-group dcui-favorites";
          favoriteGroup.dataset.role = "favoriteGalleries";
          track.prepend(favoriteGroup);
        }
        this.renderLinks(favoriteGroup, favoriteLinks, "", false);
      }
      this.renderLinks(strip.querySelector('[data-role="recentGalleries"]'), uniqueRecentLinks, "", true);
      this.updateControls(strip);
      requestAnimationFrame(() => this.renderExpandedRemainder(strip));
    },

    galleryKey(href) {
      try {
        const url = new URL(href, location.origin);
        const id = url.searchParams.get("id");
        if (!id) return `${url.origin}${url.pathname.replace(/\/$/, "")}`.toLocaleLowerCase();
        const type = url.pathname.startsWith("/mini/")
          ? "mini"
          : url.pathname.startsWith("/mgallery/")
            ? "minor"
            : url.pathname.startsWith("/person/")
              ? "person"
              : "major";
        return `${type}:${id}`.toLocaleLowerCase();
      } catch (_error) {
        return "";
      }
    },

    collectLinks(selectors) {
      const links = [];
      const seen = new Set();
      for (const selector of selectors) {
        for (const source of document.querySelectorAll(selector)) {
          const name = cleanText(source.textContent);
          const href = this.galleryHref(source);
          const key = name.toLocaleLowerCase();
          if (!name || !href || seen.has(key)) continue;
          seen.add(key);
          const item = source.closest("li");
          const deleteButton = item?.querySelector(".btn_visit_del[data-id]");
          links.push({
            name,
            href,
            deleteId: deleteButton?.dataset.id || source.getAttribute("section") || "",
            deleteType: deleteButton?.dataset.gtype || "",
          });
        }
      }
      return links.slice(0, 64);
    },

    galleryHref(source) {
      const rawHref = source.getAttribute("href") || "";
      let url = null;
      try {
        url = new URL(rawHref, location.origin);
      } catch (_error) {
        url = null;
      }

      if (url?.protocol === "http:" || url?.protocol === "https:") {
        const shortcut = url.pathname.match(/^\/(?:(mini|mgallery|person)\/)?([^/]+)\/?$/);
        if (shortcut) {
          const prefix = shortcut[1] ? `/${shortcut[1]}` : "";
          url.pathname = `${prefix}/board/lists/`;
          url.search = `?id=${encodeURIComponent(shortcut[2])}`;
        }
        return galleryBoardHref(url.href);
      }

      const item = source.closest("li");
      const id = source.getAttribute("section")
        || source.getAttribute("data-id")
        || item?.querySelector("[data-id]")?.getAttribute("data-id");
      if (!id) return "";
      const type = item?.querySelector("[data-gtype]")?.getAttribute("data-gtype")
        || (item?.classList.contains("mi") ? "MI" : item?.classList.contains("m") ? "M" : "G");
      const prefix = type === "MI" ? "/mini" : type === "M" ? "/mgallery" : "";
      return galleryBoardHref(`${location.origin}${prefix}/board/lists/?id=${encodeURIComponent(id)}`);
    },

    renderLinks(container, links, emptyLabel, removable) {
      if (!container) return;
      container.replaceChildren();
      if (links.length === 0) {
        if (!emptyLabel) return;
        const empty = document.createElement("span");
        empty.className = "dcui-gallery-strip-empty";
        empty.textContent = emptyLabel;
        container.appendChild(empty);
        return;
      }
      for (const item of links) {
        const link = document.createElement("a");
        link.href = item.href;
        link.textContent = item.name;
        if (!removable) {
          container.appendChild(link);
          continue;
        }
        const wrapper = document.createElement("span");
        wrapper.className = "dcui-gallery-strip-item";
        wrapper.appendChild(link);
        if (item.deleteId) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "dcui-gallery-strip-delete";
          remove.dataset.id = item.deleteId;
          remove.dataset.gtype = item.deleteType;
          remove.setAttribute("aria-label", `${item.name} 최근 방문 삭제`);
          remove.textContent = "×";
          wrapper.appendChild(remove);
        }
        container.appendChild(wrapper);
      }
    },

    renderExpanded(strip, favoriteLinks, recentLinks) {
      const list = strip.querySelector('[data-role="galleryStripExpandedList"]');
      if (!list) return;
      list.replaceChildren();

      const appendItem = (item, favorite) => {
        const wrapper = document.createElement("div");
        wrapper.className = `dcui-gallery-strip-expanded-item ${favorite ? "dcui-favorite" : "dcui-recent"}`;
        const link = document.createElement("a");
        link.href = item.href;
        link.textContent = item.name;
        wrapper.appendChild(link);
        if (!favorite && item.deleteId) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "dcui-gallery-strip-delete";
          remove.dataset.id = item.deleteId;
          remove.dataset.gtype = item.deleteType;
          remove.setAttribute("aria-label", `${item.name} 최근 방문 삭제`);
          remove.textContent = "×";
          wrapper.appendChild(remove);
        }
        list.appendChild(wrapper);
      };

      favoriteLinks.forEach((item) => appendItem(item, true));
      recentLinks.forEach((item) => appendItem(item, false));
      list.parentElement?.classList.toggle("dcui-no-expanded-items", list.childElementCount === 0);
    },

    renderExpandedRemainder(strip) {
      const data = strip.__dcuiGalleryData || { favoriteLinks: [], recentLinks: [] };
      const viewport = strip.querySelector('[data-role="galleryStripViewport"]');
      const viewportRect = viewport?.getBoundingClientRect();
      const visibleKeys = new Set();
      if (viewportRect) {
        for (const link of viewport.querySelectorAll(".dcui-gallery-strip-group a")) {
          const rect = link.getBoundingClientRect();
          if (rect.right <= viewportRect.left || rect.left >= viewportRect.right) continue;
          const key = this.galleryKey(link.href);
          if (key) visibleKeys.add(key);
        }
      }
      const hiddenFavorites = data.favoriteLinks.filter((item) => !visibleKeys.has(this.galleryKey(item.href)));
      const hiddenRecents = data.recentLinks.filter((item) => !visibleKeys.has(this.galleryKey(item.href)));
      this.renderExpanded(strip, hiddenFavorites, hiddenRecents);
    },

    bindExpandedControls(strip) {
      const expanded = strip.querySelector('[data-role="galleryStripExpanded"]');
      const expandButton = strip.querySelector('[data-role="galleryStripExpand"]');
      const deleteModeButton = strip.querySelector('[data-role="galleryStripDeleteMode"]');
      const clearButton = strip.querySelector('[data-role="galleryStripClear"]');
      if (!expanded || !expandButton) return;

      const setExpanded = (open) => {
        strip.classList.toggle("dcui-expanded", open);
        expanded.hidden = !open;
        expandButton.setAttribute("aria-expanded", String(open));
        expandButton.setAttribute("aria-label", `최근 방문 갤러리 ${open ? "닫기" : "펼치기"}`);
        if (open) this.renderExpandedRemainder(strip);
      };
      expandButton.addEventListener("click", () => setExpanded(!strip.classList.contains("dcui-expanded")));
      deleteModeButton?.addEventListener("click", () => {
        const active = !strip.classList.contains("dcui-delete-mode");
        strip.classList.toggle("dcui-delete-mode", active);
        expanded.classList.toggle("dcui-delete-mode", active);
        deleteModeButton.setAttribute("aria-pressed", String(active));
      });
      strip.addEventListener("click", (event) => {
        const remove = event.target.closest(".dcui-gallery-strip-delete");
        if (!remove) return;
        const original = Array.from(document.querySelectorAll("#visit_history .btn_visit_del[data-id]"))
          .find((button) => button.dataset.id === remove.dataset.id
            && (!remove.dataset.gtype || button.dataset.gtype === remove.dataset.gtype));
        original?.click();
      });
      clearButton?.addEventListener("click", () => {
        document.querySelector("#visit_history .visit_tablist .list_modi")?.click();
      });
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && strip.classList.contains("dcui-expanded")) setExpanded(false);
      });
    },

    bindControls(strip) {
      const viewport = strip.querySelector('[data-role="galleryStripViewport"]');
      if (!viewport) return;

      let activePointerId = null;
      let startX = 0;
      let startScrollLeft = 0;
      let dragged = false;
      let suppressClick = false;
      const finishDrag = (event) => {
        if (activePointerId === null || (event.pointerId !== undefined && event.pointerId !== activePointerId)) return;
        if (viewport.hasPointerCapture?.(activePointerId)) viewport.releasePointerCapture(activePointerId);
        activePointerId = null;
        viewport.classList.remove("dcui-dragging");
        this.updateControls(strip);
        window.setTimeout(() => {
          suppressClick = false;
        }, 0);
      };

      viewport.addEventListener("pointerdown", (event) => {
        if (strip.classList.contains("dcui-expanded") || !event.isPrimary || event.button !== 0) return;
        activePointerId = event.pointerId;
        startX = event.clientX;
        startScrollLeft = viewport.scrollLeft;
        dragged = false;
        suppressClick = false;
      });
      viewport.addEventListener("pointermove", (event) => {
        if (event.pointerId !== activePointerId) return;
        if (strip.classList.contains("dcui-expanded")) {
          finishDrag(event);
          return;
        }
        const distance = event.clientX - startX;
        if (!dragged && Math.abs(distance) > 7) {
          dragged = true;
          suppressClick = true;
          viewport.classList.add("dcui-dragging");
          viewport.setPointerCapture?.(activePointerId);
        }
        if (!dragged) return;
        viewport.scrollLeft = startScrollLeft - distance;
        event.preventDefault();
      });
      viewport.addEventListener("pointerup", finishDrag);
      viewport.addEventListener("pointercancel", finishDrag);
      viewport.addEventListener("lostpointercapture", finishDrag);
      viewport.addEventListener("click", (event) => {
        if (!suppressClick) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      }, true);
      viewport.addEventListener("dragstart", (event) => event.preventDefault());
      viewport.addEventListener("scroll", () => {
        this.updateControls(strip);
        if (strip.classList.contains("dcui-expanded")) this.renderExpandedRemainder(strip);
      }, { passive: true });
    },

    updateControls(strip) {
      const viewport = strip.querySelector('[data-role="galleryStripViewport"]');
      if (!viewport) return;
      viewport.classList.toggle("dcui-can-scroll", viewport.scrollWidth > viewport.clientWidth + 1);
    },

    injectStyle() {
      if (document.getElementById("dcui-gallery-strip-style")) return;
      const style = document.createElement("style");
      style.id = "dcui-gallery-strip-style";
      style.textContent = `
        #dcui-gallery-strip {
          display: none;
        }
        html.dcui-enabled #dcui-gallery-strip {
          display: block;
          border-bottom: 0;
          background: transparent;
          color: var(--dcui-color-text-soft);
          font: 12px/1.4 var(--dcui-font);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-inner {
          display: flex;
          box-sizing: border-box;
          width: var(--dcui-page-width);
          height: 36px;
          margin: 0 auto;
          padding: 5px;
          align-items: center;
          border-bottom: 1px solid var(--dcui-color-border-strong);
          background: var(--dcui-color-surface-notice);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-viewport {
          flex: 1;
          min-width: 0;
          height: 26px;
          overflow-x: auto;
          overflow-y: hidden;
          cursor: grab;
          touch-action: pan-y;
          user-select: none;
          scrollbar-width: none;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expand {
          display: inline-flex;
          flex: 0 0 26px;
          box-sizing: border-box;
          width: 26px;
          height: 26px;
          align-items: center;
          justify-content: center;
          margin-left: 5px;
          padding: 0;
          border: 1px solid var(--dcui-color-border-strong);
          border-radius: 2px;
          background: linear-gradient(var(--dcui-color-control-gradient-top), var(--dcui-color-control-gradient-bottom));
          color: var(--dcui-color-text-soft);
          font: 700 11px/24px var(--dcui-font);
          cursor: pointer;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expand:hover {
          border-color: var(--dcui-control-border-hover);
          color: var(--dcui-color-nav);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expand-icon {
          display: inline-block;
          width: 6px;
          height: 6px;
          border-right: 1px solid currentColor;
          border-bottom: 1px solid currentColor;
          transform: translateY(-2px) rotate(45deg);
        }
        html.dcui-enabled #dcui-gallery-strip.dcui-expanded .dcui-gallery-strip-expand-icon {
          transform: translateY(2px) rotate(225deg);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-viewport::-webkit-scrollbar {
          display: none;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-viewport.dcui-dragging {
          cursor: grabbing;
        }
        html.dcui-enabled #dcui-gallery-strip.dcui-expanded .dcui-gallery-strip-viewport,
        html.dcui-enabled #dcui-gallery-strip.dcui-expanded .dcui-gallery-strip-viewport.dcui-dragging {
          cursor: default;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-track {
          display: flex;
          width: max-content;
          min-width: 100%;
          height: 26px;
          gap: 5px;
          align-items: stretch;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-group {
          display: flex;
          flex: 0 0 auto;
          gap: 5px;
          align-items: center;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-favorites {
          background: transparent;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-recents {
          border-left: 0;
          background: transparent;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-group a {
          flex: 0 0 auto;
          box-sizing: border-box;
          height: 26px;
          padding: 7px;
          border-radius: 5px;
          background: var(--dcui-color-surface-strong);
          color: var(--dcui-color-text-soft);
          font-size: 12px;
          font-weight: 700;
          line-height: 12px;
          text-decoration: none;
          white-space: nowrap;
          -webkit-user-drag: none;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-item {
          display: inline-flex;
          flex: 0 0 auto;
          height: 26px;
          align-items: stretch;
          overflow: hidden;
          border-radius: 5px;
        }
        html.dcui-enabled #dcui-gallery-strip.dcui-delete-mode .dcui-gallery-strip-item a {
          border-radius: 5px 0 0 5px;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-favorites a {
          background: var(--dcui-color-nav-light);
          color: var(--dcui-color-on-accent);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-group a:hover {
          background: var(--dcui-color-control-hover);
          color: var(--dcui-color-text-strong);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-favorites a:hover {
          background: var(--dcui-color-nav);
          color: #ffea00;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-empty {
          display: block;
          box-sizing: border-box;
          height: 26px;
          padding: 7px;
          border-radius: 5px;
          background: var(--dcui-color-surface-strong);
          color: var(--dcui-color-faint);
          font-size: 12px;
          line-height: 12px;
          white-space: nowrap;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded {
          box-sizing: border-box;
          width: var(--dcui-page-width);
          margin: 0 auto;
          padding: 5px 5px 0;
          border-bottom: 1px solid var(--dcui-color-border-strong);
          background: var(--dcui-color-surface-notice);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded[hidden] {
          display: none !important;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-list {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-list:empty {
          display: none;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded.dcui-no-expanded-items {
          padding-top: 0;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-item {
          display: inline-flex;
          box-sizing: border-box;
          height: 26px;
          align-items: stretch;
          overflow: visible;
          border-radius: 5px;
          background: var(--dcui-color-surface-strong);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-item.dcui-favorite {
          background: var(--dcui-color-nav-light);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-item a {
          display: inline-flex;
          align-items: center;
          padding: 0 7px;
          color: var(--dcui-color-text-soft);
          font-size: 12px;
          font-weight: 700;
          line-height: 26px;
          text-decoration: none;
          white-space: nowrap;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-item.dcui-favorite a {
          color: var(--dcui-color-on-accent);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-item:hover {
          background: var(--dcui-color-control-hover);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-item.dcui-favorite:hover {
          background: var(--dcui-color-nav);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-delete {
          display: none;
          width: 22px;
          padding: 0;
          border: 0;
          border-left: 1px solid var(--dcui-color-border-strong);
          background: var(--dcui-color-control-active);
          color: var(--dcui-color-muted);
          font: 700 16px/24px Arial, sans-serif;
          cursor: pointer;
        }
        html.dcui-enabled #dcui-gallery-strip.dcui-delete-mode .dcui-gallery-strip-delete,
        html.dcui-enabled #dcui-gallery-strip .dcui-delete-mode .dcui-gallery-strip-delete {
          display: block;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-delete:hover {
          background: #d9534f;
          color: var(--dcui-color-on-accent);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-empty {
          padding: 5px 7px;
          color: var(--dcui-color-faint);
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-footer {
          display: flex;
          height: 29px;
          align-items: center;
          gap: 10px;
          margin-top: 5px;
          border-top: 1px solid var(--dcui-color-border);
          color: var(--dcui-color-muted);
          font-size: 11px;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-expanded-list:empty + .dcui-gallery-strip-footer {
          margin-top: 0;
          border-top: 0;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-footer button {
          padding: 0;
          border: 0;
          background: transparent;
          color: var(--dcui-color-muted);
          font: 11px/28px var(--dcui-font);
          cursor: pointer;
        }
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-footer button:hover,
        html.dcui-enabled #dcui-gallery-strip .dcui-gallery-strip-footer button[aria-pressed="true"] {
          color: var(--dcui-color-nav);
          text-decoration: underline;
        }
      `;
      document.documentElement.appendChild(style);
    },
  });

  let conceptAlarmTimer = 0;
  let conceptAlarmRunning = false;
  let conceptAlarmContext = null;
  let conceptAlarmParseCount = 0;
  let conceptAlarmUnchangedSkipCount = 0;
  let conceptAlarmRetainedParseNodes = 0;
  let conceptListRequest = null;
  let conceptListRequestKey = "";
  let conceptParsedFingerprint = "";
  let conceptParsedKey = "";
  let conceptParsedPosts = [];
  const CONCEPT_FEED_CACHE_TTL_MS = 10 * 60 * 1000;
  const ConceptAlarmController = Object.freeze({
    intervalMs: 15000,
    staleAfterMs: 10 * 60 * 1000,
    maxSeen: 500,

    isEnabled() {
      return effectiveSetting(CONCEPT_ALARM_ENABLED_KEY) !== false;
    },

    syncDocumentState() {
      const root = document.documentElement;
      root.dataset.dcuiConceptAlarmEnabled = String(this.isEnabled());
      root.dataset.dcuiConceptAlarmScheduled = String(conceptAlarmTimer !== 0);
      root.dataset.dcuiConceptAlarmRunning = String(conceptAlarmRunning);
    },

    clearSchedule() {
      window.clearTimeout(conceptAlarmTimer);
      conceptAlarmTimer = 0;
      this.syncDocumentState();
    },

    setEnabled(enabled) {
      const value = Boolean(enabled);
      const input = document.getElementById("dcui-enable-concept-alarm");
      if (input) input.checked = value;
      if (value) AutomatedRequestCoordinator.resume();
      this.scheduleDue(conceptAlarmContext);
    },

    mount(context) {
      if (context.isRealtimeBest) return;
      if (window.__dcConceptAlarmMounted) return;
      window.__dcConceptAlarmMounted = true;
      conceptAlarmContext = context;
      window.__dcConceptAlarmCheckNow = () => this.resume(context);
      window.__dcConceptAlarmState = () => ({
        enabled: this.isEnabled(),
        running: conceptAlarmRunning,
        scheduled: conceptAlarmTimer !== 0,
        paused: AutomatedRequestCoordinator.isPaused(),
        visibility: document.visibilityState,
        parseCount: conceptAlarmParseCount,
        unchangedSkipCount: conceptAlarmUnchangedSkipCount,
        retainedParseNodes: conceptAlarmRetainedParseNodes,
      });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible") {
          this.stop();
          return;
        }
        AutomatedRequestCoordinator.resetLifecycle();
        this.scheduleDue(conceptAlarmContext);
      });
      window.addEventListener("pagehide", () => this.stop());
      window.addEventListener("pageshow", (event) => {
        if (!event.persisted) return;
        AutomatedRequestCoordinator.resetLifecycle();
        this.scheduleDue(conceptAlarmContext);
      });
      this.scheduleDue(context);
    },

    keyPrefix(context) {
      return `dcconcept:${context.galleryKey}`;
    },

    lastCheckedAt(context) {
      return Number(GM_getValue(`${this.keyPrefix(context)}:checkedAt`, 0)) || 0;
    },

    lastRequestedAt(context) {
      return Number(GM_getValue(`${this.keyPrefix(context)}:requestedAt`, 0)) || 0;
    },

    lastActivityAt(context) {
      return Math.max(this.lastCheckedAt(context), this.lastRequestedAt(context));
    },

    stop() {
      this.clearSchedule();
      AutomatedRequestCoordinator.stopLifecycle();
    },

    schedule(context, delay = this.intervalMs) {
      this.clearSchedule();
      if (!context
        || document.visibilityState !== "visible"
        || AutomatedRequestCoordinator.isPaused()) return;
      conceptAlarmTimer = window.setTimeout(() => {
        conceptAlarmTimer = 0;
        this.syncDocumentState();
        this.check(context);
      }, Math.max(0, delay));
      this.syncDocumentState();
    },

    scheduleDue(context) {
      if (!context
        || document.visibilityState !== "visible"
        || AutomatedRequestCoordinator.isPaused()) return;
      const elapsed = Date.now() - this.lastActivityAt(context);
      this.schedule(context, Math.max(0, this.intervalMs - elapsed));
    },

    resume(context) {
      AutomatedRequestCoordinator.resume();
      return this.check(context, { force: true });
    },

    async check(context, { force = false } = {}) {
      if (!context
        || conceptAlarmRunning
        || document.visibilityState !== "visible") return;
      if (AutomatedRequestCoordinator.isPaused() && !force) return;
      if (!force) {
        const elapsed = Date.now() - this.lastActivityAt(context);
        if (elapsed < this.intervalMs) {
          this.schedule(context, this.intervalMs - elapsed);
          return;
        }
      }

      conceptAlarmRunning = true;
      this.syncDocumentState();
      const keyPrefix = this.keyPrefix(context);
      try {
        const html = await this.requestList(context, { force });
        if (html === undefined) return;
        const now = Date.now();
        const scan = this.scanPostIds(html);
        if (!scan.fragment) throw new Error("개념글 목록을 찾지 못했습니다.");

        const previousListIds = GM_getValue(`${keyPrefix}:listIds`, []);
        const listUnchanged = Array.isArray(previousListIds)
          && previousListIds.length === scan.ids.length
          && previousListIds.every((id, index) => String(id) === scan.ids[index]);
        const lastCheckedAt = Number(GM_getValue(`${keyPrefix}:checkedAt`, 0)) || 0;
        const posts = scan.ids.length ? this.parsePosts(scan, context) : [];
        if (scan.ids.length && posts.length === 0) throw new Error("개념글 목록을 찾지 못했습니다.");
        if (listUnchanged) {
          GM_setValue(`${keyPrefix}:checkedAt`, now);
          conceptAlarmUnchangedSkipCount += 1;
          this.publishFeed(context, posts);
          return;
        }

        const previousIds = GM_getValue(`${keyPrefix}:seen`, []);
        const canCompare = Array.isArray(previousIds)
          && previousIds.length > 0
          && now - lastCheckedAt <= this.staleAfterMs;
        const seen = new Set(canCompare ? previousIds.map(String) : []);
        const added = canCompare ? posts.filter((post) => !seen.has(post.id)) : [];
        const mergedIds = [...new Set([...posts.map((post) => post.id), ...seen])].slice(0, this.maxSeen);

        GM_setValue(`${keyPrefix}:listIds`, scan.ids);
        GM_setValue(`${keyPrefix}:seen`, mergedIds);
        GM_setValue(`${keyPrefix}:checkedAt`, now);
        this.publishFeed(context, posts);

        if (this.isEnabled()) {
          for (const post of added.slice(0, 5).reverse()) this.notify(post, context);
        }
      } catch (error) {
        if (error?.name === "EmptyAutomatedResponseError") {
          console.warn("[DC 자동 요청] 빈 응답으로 모든 자동 요청을 중지했습니다.");
        } else if (error?.name !== "AbortError") {
          console.debug("[DC 개념글 알림] 확인 실패", error);
        }
      } finally {
        conceptAlarmRunning = false;
        this.syncDocumentState();
        if (document.visibilityState === "visible"
          && !AutomatedRequestCoordinator.isPaused()) {
          this.schedule(context);
        }
      }
    },

    mobileListUrl(context) {
      const section = context.galleryType === "mini"
        ? "mini"
        : (context.galleryType === "person" ? "person" : "board");
      const url = new URL(`https://m.dcinside.com/${section}/${encodeURIComponent(context.galleryId)}`);
      url.searchParams.set("recommend", "1");
      return url.href;
    },

    requestList(context, { force = false, skipDueCheck = false, navigationGapMs } = {}) {
      if (conceptListRequest && conceptListRequestKey === context.galleryKey) return conceptListRequest;
      const request = AutomatedRequestCoordinator.run((signal) => {
        GM_setValue(`${this.keyPrefix(context)}:requestedAt`, Date.now());
        if (typeof GM_xmlhttpRequest !== "function") {
          return fetch(context.urls.concept, {
            credentials: "include",
            cache: "no-store",
            signal,
          }).then(async (response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return AutomatedRequestCoordinator.requireNonEmpty(await response.text());
          });
        }

        return new Promise((resolveRequest, rejectRequest) => {
          let request = null;
          let settled = false;
          const finish = (callback, value) => {
            if (settled) return;
            settled = true;
            signal.removeEventListener("abort", abort);
            callback(value);
          };
          const abort = () => {
            request?.abort?.();
            finish(rejectRequest, AutomatedRequestCoordinator.abortError());
          };
          signal.addEventListener("abort", abort, { once: true });
          request = GM_xmlhttpRequest({
            method: "GET",
            url: this.mobileListUrl(context),
            anonymous: true,
            timeout: 10000,
            headers: {
              Accept: "text/html,application/xhtml+xml",
              "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
            },
            onload: (response) => {
              if (response.status < 200 || response.status >= 300) {
                finish(rejectRequest, new Error(`HTTP ${response.status}`));
                return;
              }
              try {
                finish(resolveRequest, AutomatedRequestCoordinator.requireNonEmpty(response.responseText));
              } catch (error) {
                finish(rejectRequest, error);
              }
            },
            onerror: () => finish(rejectRequest, new Error("모바일 개념글 요청 실패")),
            ontimeout: () => finish(rejectRequest, new Error("모바일 개념글 요청 시간 초과")),
            onabort: () => finish(rejectRequest, AutomatedRequestCoordinator.abortError()),
          });
          if (signal.aborted) abort();
        });
      }, {
        force,
        navigationGapMs,
        shouldRun: force || skipDueCheck
          ? null
          : () => Date.now() - this.lastActivityAt(context) >= this.intervalMs,
      });
      conceptListRequestKey = context.galleryKey;
      conceptListRequest = request.finally(() => {
        if (conceptListRequest !== sharedRequest) return;
        conceptListRequest = null;
        conceptListRequestKey = "";
      });
      const sharedRequest = conceptListRequest;
      return sharedRequest;
    },

    feedCacheKey(context) {
      return `${this.keyPrefix(context)}:feed`;
    },

    cachedFeed(context) {
      const cached = GM_getValue(this.feedCacheKey(context), null);
      if (!cached || !Array.isArray(cached.posts)) return null;
      return {
        savedAt: Number(cached.savedAt) || 0,
        posts: cached.posts.filter((post) => post && /^\d+$/.test(String(post.id)) && post.title && post.url),
      };
    },

    freshCachedFeed(context) {
      const cached = this.cachedFeed(context);
      if (!cached?.savedAt) return null;
      const age = Date.now() - cached.savedAt;
      return age >= 0 && age < CONCEPT_FEED_CACHE_TTL_MS ? cached : null;
    },

    publishFeed(context, posts) {
      const feed = { savedAt: Date.now(), posts: posts.slice(0, 12) };
      GM_setValue(this.feedCacheKey(context), feed);
      document.dispatchEvent(new CustomEvent("dcui:concept-feed", {
        detail: {
          galleryKey: context.galleryKey,
          posts: feed.posts,
          status: feed.posts.length ? "ready" : "empty",
        },
      }));
      return feed;
    },

    publishCachedFeed(context) {
      const cached = this.freshCachedFeed(context);
      if (!cached) return null;
      document.dispatchEvent(new CustomEvent("dcui:concept-feed", {
        detail: {
          galleryKey: context.galleryKey,
          posts: cached.posts,
          status: cached.posts.length ? "ready" : "empty",
        },
      }));
      return cached;
    },

    publishFeedError(context) {
      document.dispatchEvent(new CustomEvent("dcui:concept-feed", {
        detail: { galleryKey: context.galleryKey, posts: [], status: "error" },
      }));
    },

    async loadFeed(context) {
      const cached = this.freshCachedFeed(context);
      if (cached) this.publishCachedFeed(context);
      if (cached) return cached.posts;
      try {
        const html = await this.requestList(context, { skipDueCheck: true, navigationGapMs: 250 });
        if (html === undefined) return cached?.posts || [];
        const scan = this.scanPostIds(html);
        if (!scan.fragment) throw new Error("개념글 목록을 찾지 못했습니다.");
        const posts = scan.ids.length ? this.parsePosts(scan, context) : [];
        if (scan.ids.length && posts.length === 0) throw new Error("개념글 목록을 찾지 못했습니다.");
        this.publishFeed(context, posts);
        return posts;
      } catch (error) {
        if (error?.name === "EmptyAutomatedResponseError") {
          console.warn("[DC 자동 요청] 빈 응답으로 모든 자동 요청을 중지했습니다.");
        } else if (error?.name !== "AbortError") {
          console.debug("[DC 최신 개념글] 확인 실패", error);
        }
        if (!cached) this.publishFeedError(context);
        return cached?.posts || [];
      }
    },

    attributeValue(markup, name) {
      const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = markup.match(new RegExp(`\\s${escapedName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
      return match ? (match[1] ?? match[2] ?? match[3] ?? "") : "";
    },

    hasClass(markup, className) {
      return this.attributeValue(markup, "class").split(/\s+/).includes(className);
    },

    fragmentByClass(html, tagNames, className) {
      const tags = tagNames.join("|");
      const openerPattern = new RegExp(`<(${tags})\\b[^>]*>`, "gi");
      for (const match of html.matchAll(openerPattern)) {
        if (!this.hasClass(match[0], className)) continue;
        const tagName = match[1].toLowerCase();
        const tagPattern = new RegExp(`<\\/?${tagName}\\b[^>]*>`, "gi");
        tagPattern.lastIndex = match.index + match[0].length;
        let depth = 1;
        for (const tagMatch of html.matchAll(tagPattern)) {
          depth += /^<\//.test(tagMatch[0]) ? -1 : 1;
          if (depth !== 0) continue;
          return html.slice(match.index, tagMatch.index + tagMatch[0].length);
        }
        return "";
      }
      return "";
    },

    scanPostIds(html) {
      const mobileFragment = this.fragmentByClass(html, ["ul", "div"], "gall-detail-lst");
      if (mobileFragment) {
        const ids = [];
        const seen = new Set();
        for (const match of mobileFragment.matchAll(/<a\b[^>]*>/gi)) {
          const opener = match[0];
          if (!this.hasClass(opener, "lt")) continue;
          const href = this.attributeValue(opener, "href").replace(/&amp;/gi, "&");
          const id = href.match(/\/(\d+)\/?(?:[?#]|$)/)?.[1] || "";
          if (!id || seen.has(id)) continue;
          seen.add(id);
          ids.push(id);
        }
        return { fragment: mobileFragment, ids };
      }

      const desktopFragment = this.fragmentByClass(html, ["table"], "gall_list");
      if (!desktopFragment) return { fragment: "", ids: [] };
      const ids = [];
      const seen = new Set();
      for (const match of desktopFragment.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
        const row = match[0];
        const opener = row.match(/^<tr\b[^>]*>/i)?.[0] || "";
        if (!this.hasClass(opener, "ub-content")) continue;
        if (this.attributeValue(opener, "data-type") === "icon_notice") continue;
        const id = this.attributeValue(opener, "data-no");
        if (!/^\d+$/.test(id) || seen.has(id)) continue;
        if (!/class\s*=\s*(?:"[^"]*\bgall_tit\b[^"]*"|'[^']*\bgall_tit\b[^']*')[\s\S]*?<a\b[^>]*href\s*=\s*(?:"[^"]*\/board\/view[^\"]*"|'[^']*\/board\/view[^']*')/i.test(row)) continue;
        seen.add(id);
        ids.push(id);
      }
      return { fragment: desktopFragment, ids };
    },

    parsePosts(scan, context) {
      let fragmentHash = 2166136261;
      for (let index = 0; index < scan.fragment.length; index += 1) {
        fragmentHash ^= scan.fragment.charCodeAt(index);
        fragmentHash = Math.imul(fragmentHash, 16777619);
      }
      const fingerprint = `${scan.fragment.length}:${fragmentHash >>> 0}`;
      if (conceptParsedKey === context.galleryKey && conceptParsedFingerprint === fingerprint) {
        return conceptParsedPosts.map((post) => ({ ...post }));
      }
      const template = document.createElement("template");
      template.innerHTML = scan.fragment;
      const root = template.content;
      conceptAlarmParseCount += 1;
      const posts = [];
      const seen = new Set();

      const countText = (value) => cleanText(value).replace(/[^\d]/g, "") || "0";
      const addPost = (id, title, url, recommendCount = "0", commentCount = "0") => {
        if (!/^\d+$/.test(id) || !title || seen.has(id)) return;
        seen.add(id);
        posts.push({
          id,
          title,
          url,
          recommendCount: countText(recommendCount),
          commentCount: countText(commentCount),
        });
      };

      try {
        for (const link of root.querySelectorAll(".gall-detail-lst .gall-detail-lnktb > a.lt")) {
          const mobileUrl = new URL(link.getAttribute("href"), "https://m.dcinside.com/");
          const id = mobileUrl.pathname.match(/\/(\d+)\/?$/)?.[1] || "";
          const title = cleanText(link.querySelector(".subjectin")?.textContent || link.textContent);
          const row = link.closest(".gall-detail-lnktb");
          const recommend = [...link.querySelectorAll(".ginfo li")]
            .find((item) => cleanText(item.textContent).startsWith("추천"));
          const comments = row?.querySelector(":scope > a.rt .ct");
          addPost(
            id,
            title,
            this.desktopPostUrl(context, id),
            recommend?.querySelector("span")?.textContent || recommend?.textContent,
            comments?.textContent,
          );
        }

        for (const row of root.querySelectorAll("table.gall_list tr.ub-content[data-no]")) {
          const id = cleanText(row.getAttribute("data-no"));
          if (row.dataset.type === "icon_notice") continue;
          const link = row.querySelector('.gall_tit a[href*="/board/view"]');
          if (!link) continue;
          const titleNode = link.cloneNode(true);
          titleNode.querySelectorAll(".blind, .icon_img, .sp_img, .reply_numbox, .reply_num").forEach((node) => node.remove());
          const title = cleanText(titleNode.textContent);
          titleNode.replaceChildren();
          addPost(
            id,
            title,
            new URL(link.getAttribute("href"), context.urls.concept).href,
            row.querySelector(".gall_recommend")?.textContent,
            row.querySelector(".reply_num")?.textContent,
          );
        }
        conceptParsedKey = context.galleryKey;
        conceptParsedFingerprint = fingerprint;
        conceptParsedPosts = posts.map((post) => ({ ...post }));
        return posts;
      } finally {
        root.replaceChildren();
        conceptAlarmRetainedParseNodes = root.childNodes.length;
      }
    },

    desktopPostUrl(context, postId) {
      const url = new URL(context.urls.list);
      const listNum = url.searchParams.get("list_num");
      url.pathname = url.pathname.replace(/\/lists\/?$/, "/view/");
      url.search = "";
      url.searchParams.set("id", context.galleryId);
      url.searchParams.set("no", postId);
      url.searchParams.set("exception_mode", "recommend");
      if (listNum) url.searchParams.set("list_num", listNum);
      url.searchParams.set("page", "1");
      return url.href;
    },

    notify(post, _context) {
      this.showToast(post);
    },

    showToast(post) {
      this.injectStyle();
      const list = document.querySelector(".alarm_layer .alarm_layer_list");
      let stack = list?.closest(".alarm_layer") || document.querySelector(".alarmPopup.pop_wrap.alarm");
      if (!stack) {
        stack = document.createElement("div");
        stack.className = "alarmPopup pop_wrap alarm";
        stack.style.cssText = "right:30px;bottom:30px";
        document.body.append(stack);
      }
      const row = document.createElement(list ? "li" : "div");
      row.className = "pop_content one_noticewrap dcui-concept-notice";
      const link = document.createElement("a");
      link.className = "dc-concept-alarm-toast";
      link.href = post.url;
      link.textContent = `[개념글] ${post.title}`;
      link.insertAdjacentHTML("afterbegin", '<span class="new" aria-hidden="true"><em class="sp_img icon_new"></em></span>');
      link.title = post.title;
      const close = document.createElement("button");
      close.type = "button";
      close.className = "poply_close";
      close.innerHTML = '<span class="blind">개념글 알림 닫기</span><em class="sp_img icon_blueclose"></em>';
      row.append(link, close);
      if (list) {
        this.showLayerNotice(stack, list, row, close);
        return;
      }
      stack.prepend(row);
      stack.style.display = "block";
      for (const old of [...stack.querySelectorAll(":scope > .one_noticewrap")].slice(3)) old.remove();
      this.animateNotice(row, close, () => {
        if (!stack.querySelector(".one_noticewrap")) stack.style.display = "none";
      });
    },

    animateNotice(row, close, onDismiss) {
      const fadeIn = 1000;
      const hold = 10000;
      const fadeOut = 300;
      const duration = fadeIn + hold + fadeOut;
      const animation = row.animate([
        { opacity: 0, easing: "ease-out" },
        { opacity: 1, offset: fadeIn / duration },
        { opacity: 1, offset: (fadeIn + hold) / duration, easing: "ease-in" },
        { opacity: 0 },
      ], { duration, fill: "both" });
      const pause = () => {
        animation.pause();
        animation.currentTime = Math.max(fadeIn, Math.min(animation.currentTime, fadeIn + hold));
      };
      let hovered = row.matches(":hover");
      row.addEventListener("mouseenter", () => {
        hovered = true;
        pause();
      });
      row.addEventListener("mouseleave", () => {
        hovered = false;
        if (!row.matches(":focus-within")) animation.play();
      });
      row.addEventListener("focusin", pause);
      row.addEventListener("focusout", event => {
        if (!hovered && !row.contains(event.relatedTarget)) animation.play();
      });
      if (hovered) pause();
      const dismiss = () => {
        animation.onfinish = null;
        animation.cancel();
        row.remove();
        onDismiss();
      };
      animation.onfinish = dismiss;
      close.addEventListener("click", dismiss);
      return dismiss;
    },

    showLayerNotice(stack, list, row, close) {
      const nativeKey = item => {
        const link = item.querySelector("a");
        return JSON.stringify([link?.dataset.no, link?.href, item.textContent]);
      };
      if (!this.layers.has(list)) {
        const notices = new Map();
        const more = stack.querySelector(".comment_more");
        const count = stack.querySelector(".alarm_layer_more_n");
        const clear = stack.querySelector(".alarm_layer_alldel");
        const sync = () => {
          observer.disconnect();
          const nativeRows = [...list.children].filter(item => !notices.has(item));
          for (const [notice, { older }] of [...notices].reverse()) {
            if (notice.parentNode === list) continue;
            const next = nativeRows.find(item => older.has(nativeKey(item)));
            list.insertBefore(notice, next || null);
          }
          const total = list.childElementCount;
          const extra = Math.max(0, total - (notices.size ? 3 : 2));
          stack.classList.toggle("dcui-has-concept", notices.size > 0);
          stack.classList.toggle("single", total === 1);
          if (more) more.style.display = extra ? "" : "none";
          if (count) count.textContent = String(extra);
          if (!total || stack.style.display === "none") stack.style.display = total ? "block" : "none";
          if (notices.size) observer.observe(list, { childList: true });
          else {
            clear?.removeEventListener("click", dismissAll);
            this.layers.delete(list);
          }
        };
        const observer = new MutationObserver(sync);
        const dismissAll = () => {
          for (const { dismiss } of [...notices.values()]) dismiss();
        };
        clear?.addEventListener("click", dismissAll);
        this.layers.set(list, { notices, sync });
      }
      const { notices, sync } = this.layers.get(list);
      const dismiss = this.animateNotice(row, close, () => {
        notices.delete(row);
        sync();
      });
      const older = new Set([...list.children].filter(item => !notices.has(item)).map(nativeKey));
      notices.set(row, { dismiss, older });
      list.prepend(row);
      if (notices.size > 3) notices.values().next().value.dismiss();
      sync();
    },

    layers: new WeakMap(),

    injectStyle() {
      if (document.getElementById("dc-concept-alarm-style")) return;
      const style = document.createElement("style");
      style.id = "dc-concept-alarm-style";
      style.textContent = `
        .alarm .dcui-concept-notice {
          position: relative; max-width: calc(100vw - 60px);
        }
        .alarm .dc-concept-alarm-toast {
          display: block; min-width: 0; width: 378px; max-width: calc(100% - 22px);
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .pop_wrap.type3.alarm_layer.dcui-has-concept:not(.single),
        .alarmPopup.alarm:has(> .dcui-concept-notice):has(> .one_noticewrap ~ .one_noticewrap) {
          border: solid #29367c !important; border-width: 2px 1px 1px !important;
        }
        .alarmPopup.alarm:has(> .dcui-concept-notice):has(> .one_noticewrap ~ .one_noticewrap) > .one_noticewrap {
          border-width: 0 0 1px;
        }
        .alarm_layer.single.dcui-has-concept .alarm_layer_list > .dcui-concept-notice,
        .alarmPopup.alarm > .dcui-concept-notice:only-of-type {
          border: 2px solid #29367c !important;
        }
        .alarm_layer.dcui-has-concept .alarm_layer_list > li:nth-child(3) { display: flex; }
        .alarm_layer.dcui-has-concept { max-width: calc(100vw - 60px); }
        body:has(#dcui-recap-progress) :is(.alarmPopup,.alarm_layer).alarm { bottom: 148px !important; }
        body:has(#dcui-recap-progress[data-compact]) :is(.alarmPopup,.alarm_layer).alarm { bottom: 62px !important; }
      `;
      document.documentElement.appendChild(style);
    },
  });

  const FeaturedPostsView = Object.freeze({
    maxItems: 7,

    mount(context) {
      const conceptActive = new URL(location.href).searchParams.get("exception_mode") === "recommend";
      if (context.pageType === "list" && !context.isRealtimeBest) this.injectStyle();
      if (context.pageType !== "list" || conceptActive || context.isRealtimeBest) {
        document.getElementById("dcui-featured-posts")?.remove();
        return null;
      }
      let section = document.getElementById("dcui-featured-posts");
      if (section) return section;

      section = document.createElement("section");
      section.id = "dcui-featured-posts";
      section.setAttribute("aria-label", "실시간 베스트와 최신 개념글");
      section.innerHTML = `
        <div class="dcui-featured-column dcui-featured-realtime">
          <h3><a data-role="realtimeHeading">실시간 베스트</a></h3>
          <ul data-role="realtimeList"></ul>
        </div>
        <div class="dcui-featured-column dcui-featured-concept">
          <h3><a data-role="conceptHeading"></a></h3>
          <ul data-role="conceptList"><li class="dcui-featured-status">개념글을 불러오는 중입니다.</li></ul>
        </div>
      `;
      this.renderRealtime(section);
      this.renderHeading(section, context);
      let conceptRendered = false;
      const renderConceptOnce = (posts, status = posts.length ? "ready" : "loading") => {
        if (conceptRendered) return false;
        if (posts.length) {
          this.renderConcept(section, posts);
        } else if (status === "empty") {
          this.renderConceptStatus(section, "등록된 개념글이 없습니다.");
        } else if (status === "error") {
          this.renderConceptStatus(section, "개념글을 불러오지 못했습니다.");
        } else {
          return false;
        }
        conceptRendered = true;
        document.removeEventListener("dcui:concept-feed", onConceptFeed);
        return true;
      };
      const onConceptFeed = (event) => {
        if (event.detail?.galleryKey !== context.galleryKey) return;
        renderConceptOnce(event.detail.posts || [], event.detail.status);
      };
      document.addEventListener("dcui:concept-feed", onConceptFeed);
      const cached = ConceptAlarmController.freshCachedFeed(context);
      if (cached) renderConceptOnce(cached.posts, cached.posts.length ? "ready" : "empty");
      ConceptAlarmController.loadFeed(context);
      return section;
    },

    renderHeading(section, context) {
      const heading = section.querySelector('[data-role="conceptHeading"]');
      if (!heading) return;
      const galleryName = cleanText(DcAdapter.galleryTitle()?.textContent)
        .replace(/\s*(?:(?:미니|마이너|인물)\s*)?갤러리\s*(?:미니|마이너|인물)?\s*$/, "")
        || context.galleryId;
      heading.href = context.urls.concept;
      heading.textContent = `${galleryName} 최신 개념글`;
    },

    realtimeLinks() {
      const source = document.querySelector(".r_timebest");
      if (!source) return [];
      const heading = source.querySelector("header .tit a, h3 a");
      const candidates = [
        ...source.querySelectorAll(".rcont_imgtxt_box > .txt a[href]"),
        ...source.querySelectorAll(".rcontimg_box a.inner[href]"),
      ];
      const seen = new Set();
      const links = [];
      for (const link of candidates) {
        const title = cleanText(link.querySelector("strong")?.textContent || link.textContent);
        const href = link.href;
        if (!title || !href || seen.has(href)) continue;
        seen.add(href);
        links.push({ title, href });
        if (links.length >= this.maxItems) break;
      }
      return { heading, links };
    },

    renderRealtime(section) {
      const feed = this.realtimeLinks();
      const heading = section.querySelector('[data-role="realtimeHeading"]');
      const list = section.querySelector('[data-role="realtimeList"]');
      if (!list) return;
      if (feed?.heading?.href) heading.href = feed.heading.href;
      list.replaceChildren();
      for (const post of feed?.links || []) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.className = "dcui-featured-title";
        link.href = post.href;
        link.textContent = post.title;
        link.title = post.title;
        item.appendChild(link);
        list.appendChild(item);
      }
      if (!list.childElementCount) {
        const empty = document.createElement("li");
        empty.className = "dcui-featured-status";
        empty.textContent = "표시할 실시간 베스트가 없습니다.";
        list.appendChild(empty);
      }
    },

    renderConcept(section, posts) {
      const list = section.querySelector('[data-role="conceptList"]');
      if (!list) return;
      list.replaceChildren();
      for (const post of posts.slice(0, this.maxItems)) {
        const item = document.createElement("li");
        const title = document.createElement("a");
        title.className = "dcui-featured-title";
        title.href = post.url;
        title.textContent = post.title;
        title.title = post.title;

        const comments = document.createElement("a");
        comments.className = "dcui-featured-comments";
        const commentUrl = new URL(post.url, location.href);
        commentUrl.hash = "focus_cmt";
        comments.href = commentUrl.href;
        comments.textContent = String(post.commentCount || "0");
        comments.setAttribute("aria-label", `댓글 ${post.commentCount || "0"}개`);

        const recommends = document.createElement("span");
        recommends.className = "dcui-featured-recommends";
        recommends.textContent = String(post.recommendCount || "0");
        recommends.setAttribute("aria-label", `추천 ${post.recommendCount || "0"}개`);
        item.append(title, comments, recommends);
        list.appendChild(item);
      }
      if (!list.childElementCount) {
        this.renderConceptStatus(section, "등록된 개념글이 없습니다.");
      }
    },

    renderConceptStatus(section, message) {
      const list = section.querySelector('[data-role="conceptList"]');
      if (!list) return;
      const status = document.createElement("li");
      status.className = "dcui-featured-status";
      status.textContent = message;
      list.replaceChildren(status);
    },

    injectStyle() {
      if (document.getElementById("dcui-featured-posts-style")) return;
      const style = document.createElement("style");
      style.id = "dcui-featured-posts-style";
      style.textContent = `
        #dcui-featured-posts { display: none; }
        html.dcui-enabled #dcui-featured-posts {
          display: grid;
          box-sizing: border-box;
          width: 100%;
          grid-template-columns: 49% 49%;
          column-gap: 2%;
          margin: 0 0 12px;
          padding: 0 13px 10px;
          border: 0;
          background: var(--dcui-color-surface);
          font-family: Arial, "Malgun Gothic", sans-serif;
        }
        html.dcui-enabled #container:has(#dcui-featured-posts) {
          margin-top: 5px !important;
        }
        html.dcui-enabled.dcui-gallery-major #gall_top_recom {
          display: none !important;
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-column {
          min-width: 0;
        }
        html.dcui-enabled #dcui-featured-posts h3 {
          height: 27px;
          margin: 0;
          border: 0;
          font-size: 16px;
          line-height: 26px;
        }
        html.dcui-enabled.dcui-featured-hidden #dcui-featured-posts {
          display: none !important;
        }
        html.dcui-enabled #dcui-featured-posts h3 a {
          color: var(--dcui-color-nav);
          font-weight: 700;
          text-decoration: none;
        }
        html.dcui-enabled #dcui-featured-posts h3 a:hover,
        html.dcui-enabled #dcui-featured-posts h3 a:focus-visible {
          text-decoration: underline;
        }
        html.dcui-enabled #dcui-featured-posts ul {
          margin: 5px 0 0;
          padding: 0;
          list-style: none;
        }
        html.dcui-enabled #dcui-featured-posts li {
          display: flex;
          box-sizing: border-box;
          min-width: 0;
          height: 22px;
          align-items: center;
          gap: 6px;
          padding: 2px 0 3px;
          font-size: 12px;
          line-height: 17px;
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-title {
          display: block;
          min-width: 0;
          flex: 1 1 auto;
          overflow: hidden;
          color: var(--dcui-color-featured-title);
          text-overflow: ellipsis;
          white-space: nowrap;
          text-decoration: none;
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-title:visited {
          color: var(--dcui-color-featured-visited);
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-title::before {
          content: "·";
          margin-right: 5px;
          color: var(--dcui-color-faint);
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-title:hover,
        html.dcui-enabled #dcui-featured-posts .dcui-featured-title:focus-visible {
          color: var(--dcui-color-nav);
          text-decoration: underline;
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-comments,
        html.dcui-enabled #dcui-featured-posts .dcui-featured-recommends {
          flex: 0 0 auto;
          font-size: 11px;
          text-decoration: none;
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-comments {
          color: var(--dcui-color-link-bright);
          font-weight: 700;
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-comments::before {
          content: "[";
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-comments::after {
          content: "]";
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-recommends {
          min-width: 25px;
          color: var(--dcui-color-muted);
          text-align: right;
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-recommends::before {
          content: "▲";
          margin-right: 2px;
          color: var(--dcui-color-faint);
          font-size: 8px;
        }
        html.dcui-enabled #dcui-featured-posts .dcui-featured-status {
          color: var(--dcui-color-faint);
        }
      `;
      document.documentElement.appendChild(style);
    },
  });

  const ShellView = Object.freeze({
    mount(context) {
      const siteRoot = DcAdapter.siteRoot();
      const contentWrap = DcAdapter.contentWrap();
      const container = DcAdapter.container();
      const leftContent = DcAdapter.leftContent();
      if (!siteRoot || !contentWrap || !container || !leftContent) return null;

      const existing = document.getElementById("dcui-shell");
      if (existing) return this.elements(existing, document.getElementById("dcui-sidebar"));

      const originalLoginLink = DcAdapter.loginLink();
      const shell = document.createElement("header");
      shell.id = "dcui-shell";
      shell.innerHTML = `
        <div class="dcui-utility">
          <div class="dcui-inner">
            <p>CONNECTING HEARTS! 디시인사이드입니다.</p>
            <nav aria-label="사용자 메뉴">
              <a data-role="myInfo">내 정보</a>
              <a data-role="myPosts">내 글</a>
              <a data-role="myComments">내 댓글</a>
              <a data-role="login">로그인</a>
              <div class="dcui-native-dark-mode-mount" data-role="nativeDarkModeMount"></div>
              <div class="dcui-theme-toggle-mount" data-role="themeToggleMount"></div>
            </nav>
          </div>
        </div>
        <div class="dcui-brand-row dcui-inner">
          <div class="dcui-brand-slot" data-role="brandSlot">
            <a class="dcui-brand dcui-brand-fallback" data-role="listLink">
              <strong>디시인사이드</strong><span>dcinside.com</span>
            </a>
          </div>
          <div class="dcui-search-slot" data-role="searchSlot"></div>
        </div>
        <div class="dcui-nav-bar">
          <nav class="dcui-inner" aria-label="갤러리 메뉴">
            <div class="dcui-gallery-menu">
              <a class="dcui-active" data-role="galleryHome">갤러리</a>
            </div>
            <a data-role="minorHome">마이너갤</a>
            <a data-role="miniHome">미니갤</a>
            <a data-role="personHome">인물갤</a>
          </nav>
        </div>
      `;

      const loginLink = shell.querySelector('[data-role="login"]');
      loginLink.href = originalLoginLink?.href || "https://sign.dcinside.com/login";
      loginLink.textContent = cleanText(originalLoginLink?.textContent) || "로그인";
      shell.querySelector('[data-role="listLink"]').href = context.urls.list;
      shell.querySelector('[data-role="galleryHome"]').href = new URL("/", context.urls.galleryHome).href;
      shell.querySelector('[data-role="minorHome"]').href = new URL("/m", context.urls.galleryHome).href;
      shell.querySelector('[data-role="miniHome"]').href = new URL("/n", context.urls.galleryHome).href;
      shell.querySelector('[data-role="personHome"]').href = new URL("/p", context.urls.galleryHome).href;
      shell.querySelectorAll(".dcui-nav-bar > nav > a, .dcui-gallery-menu > a")
        .forEach((link) => link.classList.remove("dcui-active"));
      const activeNavRole = {
        major: "galleryHome",
        minor: "minorHome",
        mini: "miniHome",
        person: "personHome",
      }[context.galleryType] || "galleryHome";
      shell.querySelector(`[data-role="${activeNavRole}"]`)?.classList.add("dcui-active");

      const originalLogo = DcAdapter.logo();
      if (originalLogo) {
        originalLogo.classList.add("dcui-brand", "dcui-native-logo");
        const brandSlot = shell.querySelector('[data-role="brandSlot"]');
        // The SVG wordmark's native pseudo-elements are scoped to .dchead.
        if (originalLogo.classList.contains("dclogo")) brandSlot.classList.add("dchead");
        brandSlot.replaceChildren(originalLogo);
      }

      const isLoggedIn = Boolean(DcAdapter.loginBox()?.querySelector(".btn_inout.logout"))
        || cleanText(originalLoginLink?.textContent).includes("로그아웃");
      if (isLoggedIn) {
        const nativeLogout = DcAdapter.loginBox()?.querySelector(".btn_inout.logout");
        loginLink.textContent = "로그아웃";
        if (nativeLogout?.href) loginLink.href = nativeLogout.href;
      }
      const gallogBase = DcAdapter.ownGallogUrl().replace(/\/$/, "");
      if (isLoggedIn && gallogBase.startsWith('https://gallog.dcinside.com/')) {
        mountRecapProgress(recapBackground(gallogBase.split('/').at(-1)));
      }
      shell.querySelector('[data-role="myInfo"]').href = gallogBase || "https://gallog.dcinside.com/";
      shell.querySelector('[data-role="myPosts"]').href = `${gallogBase}/posting`;
      shell.querySelector('[data-role="myComments"]').href = `${gallogBase}/comment`;
      for (const link of shell.querySelectorAll('[data-role="myInfo"], [data-role="myPosts"], [data-role="myComments"]')) {
        link.hidden = !isLoggedIn;
      }

      this.mountNativeDarkMode(shell);
      ThemeController.mountScreenToggle(shell.querySelector('[data-role="themeToggleMount"]'));

      const searchWrap = DcAdapter.searchWrap();
      if (searchWrap) {
        const searchInput = searchWrap.querySelector('input[type="text"], input:not([type])');
        if (searchInput) searchInput.placeholder = "게시판명 & 통합검색";
        shell.querySelector('[data-role="searchSlot"]').appendChild(searchWrap);
      }
      const visitHistory = document.getElementById("visit_history");
      siteRoot.insertBefore(shell, visitHistory || contentWrap);
      GalleryStripView.mount(siteRoot, shell, visitHistory || contentWrap);

      let rightContent = DcAdapter.rightContent();
      if (!rightContent) {
        rightContent = document.createElement("section");
        rightContent.className = "right_content dcui-created-right-content";
        container.insertBefore(rightContent, leftContent.nextSibling);
      }

      const sidebar = document.createElement("aside");
      sidebar.id = "dcui-sidebar";
      sidebar.innerHTML = `
        <section class="dcui-side-card dcui-hotkeys">
          <div class="dcui-side-title">
            <strong>단축키</strong>
          </div>
          <ul data-role="shortcutList">
            <li><kbd>alt+c</kbd><a href="#" data-role="sideComment">댓글 쓰기</a></li>
            <li><kbd>alt+w</kbd><a data-role="sideWrite">글 쓰기</a></li>
            <li><kbd>alt+q</kbd><button type="button" data-role="sideRegister">댓글 등록</button></li>
            <li><kbd>e</kbd><a href="#dcui-shell">상단으로</a></li>
            <li><kbd>d</kbd><a href="#footer">하단으로</a></li>
            ${context.pageType === "view" ? '<li><kbd>c</kbd><a href="#" data-role="sideComments">댓글로</a></li>' : ""}
            <li><kbd>s</kbd><a href="#" data-role="sidePrevious">이전</a></li>
            <li><kbd>f</kbd><a href="#" data-role="sideNext">다음</a></li>
            <li><kbd>q</kbd><a data-role="sideMain">메인</a></li>
            <li><kbd>w</kbd><a data-role="sideConcept">개념글</a></li>
          </ul>
        </section>
      `;
      const settings = this.mountGallerySettings(sidebar);
      this.mountNativeAlarm(sidebar, loginLink);
      if (settings) {
        const refreshPins = mountSettingsPins(settings.card, settings.list);
        mountSettingsManager(settings.card, settings.controls, settings.refresh, refreshPins);
      }
      const conceptShortcut = sidebar.querySelector('[data-role="sideConcept"]');
      const writeShortcut = sidebar.querySelector('[data-role="sideWrite"]');
      if (context.isRealtimeBest) {
        conceptShortcut?.closest("li")?.remove();
        writeShortcut?.closest("li")?.remove();
      } else {
        conceptShortcut.href = context.urls.concept;
        writeShortcut.href = context.urls.write;
      }
      sidebar.querySelector('[data-role="sideMain"]').href = context.urls.list;
      this.mountFavoriteShortcuts(sidebar);
      rightContent.prepend(sidebar);
      this.bindShortcuts(context, sidebar);
      if (context.pageType === "view") this.pruneNativeViewRail(rightContent, sidebar);

      this.injectStyle();
      const elements = this.elements(shell, sidebar);
      return elements;
    },

    pruneNativeViewRail(rightContent, sidebar) {
      rightContent.replaceChildren(sidebar);
      const removeResidue = () => {
        for (const node of document.querySelectorAll("#login_box, .rightbanner1, .r_timebest, .r_dcmedia, .r_recommend")) {
          if (node.closest("#dcui-shell, #dcui-sidebar")) continue;
          const nativeRail = node.closest(".right_content");
          if (nativeRail && !nativeRail.contains(sidebar)) {
            nativeRail.remove();
            continue;
          }
          const article = node.closest("article");
          if (article && /r_(?:timebest|dcmedia|recommend)/.test(node.className)) article.remove();
          else node.remove();
        }
      };
      removeResidue();
      if (typeof MutationObserver !== "function") return;
      const observer = new MutationObserver(removeResidue);
      observer.observe(document.body, { childList: true, subtree: true });
      window.setTimeout(() => observer.disconnect(), 5000);
    },

    mountGallerySettings(sidebar) {
      const settingButton = document.querySelector("#issue_setting, .gall_issuebox .issue_setting");
      const bundle = settingButton?.closest(".bundle");
      if (!settingButton || !bundle || sidebar.querySelector(".dcui-gallery-settings")) return null;

      const card = document.createElement("section");
      card.className = "dcui-side-card dcui-gallery-settings";
      card.innerHTML = `
        <div class="dcui-side-title">
          <strong>설정</strong>
          <button type="button" class="dcui-gallery-settings-toggle" aria-controls="dcui-gallery-settings-body">숨기기</button>
        </div>
        <div class="dcui-gallery-settings-body" id="dcui-gallery-settings-body"></div>
      `;
      const settingsBody = card.querySelector(".dcui-gallery-settings-body");
      const visibilityToggle = card.querySelector(".dcui-gallery-settings-toggle");
      const syncVisibility = (collapsed) => {
        card.classList.toggle("dcui-gallery-settings-collapsed", collapsed);
        settingsBody.hidden = collapsed;
        visibilityToggle.textContent = collapsed ? "보이기" : "숨기기";
        visibilityToggle.setAttribute("aria-expanded", String(!collapsed));
      };
      syncVisibility(GM_getValue(SETTINGS_COLLAPSED_KEY, true) !== false);
      visibilityToggle.addEventListener("click", () => {
        const collapsed = !card.classList.contains("dcui-gallery-settings-collapsed");
        if (collapsed) SettingsModalView.close();
        GM_setValue(SETTINGS_COLLAPSED_KEY, collapsed);
        syncVisibility(collapsed);
      });
      settingButton.classList.add("dcui-gallery-settings-button");
      bundle.classList.add("dcui-gallery-settings-bundle");
      const settingList = bundle.querySelector(".setting_list");
      settingList?.classList.add("dcui-gallery-settings-list");
      if (settingList) settingList.style.display = "block";
      const settings = CustomSettingsController.mount(settingList);
      this.ensureNativeSettingsAnchor();
      card.querySelector(".dcui-gallery-settings-body").appendChild(bundle);
      sidebar.querySelector(".dcui-hotkeys")?.insertAdjacentElement("afterend", card);
      SettingsModalView.mount(card);
      return settings && {card, ...settings};
    },

    mountFavoriteShortcuts(sidebar) {
      let emptyConfirmationTimer = 0;
      const card = sidebar.querySelector(".dcui-hotkeys");
      const normalizeFavorites = (favorites) => (Array.isArray(favorites) ? favorites : [])
        .flatMap((favorite) => {
          const name = cleanText(favorite?.name);
          const href = favorite?.href ? galleryBoardHref(String(favorite.href)) : "";
          return name && href ? [{ name, href }] : [];
        })
        .slice(0, 10);
      const render = (favoriteLinks) => {
        const list = sidebar.querySelector('[data-role="shortcutList"]');
        if (!list) return;
        list.querySelectorAll(".dcui-favorite-shortcut").forEach((item) => item.remove());
        const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
        for (const [index, favorite] of (favoriteLinks || []).slice(0, keys.length).entries()) {
          const item = document.createElement("li");
          item.className = "dcui-favorite-shortcut";
          item.dataset.shortcutKey = keys[index];
          const key = document.createElement("kbd");
          key.textContent = keys[index];
          const link = document.createElement("a");
          link.href = galleryBoardHref(favorite.href);
          link.dataset.role = `sideFavorite${index + 1}`;
          link.textContent = favorite.name;
          link.title = favorite.name;
          item.append(key, link);
          list.appendChild(item);
        }
      };
      let cachedFavorites = normalizeFavorites(GM_getValue(FAVORITE_SHORTCUT_CACHE_KEY, []));
      let cacheReady = GM_getValue(FAVORITE_SHORTCUT_CACHE_READY_KEY, false) === true;
      const revealCard = () => card?.classList.remove("dcui-hotkeys-favorites-pending");
      const applyFavorites = (favoriteLinks) => {
        const normalized = normalizeFavorites(favoriteLinks);
        if (normalized.length > 0) {
          window.clearTimeout(emptyConfirmationTimer);
          emptyConfirmationTimer = 0;
          cachedFavorites = normalized;
          cacheReady = true;
          GM_setValue(FAVORITE_SHORTCUT_CACHE_KEY, normalized);
          GM_setValue(FAVORITE_SHORTCUT_CACHE_READY_KEY, true);
          render(normalized);
          revealCard();
          return;
        }
        if (cachedFavorites.length === 0 && cacheReady) {
          render([]);
          revealCard();
          return;
        }
        if (emptyConfirmationTimer) return;
        emptyConfirmationTimer = window.setTimeout(() => {
          emptyConfirmationTimer = 0;
          const liveFavorites = normalizeFavorites(GalleryStripView.collectLinks([
            "#visit_history .bkmark_listbox a",
            "#visit_history .under_listbox.bkmark a",
          ]));
          if (liveFavorites.length > 0) {
            applyFavorites(liveFavorites);
            return;
          }
          cachedFavorites = [];
          cacheReady = true;
          GM_setValue(FAVORITE_SHORTCUT_CACHE_KEY, []);
          GM_setValue(FAVORITE_SHORTCUT_CACHE_READY_KEY, true);
          render([]);
          revealCard();
        }, 3200);
      };
      const strip = document.getElementById("dcui-gallery-strip");
      const initialFavorites = normalizeFavorites(strip?.__dcuiGalleryData?.favoriteLinks || GalleryStripView.collectLinks([
        "#visit_history .bkmark_listbox a",
        "#visit_history .under_listbox.bkmark a",
      ]));
      if (initialFavorites.length > 0) applyFavorites(initialFavorites);
      else {
        if (!cacheReady && cachedFavorites.length === 0) {
          card?.classList.add("dcui-hotkeys-favorites-pending");
        }
        render(cachedFavorites);
        applyFavorites([]);
      }
      document.addEventListener("dcui:favorites-updated", (event) => {
        applyFavorites(event.detail?.favoriteLinks || []);
      });
    },

    ensureNativeSettingsAnchor() {
      if (document.querySelector("#container header .gall_issuebox")) return;
      const container = document.querySelector("#container");
      if (!container || container.querySelector(".dcui-native-settings-anchor")) return;
      const anchor = document.createElement("header");
      anchor.className = "dcui-native-settings-anchor";
      anchor.innerHTML = '<span class="gall_issuebox"></span>';
      container.prepend(anchor);
    },

    mountNativeAlarm(sidebar, loginLink) {
      const nativeLink = DcAdapter.nativeAlarmLink();
      const nativePanel = DcAdapter.nativeAlarmPanel();
      const nativeSettings = document.getElementById("alarmConf");
      const card = document.createElement("section");
      card.className = "dcui-side-card dcui-native-alarm";
      card.innerHTML = `
        <div class="dcui-side-title">
          <strong>내 알림<em role="status" aria-atomic="true"></em></strong>
          <button type="button" data-role="nativeAlarm" aria-controls="dcui-alarm-body">보이기</button>
        </div>
        <div id="dcui-alarm-body" data-role="nativeAlarmMount" hidden></div>
      `;
      sidebar.querySelector(".dcui-hotkeys").after(card);
      const mount = card.querySelector('[data-role="nativeAlarmMount"]');
      const button = card.querySelector('[data-role="nativeAlarm"]');
      const indicator = card.querySelector("em");
      if (nativePanel) mount.appendChild(nativePanel);
      else if (loginLink.textContent === "로그인") {
        const login = loginLink.cloneNode(true);
        login.removeAttribute("data-role");
        mount.appendChild(login);
      } else return card.remove();
      if (nativeSettings) card.appendChild(nativeSettings);
      const settings = nativePanel?.querySelector(".btn_noti_setting");
      if (settings) button.before(settings);
      const removeAll = nativePanel?.querySelector(".btn_noti_alldel");
      if (removeAll) {
        removeAll.textContent = "모두 삭제";
        const readAll = document.createElement("button");
        readAll.type = "button";
        readAll.className = "dcui-alarm-read-all";
        readAll.textContent = "모두 읽음";
        removeAll.after(readAll);
        readAll.addEventListener("click", () => {
          const page = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
          this.markAlarmsRead(page, nativePanel, nativeLink);
        });
      }

      const list = nativePanel?.querySelector(".notice_list");
      let pending = Boolean(nativeLink?.querySelector(".icon_noti.new") && !list?.childElementCount);
      const syncUnread = (records = []) => {
        if (records.some(record => list?.contains(record.target))) pending = false;
        else if (records.length) pending = Boolean(nativeLink?.querySelector(".icon_noti.new"));
        const count = list?.querySelectorAll(":scope > li:has(.new)").length || 0;
        const value = !pending && count ? String(count) : "";
        if (indicator.textContent === value && indicator.classList.contains("icon_new") === pending) return;
        indicator.textContent = value;
        indicator.classList.toggle("sp_img", pending);
        indicator.classList.toggle("icon_new", pending);
        indicator.classList.toggle("dcui-has-native-alarm", Boolean(value));
        if (pending || value) {
          indicator.setAttribute("aria-label", pending ? "새 알림 있음" : `읽지 않은 알림 ${count}개`);
        } else indicator.removeAttribute("aria-label");
      };
      syncUnread();
      const observer = new MutationObserver(syncUnread);
      const watch = { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] };
      if (nativeLink) observer.observe(nativeLink, watch);
      if (list) {
        observer.observe(list, watch);
        list.addEventListener("click", event => {
          if (event.target.closest("button")) return;
          const row = event.target.closest("a")?.closest("li");
          if (row?.parentElement !== list) return;
          const marks = row.querySelectorAll(".new");
          if (marks.length) setTimeout(() => marks.forEach(mark => mark.remove()), 0);
        });
      }

      const selectPage = this.mountAlarmPager(nativePanel);
      const showList = (expanded, userAction) => {
        if (expanded) selectPage?.(1);
        mount.hidden = !expanded;
        button.textContent = expanded ? "숨기기" : "보이기";
        button.setAttribute("aria-expanded", String(expanded));
        if (nativeSettings) nativeSettings.style.display = "none";
        if (nativePanel) {
          if (expanded && userAction && nativePanel.style.display === "none") nativeLink?.click();
          nativePanel.style.display = expanded ? "block" : "none";
          nativePanel.classList.toggle("dcui-alarm-expanded", expanded);
        }
        if (userAction) GM_setValue(ALARM_COLLAPSED_KEY, !expanded);
      };
      showList(GM_getValue(ALARM_COLLAPSED_KEY, true) === false, false);
      button.addEventListener("click", () => {
        showList(mount.hidden, true);
      });
      nativePanel?.querySelector(".poply_bgblueclose")?.addEventListener("click", () => showList(false, true));
    },

    markAlarmsRead(page, panel, link) {
      const rows = [...panel.querySelectorAll(".notice_list > li")];
      if (!rows.length) return;
      const clearBadges = () => {
        for (const row of rows) row.querySelectorAll(".new").forEach(badge => badge.remove());
        link?.querySelector(".icon_noti.new")?.classList.remove("new");
        page.alarmClearNew?.();
      };
      if (page.alarm_srv?.on) {
        const keys = rows.map(row => row.dataset.k).filter(Boolean);
        if (!keys.length || typeof page.alarm_mark_set !== "function") return;
        page.alarm_mark_set("alarm_read", keys);
        clearBadges();
        return;
      }
      const storage = page.storage;
      if (!storage || typeof page.alarm_id !== "string") return;
      const key = "alarm_list" + page.alarm_id;
      storage.getItem(key, (_, raw) => {
        if (!raw || key !== "alarm_list" + page.alarm_id) return;
        let alarms;
        try { alarms = JSON.parse(raw); } catch { return; }
        if (!Array.isArray(alarms)) return;
        for (const alarm of alarms) {
          if (alarm && typeof alarm === "object") alarm.time = 0;
        }
        storage.setItem(key, JSON.stringify(alarms));
        clearBadges();
      });
    },

    mountAlarmPager(panel) {
      const list = panel?.querySelector(".notice_list");
      if (!list) return;
      const empty = panel.querySelector(".empty_box");
      if (empty) empty.textContent = "알림이 없습니다.";
      const pager = document.createElement("nav");
      pager.className = "dcui-alarm-pager";
      pager.setAttribute("aria-label", "알림 페이지");
      pager.innerHTML = `
        <button type="button"><span aria-hidden="true">‹</span> 이전</button>
        <span aria-current="page" aria-live="polite"></span>
        <button type="button">다음 <span aria-hidden="true">›</span></button>
      `;
      list.before(pager);
      const [previous, next] = pager.querySelectorAll("button");
      const current = pager.querySelector("[aria-current]");
      const pageSize = 5;
      let page = 1;
      const selectPage = requested => {
        const rows = list.querySelectorAll(":scope > li");
        const last = Math.max(1, Math.ceil(rows.length / pageSize));
        page = Math.max(1, Math.min(requested, last));
        current.textContent = String(page);
        previous.hidden = page === 1;
        next.hidden = page === last;
        rows.forEach((row, index) => {
          row.classList.toggle("dcui-alarm-offpage", Math.floor(index / pageSize) !== page - 1);
        });
      };
      previous.addEventListener("click", () => selectPage(page - 1));
      next.addEventListener("click", () => selectPage(page + 1));
      new MutationObserver(() => selectPage(page)).observe(list, { childList: true });
      selectPage(1);
      return selectPage;
    },

    mountNativeDarkMode(shell) {
      const mount = shell.querySelector('[data-role="nativeDarkModeMount"]');
      const nativeDarkMode = document.querySelector("#top > .dcheader .area_links > .darkmodebox, .dcheader .area_links > .darkmodebox");
      const nativeLink = nativeDarkMode?.querySelector(":scope > .darkonoff");
      if (!mount || !nativeDarkMode || !nativeLink) {
        if (mount) mount.hidden = true;
        return null;
      }
      if (!document.getElementById("dcui-native-dark-mode-anchor")) {
        const anchor = document.createElement("span");
        anchor.id = "dcui-native-dark-mode-anchor";
        anchor.hidden = true;
        nativeDarkMode.insertAdjacentElement("beforebegin", anchor);
      }
      nativeDarkMode.classList.add("dcui-native-dark-mode");
      mount.appendChild(nativeDarkMode);
      return nativeLink;
    },

    bindShortcuts(context, sidebar) {
      if (document.documentElement.dataset.dcuiShortcuts === "true") return;
      document.documentElement.dataset.dcuiShortcuts = "true";

      sidebar.querySelector('[data-role="sideComment"]')?.addEventListener("click", (event) => {
        event.preventDefault();
        const textarea = document.querySelector(".cmt_write_box textarea");
        textarea?.scrollIntoView({ behavior: "smooth", block: "center" });
        textarea?.focus({ preventScroll: true });
      });
      sidebar.querySelector('[data-role="sideComments"]')?.addEventListener("click", (event) => {
        event.preventDefault();
        document.querySelector(".dcui-comments")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      sidebar.querySelector('[data-role="sideRegister"]')?.addEventListener("click", () => {
        const submit = [...document.querySelectorAll(".cmt_write_box button")]
          .find((button) => cleanText(button.textContent).includes("등록"));
        submit?.click();
      });

      const previousShortcut = sidebar.querySelector('[data-role="sidePrevious"]');
      const nextShortcut = sidebar.querySelector('[data-role="sideNext"]');
      const syncDirectionalShortcuts = () => {
        this.configureDirectionalShortcuts(context, previousShortcut, nextShortcut);
      };
      syncDirectionalShortcuts();
      if (context.pageType === "list") {
        for (const shortcut of [previousShortcut, nextShortcut]) {
          shortcut?.addEventListener("click", (event) => {
            if (event.defaultPrevented || event.button !== 0
              || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            const allPager = document.querySelector('html.dcui-enabled [data-dcui-search-scope="all"] > #kakao_search .bottom_paging_box');
            if (allPager) {
              event.preventDefault();
              const current = Number(allPager.querySelector("em")?.textContent);
              this.openGlobalSearchPage(allPager, current + (shortcut === nextShortcut ? 1 : -1));
              return;
            }
            const targetHref = shortcut.getAttribute("href");
            if (!targetHref) return;
            const target = new URL(targetHref, location.href);
            const nativePage = [...document.querySelectorAll(".bottom_paging_box a[href]:not(.search_prev, .search_next)")]
              .find((link) => {
                const candidate = new URL(link.href, location.href);
                return candidate.origin === target.origin
                  && candidate.pathname.replace(/\/$/, "") === target.pathname.replace(/\/$/, "")
                  && ["id", "search_pos", "s_type", "s_keyword"].every(key =>
                    (candidate.searchParams.get(key) || "") === (target.searchParams.get(key) || ""))
                  && (candidate.searchParams.get("page") || "1") === (target.searchParams.get("page") || "1");
              });
            if (!nativePage) return;
            event.preventDefault();
            nativePage.click();
          });
        }
      }
      if (context.pageType === "view") {
        previousShortcut?.addEventListener("click", (event) => {
          event.preventDefault();
          this.navigateVisiblePost(previousShortcut, -1);
        });
        nextShortcut?.addEventListener("click", (event) => {
          event.preventDefault();
          this.navigateVisiblePost(nextShortcut, 1);
        });
      }

      document.addEventListener("keydown", (event) => {
        const target = event.target;
        const isTyping = target instanceof HTMLElement
          && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
        if (event.defaultPrevented || isTyping || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (document.querySelector("dialog[open], #dcui-settings-modal:not([hidden]), #dcui-identifier-search, .dcui-pin-editor:not([hidden])")) return;
        const refresherPreviewOpen = [...document.querySelectorAll(".refresher-frame-outer")]
          .some((frame) => {
            const style = getComputedStyle(frame);
            return !frame.classList.contains("fadeOut") && frame.getClientRects().length > 0
              && style.visibility !== "hidden" && style.pointerEvents !== "none"
              && (frame.classList.contains("fadeIn") || Number.parseFloat(style.opacity) > 0);
          });
        if (refresherPreviewOpen) return;

        const key = event.key.toLowerCase();
        if (event.altKey) {
          if (key === "w") {
            event.preventDefault();
            location.assign(context.urls.write);
          } else if (key === "c" && context.pageType === "view") {
            event.preventDefault();
            sidebar.querySelector('[data-role="sideComment"]')?.click();
          } else if (key === "q" && context.pageType === "view") {
            event.preventDefault();
            sidebar.querySelector('[data-role="sideRegister"]')?.click();
          }
          return;
        }

        if (key === "e") {
          event.preventDefault();
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else if (key === "d") {
          event.preventDefault();
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
        } else if (key === "c" && context.pageType === "view") {
          event.preventDefault();
          sidebar.querySelector('[data-role="sideComments"]')?.click();
        } else if (key === "s") {
          event.preventDefault();
          if (context.pageType === "view") this.navigateVisiblePost(previousShortcut, -1);
          else previousShortcut?.click();
        } else if (key === "f") {
          event.preventDefault();
          if (context.pageType === "view") this.navigateVisiblePost(nextShortcut, 1);
          else nextShortcut?.click();
        } else if (key === "q") {
          event.preventDefault();
          sidebar.querySelector('[data-role="sideMain"]')?.click();
        } else if (key === "w") {
          event.preventDefault();
          location.assign(context.urls.concept);
        } else if (/^[0-9]$/.test(key)) {
          const favorite = sidebar.querySelector(`.dcui-favorite-shortcut[data-shortcut-key="${key}"] a`);
          if (!favorite) return;
          event.preventDefault();
          favorite.click();
        }
      });
    },

    openGlobalSearchPage(pager, page) {
      const total = Number(pager.closest("#kakao_search")?.querySelector(".total_page")?.textContent);
      if (!Number.isSafeInteger(page) || page < 1 || (total && page > total)) return;
      const link = [...pager.querySelectorAll("a[href]")].find(a => Number(a.textContent.trim()) === page);
      if (link) link.click();
      else if (page !== Number(pager.querySelector("em")?.textContent)) {
        const site = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
        site.ajax_list_search?.(page);
      }
    },

    configureDirectionalShortcuts(context, previousShortcut, nextShortcut) {
      const setTarget = (control, href, label) => {
        if (!control) return;
        if (control.dataset.dcuiDisabledGuard !== "true") {
          control.dataset.dcuiDisabledGuard = "true";
          control.addEventListener("click", (event) => {
            if (control.getAttribute("aria-disabled") === "true") event.preventDefault();
          });
        }
        if (href) {
          control.href = href;
          control.removeAttribute("aria-disabled");
          control.title = label;
          return;
        }
        control.removeAttribute("href");
        control.setAttribute("aria-disabled", "true");
        control.title = `${label} 없음`;
      };

      if (context.pageType === "list") {
        const all = document.querySelector('html.dcui-enabled [data-dcui-search-scope="all"] > #kakao_search');
        if (all) {
          const current = Number(all.querySelector(".bottom_paging_box em")?.textContent);
          const total = Number(all.querySelector(".total_page")?.textContent);
          const pageHref = page => {
            const url = new URL(location.href);
            url.hash = "dcui-all-page=" + page;
            return url.href;
          };
          const hasNext = total ? current < total : Boolean(all.querySelector(".bottom_paging_box em ~ a"));
          setTarget(previousShortcut, current > 1 ? pageHref(current - 1) : "", "이전 페이지");
          setTarget(nextShortcut, current && hasNext ? pageHref(current + 1) : "", "다음 페이지");
          return;
        }
        const currentUrl = new URL(location.href);
        const currentPage = Math.max(1, Number.parseInt(currentUrl.searchParams.get("page") || "1", 10) || 1);
        const totalPage = Number.parseInt(document.querySelector(".move_page_lyr .total_page")?.textContent || "", 10);
        const pageHref = (page) => {
          const target = new URL(currentUrl);
          target.searchParams.set("page", String(page));
          return galleryBoardHref(target.href);
        };
        setTarget(previousShortcut, currentPage > 1 ? pageHref(currentPage - 1) : "", "이전 페이지");
        setTarget(nextShortcut, Number.isFinite(totalPage) && currentPage >= totalPage ? "" : pageHref(currentPage + 1), "다음 페이지");
        return;
      }

      const currentNo = new URL(location.href).searchParams.get("no") || "";
      const rows = [...document.querySelectorAll("#bottom_listwrap table.gall_list tr.ub-content")]
        .filter((row) => row.getClientRects().length > 0)
        .sort((left, right) => left.getBoundingClientRect().top - right.getBoundingClientRect().top);
      const postLink = (row) => row?.querySelector('.gall_tit a[href*="/view/"][href*="no="]') || null;
      const postNo = (row) => {
        try {
          return new URL(postLink(row)?.href || "", location.href).searchParams.get("no") || "";
        } catch (_error) {
          return "";
        }
      };
      const isRegularPost = (row) => {
        const numberText = cleanText(row?.querySelector(".gall_num")?.textContent);
        const subjectText = cleanText(row?.querySelector(".gall_subject")?.textContent);
        const rowType = cleanText(row?.dataset.type);
        return Boolean(postLink(row))
          && !["공지", "설문", "AD"].includes(numberText)
          && !["공지", "설문", "AD"].includes(subjectText)
          && !["icon_notice", "icon_survey", "icon_ad"].includes(rowType);
      };
      const currentIndex = rows.findIndex((row) => postNo(row) === currentNo);
      const adjacentHref = (step) => {
        if (currentIndex < 0) return "";
        for (let index = currentIndex + step; index >= 0 && index < rows.length; index += step) {
          if (isRegularPost(rows[index])) return postLink(rows[index]).href;
        }
        return "";
      };
      const previousHref = adjacentHref(-1);
      const nextHref = adjacentHref(1);
      setTarget(previousShortcut, previousHref, "이전 게시글");
      setTarget(nextShortcut, nextHref, "다음 게시글");
    },

    async navigateVisiblePost(control, direction) {
      if (!control || control.dataset.dcuiPostResolving === "true") return;
      control.dataset.dcuiPostResolving = "true";
      const sourceHref = location.href;
      try {
        const href = await this.resolveVisiblePostHref(direction);
        if (href && location.href === sourceHref) location.assign(href);
      } finally {
        delete control.dataset.dcuiPostResolving;
      }
    },

    async resolveVisiblePostHref(direction) {
      const listUrl = new URL(location.href);
      listUrl.pathname = listUrl.pathname.replace(/\/view\/?$/, "/lists/");
      listUrl.searchParams.delete("no");
      const currentPage = Math.max(1, Number.parseInt(listUrl.searchParams.get("page") || "1", 10) || 1);
      const currentNo = new URL(location.href).searchParams.get("no") || "";

      try {
        const readPage = async (page) => {
          const target = new URL(listUrl);
          target.searchParams.set("page", String(page));
          const html = await AutomatedRequestCoordinator.run(async signal => {
            const response = await fetch(galleryBoardHref(target.href), { credentials: "same-origin", signal });
            const text = AutomatedRequestCoordinator.requireNonEmpty(await response.text());
            return response.ok ? text : null;
          }, { navigationGapMs: 0, automatedGapMs: 1300 });
          if (!html) return [];
          const doc = new DOMParser().parseFromString(html, "text/html");
          const filters = AUTHOR_POST_FILTERS.filter(filter => document.documentElement.classList.contains(filter.id));
          return [...doc.querySelectorAll("table.gall_list tr.ub-content")].flatMap((row) => {
            const link = row.querySelector('.gall_tit a[href*="/view/"][href*="no="]');
            const numberText = cleanText(row.querySelector(".gall_num")?.textContent);
            const subjectText = cleanText(row.querySelector(".gall_subject")?.textContent);
            const rowType = cleanText(row.dataset.type);
            if (!link
              || ["공지", "설문", "AD"].includes(numberText)
              || ["공지", "설문", "AD"].includes(subjectText)
              || ["icon_notice", "icon_survey", "icon_ad"].includes(rowType)) return [];
            const href = new URL(link.getAttribute("href") || "", target.href).href;
            const no = new URL(href).searchParams.get("no") || "";
            if (no !== currentNo && filters.some(filter => row.querySelector(":scope > " + filter.selector))) return [];
            return [{ href, no }];
          });
        };
        const posts = await readPage(currentPage);
        const currentIndex = posts.findIndex((post) => post.no === currentNo);
        const local = currentIndex >= 0 ? posts[currentIndex + direction]?.href || "" : "";
        if (local) return local;
        const boundaryPage = currentPage + direction;
        if (currentIndex < 0 || boundaryPage < 1) return "";
        const boundaryPosts = (await readPage(boundaryPage)).filter(post => post.no !== currentNo);
        return direction < 0 ? boundaryPosts.at(-1)?.href || "" : boundaryPosts[0]?.href || "";
      } catch (_error) {
        return "";
      }
    },

    elements(shell, sidebar) {
      return {
        shell,
        sidebar,
        alarmState: sidebar?.querySelector('[data-role="alarmState"]') || null,
        alarmMessage: sidebar?.querySelector('[data-role="alarmMessage"]') || null,
      };
    },

    updateAlarm(elements, running, message) {
      if (!elements) return;
      if (elements.alarmState) {
        elements.alarmState.textContent = running ? "ON" : "OFF";
        elements.alarmState.classList.toggle("dcui-on", running);
      }
      if (elements.alarmMessage) elements.alarmMessage.textContent = message;
    },

    injectStyle() {
      if (document.getElementById("dcui-shell-style")) return;

      const style = document.createElement("style");
      style.id = "dcui-shell-style";
      style.textContent = `
        #dcui-shell,
        #dcui-sidebar {
          display: none;
        }
        html.dcui-enabled #top > .dcheader,
        html.dcui-enabled #top > .gnb_bar {
          display: none !important;
        }
        html.dcui-enabled #top.list_wrap,
        html.dcui-enabled #top.view_wrap {
          min-width: var(--dcui-page-width) !important;
        }
        html.dcui-enabled #dcui-shell {
          display: block;
          border-top: 1px solid var(--dcui-color-border-strong);
          background: var(--dcui-color-surface);
          color: var(--dcui-color-text);
          font: 12px/1.4 var(--dcui-font);
        }
        html.dcui-enabled #dcui-shell * {
          box-sizing: border-box;
        }
        html.dcui-enabled #dcui-shell a {
          color: inherit;
          text-decoration: none;
        }
        html.dcui-enabled #dcui-shell .dcui-inner {
          width: var(--dcui-page-width);
          margin: 0 auto;
        }
        html.dcui-enabled #dcui-shell .dcui-utility {
          height: 28px;
          border-bottom: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-subtle);
          color: var(--dcui-color-muted);
        }
        html.dcui-enabled #dcui-shell .dcui-utility .dcui-inner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          height: 100%;
        }
        html.dcui-enabled #dcui-shell .dcui-utility p {
          margin: 0;
        }
        html.dcui-enabled #dcui-shell .dcui-utility nav {
          display: flex;
          align-items: center;
          gap: 0;
          font: 400 11px/27px var(--dcui-font);
        }
        html.dcui-enabled #dcui-shell .dcui-utility nav > * {
          border: 0;
          padding: 0 8px;
          background: transparent;
          color: var(--dcui-color-muted);
          font: inherit;
          cursor: pointer;
        }
        html.dcui-enabled #dcui-shell .dcui-utility nav > [hidden] {
          display: none !important;
        }
        html.dcui-enabled #dcui-shell .dcui-utility nav > * + * {
          border-left: 1px solid var(--dcui-color-border);
        }
        html.dcui-enabled #dcui-shell .dcui-utility nav > .dcui-theme-toggle-mount {
          display: flex;
          height: 27px;
          align-items: center;
          padding: 0 8px;
          cursor: default;
        }
        html.dcui-enabled #dcui-shell .dcui-utility nav > .dcui-theme-toggle-mount:hover {
          color: inherit;
          text-decoration: none;
        }
        html.dcui-enabled #dcui-shell .dcui-theme-toggle-mount > #dcui-theme-toggle {
          height: 27px;
          font: inherit;
          line-height: 27px;
        }
        html.dcui-enabled #dcui-shell .dcui-theme-toggle-mount > #dcui-theme-toggle .dcui-theme-toggle-label {
          line-height: inherit;
        }
        html.dcui-enabled #dcui-shell .dcui-utility .dcui-native-dark-mode-mount {
          position: relative;
          display: flex;
          align-self: stretch;
          align-items: center;
          padding: 0;
          cursor: default;
        }
        html.dcui-enabled #dcui-shell .dcui-native-dark-mode {
          position: relative;
          float: none;
          display: flex;
          height: 27px;
          margin: 0;
          align-items: center;
        }
        html.dcui-enabled #dcui-shell .dcui-native-dark-mode > .darkonoff {
          display: flex;
          height: 27px;
          align-items: center;
          padding: 0 8px;
          color: var(--dcui-color-muted);
          font: inherit;
          line-height: 27px;
          cursor: pointer;
        }
        html.dcui-enabled #dcui-shell .dcui-native-dark-mode > .darkonoff > .icon_tdark {
          position: relative;
          top: -1px;
          flex: 0 0 auto;
        }
        html.dcui-enabled #dcui-shell .dcui-native-dark-mode > .darkonoff:hover {
          color: var(--dcui-color-link);
          text-decoration: underline;
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm:has(+ .dcui-gallery-settings) {
          margin-bottom: 0;
          border-bottom: 0;
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm {
          position: relative;
          overflow: visible;
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm:has(#dcui-alarm-body[hidden]) .dcui-side-title {
          border-bottom: 0;
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-title [data-role="nativeAlarm"] {
          color: var(--dcui-color-text-strong);
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm .dcui-side-title .btn_noti_setting {
          margin: 0 9px 0 auto;
          color: var(--dcui-color-text-strong);
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm .btn_noti_setting::before {
          content: none;
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm .dcui-side-title > strong {
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm .dcui-side-title > strong > em.icon_new {
          margin: 0;
          flex: none;
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm .dcui-side-title > strong > em:not(.icon_new) {
          display: none;
          min-width: 16px;
          height: 16px;
          padding: 0 4px;
          border-radius: 8px;
          background: #d32f2f;
          color: #fff;
          font: bold 11px/16px Arial, sans-serif;
          text-align: center;
          font-variant-numeric: tabular-nums;
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm .dcui-side-title > strong > em.dcui-has-native-alarm {
          display: inline-block;
        }
        html.dcui-enabled #dcui-sidebar #dcui-alarm-body > a {
          display: block;
          padding: 8px 10px;
        }
        html.dcui-enabled #dcui-sidebar #alarmList.dcui-alarm-expanded { display: block !important; }
        html.dcui-enabled #dcui-sidebar #alarmList {
          position: static !important;
          margin: 0 !important;
          border: 0;
        }
        html.dcui-enabled #dcui-sidebar #alarmList,
        html.dcui-enabled #dcui-sidebar #alarmList :is(.notice_listwrap, .notice_list, .empty_box, .pop_head) {
          width: 100%;
          min-width: 0;
          height: auto;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .notice_listwrap {
          display: flex;
          flex-direction: column;
          padding: 0 8px;
        }
        html.dcui-enabled #dcui-sidebar .dcui-native-alarm:has(#alarmList.dcui-alarm-expanded):not(:has(.notice_list > li)) .btn_noti_setting,
        html.dcui-enabled #dcui-sidebar #alarmList:not(:has(.notice_list > li)) :is(.dcui-alarm-pager, .notice_list, .pop_head),
        html.dcui-enabled #dcui-sidebar #alarmList:has(.notice_list > li) .empty_box {
          display: none !important;
        }
        html.dcui-enabled #dcui-sidebar #alarmList:not(:has(.notice_list > li)) .empty_box {
          display: block !important;
          margin: 0;
          padding: 5px 0;
          line-height: 18px;
          text-align: center;
          color: var(--dcui-color-muted);
        }
        html.dcui-enabled #dcui-sidebar #alarmList .dcui-alarm-pager {
          display: grid;
          grid-template-columns: 40px 24px 40px;
          justify-content: end;
          align-items: center;
          min-height: 27px;
          text-align: center;
          border-bottom: 1px solid var(--dcui-color-border);
          color: var(--dcui-color-text-strong);
          font-size: 12px;
        }
        html.dcui-enabled #dcui-sidebar .dcui-alarm-pager [aria-current] { grid-column: 2; }
        html.dcui-enabled #dcui-sidebar .dcui-alarm-pager button {
          padding: 0;
          border: 0;
          background: none;
          color: var(--dcui-color-muted);
          font: inherit;
          cursor: pointer;
        }
        html.dcui-enabled #dcui-sidebar .dcui-alarm-pager button:hover { color: var(--dcui-color-link); }
        html.dcui-enabled #dcui-sidebar #alarmList .dcui-alarm-pager button[hidden],
        html.dcui-enabled #dcui-sidebar #alarmList .notice_list li.dcui-alarm-offpage {
          display: none !important;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .pop_head {
          order: 1;
          padding: 5px 0;
          border-top: 1px solid var(--dcui-color-border);
        }
        html.dcui-enabled #dcui-sidebar #alarmList .pop_head .fr {
          float: none;
          display: flex;
          justify-content: space-between;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .pop_head .fr button {
          padding: 0;
          border: 0;
          background: transparent;
          color: var(--dcui-color-text);
          font: 12px/1.5 var(--dcui-font);
          cursor: pointer;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .pop_head .fr button:hover {
          text-decoration: underline;
        }
        html.dcui-enabled #dcui-sidebar #alarmList :is(.pop_head h3, .poply_bgblueclose) {
          display: none;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .notice_list {
          max-height: none;
          padding: 0;
          overflow: visible;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .notice_list li {
          position: relative;
          height: auto;
          padding: 0;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .notice_txt {
          display: block;
          float: none;
          position: static;
          width: 100%;
          height: auto;
          padding: 6px 18px 6px 0;
          white-space: normal;
          word-break: keep-all;
          overflow-wrap: anywhere;
          line-height: 1.5;
        }
        html.dcui-enabled #dcui-sidebar #alarmList li:has(.new) .notice_txt {
          padding-right: 28px;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .notice_txt .inner {
          position: static;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .notice_list li :is(.new, button) {
          position: absolute;
          top: 50%;
          right: 0;
          transform: translateY(-50%);
          margin: 0;
          line-height: 0;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .notice_list li .new {
          right: 17px;
        }
        html.dcui-enabled #dcui-sidebar #alarmList .notice_list li :is(.icon_new, .icon_bword_del) {
          display: block;
          margin: 0;
        }
        html.dcui-enabled #dcui-sidebar #alarmConf {
          position: absolute !important;
          z-index: 10030 !important;
          top: 0 !important;
          right: calc(100% + 8px) !important;
          left: auto !important;
          width: 420px;
          margin: 0 !important;
          text-align: left;
        }
        html.dcui-enabled #dcui-sidebar #alarmConf .notice_setting {
          width: auto;
          color: var(--dcui-color-text);
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled #dcui-sidebar #alarmConf .inner {
          padding: 12px 14px;
        }
        html.dcui-enabled #dcui-sidebar #alarmConf .set_element_box {
          padding-right: 65px;
          color: inherit;
        }
        html.dcui-enabled #dcui-sidebar #alarmConf .inner_txt {
          font-size: 12px;
          white-space: nowrap;
        }
        html.dcui-enabled #dcui-sidebar #alarmConf .setting_onoff {
          right: 0;
        }
        html.dcui-enabled #dcui-sidebar #alarmConf .btn_box {
          padding-bottom: 14px;
        }
        html.dcui-enabled #dcui-shell .dcui-utility nav > *:hover {
          color: var(--dcui-color-link);
          text-decoration: underline;
        }
        html.dcui-enabled #dcui-shell .dcui-brand-row {
          position: relative;
          display: flex;
          align-items: center;
          height: 82px;
        }
        html.dcui-enabled #dcui-shell .dcui-brand-slot {
          display: flex;
          min-width: 196px;
          align-items: center;
        }
        html.dcui-enabled #dcui-shell .dcui-brand {
          display: inline-flex;
          align-items: baseline;
          gap: 8px;
          color: var(--dcui-color-nav);
          letter-spacing: -1px;
        }
        html.dcui-enabled #dcui-shell .dcui-brand strong {
          color: var(--dcui-color-nav);
          font-size: 29px;
          font-style: normal;
          font-weight: 900;
          letter-spacing: -2px;
        }
        html.dcui-enabled #dcui-shell .dcui-brand span {
          color: var(--dcui-color-link);
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0;
        }
        html.dcui-enabled #dcui-shell [data-role="brandSlot"].dchead {
          position: static;
          width: auto;
          height: auto;
          margin: 0;
        }
        html.dcui-enabled #dcui-shell .dclogo .logo_img::after {
          background-color: var(--dcui-color-text-strong);
        }
        html.dcui-enabled #dcui-shell .dclogo .logo_img2 {
          color: var(--dcui-color-link);
        }
        html.dcui-enabled #dcui-shell .dcui-native-logo {
          position: static !important;
          top: auto !important;
          left: auto !important;
          display: flex !important;
          width: auto !important;
          height: auto !important;
          margin: 0 !important;
          align-items: center;
        }
        html.dcui-enabled #dcui-shell .dcui-native-logo a {
          display: flex !important;
          align-items: center;
        }
        html.dcui-enabled #dcui-shell .dcui-native-logo img {
          position: static !important;
          max-width: none;
        }
        html.dcui-enabled #dcui-shell .dcui-search-slot {
          width: 320px;
          margin-left: auto;
        }
        html.dcui-enabled #dcui-shell #search_wrap {
          position: relative;
          inset: auto !important;
          width: 320px;
          height: 34px;
          margin: 0;
        }
        html.dcui-enabled #dcui-shell #search_wrap fieldset {
          position: relative;
          width: 100%;
          height: 100%;
        }
        html.dcui-enabled #dcui-shell #search_wrap .auto_wordwrap {
          box-sizing: border-box;
          left: 0 !important;
          right: auto !important;
          top: 34px !important;
          width: 100% !important;
          max-width: 100%;
          margin: 0 !important;
          z-index: 20;
        }
        html.dcui-enabled #dcui-shell #search_wrap .auto_wordwrap .word_close {
          border-top: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-surface-muted) !important;
          color: var(--dcui-color-text-soft);
        }
        html.dcui-enabled #dcui-shell #search_wrap .auto_wordwrap .saveonfo .round_label .inr {
          color: var(--dcui-color-nav-light) !important;
        }
        html.dcui-enabled #dcui-shell #search_wrap .top_search {
          width: 320px;
          height: 34px;
          border: 3px solid var(--dcui-color-nav-light);
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled #dcui-shell #search_wrap .inner_search {
          float: left;
          width: 276px;
          height: 28px;
          margin: 0 !important;
        }
        html.dcui-enabled #dcui-shell #search_wrap .in_keyword {
          width: 264px;
          height: 28px;
          color: var(--dcui-color-text);
        }
        html.dcui-enabled #dcui-shell #search_wrap .bnt_search {
          position: relative !important;
          top: 0 !important;
          right: 0 !important;
          float: right !important;
          width: 38px;
          height: 28px;
          margin: 0 !important;
          background-color: var(--dcui-color-nav-light) !important;
          background-image: none !important;
        }
        html.dcui-enabled #dcui-shell #search_wrap .bnt_search::before {
          position: absolute;
          left: 11px;
          top: 5px;
          width: 10px;
          height: 10px;
          border: 2px solid var(--dcui-color-on-accent);
          border-radius: 50%;
          content: "";
        }
        html.dcui-enabled #dcui-shell #search_wrap .bnt_search::after {
          position: absolute;
          left: 22px;
          top: 16px;
          width: 8px;
          height: 2px;
          background: var(--dcui-color-on-accent);
          content: "";
          transform: rotate(45deg);
        }
        html.dcui-enabled #dcui-shell .dcui-nav-bar {
          height: 46px;
          border: 0;
          background: transparent;
          color: var(--dcui-color-on-accent);
        }
        html.dcui-enabled #dcui-shell .dcui-nav-bar nav {
          display: flex;
          box-sizing: border-box;
          width: var(--dcui-page-width);
          align-items: flex-start;
          height: 46px;
          margin: 0 auto;
          padding-left: 12px;
          border-top: 1px solid #3b4890;
          border-bottom: 1px solid #3b4890;
          background: #3b4890;
        }
        html.dcui-enabled #dcui-shell .dcui-gallery-menu {
          position: relative;
          display: flex;
          height: 44px;
        }
        html.dcui-enabled #dcui-shell .dcui-nav-bar a {
          min-width: 0;
          height: 44px;
          margin-left: 20px;
          padding: 0;
          border: 0;
          color: var(--dcui-color-on-accent);
          font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "맑은 고딕", Arial, Dotum, 돋움, sans-serif;
          font-size: 14px;
          font-weight: 700;
          letter-spacing: .025em;
          line-height: 44px;
          text-align: center;
          text-shadow: 0 -1px #1f2552;
        }
        html.dcui-enabled #dcui-shell .dcui-gallery-menu > a {
          margin-left: 0;
        }
        html.dcui-enabled #dcui-shell .dcui-nav-bar a:hover,
        html.dcui-enabled #dcui-shell .dcui-nav-bar a:focus-visible {
          color: var(--dcui-color-on-accent);
          text-decoration: underline;
        }
        html.dcui-enabled #dcui-shell .dcui-nav-bar a.dcui-active {
          background: transparent;
          color: #ffed44;
        }
        html.dcui-enabled #container > .left_content {
          float: left;
          width: var(--dcui-content-width) !important;
        }
        html.dcui-enabled.dcui-page-view #container > section:first-of-type {
          float: left;
          width: var(--dcui-content-width) !important;
        }
        html.dcui-enabled #container > .right_content {
          float: right;
          width: var(--dcui-sidebar-width) !important;
        }
        html.dcui-enabled #container > .right_content > :not(#dcui-sidebar) {
          display: none !important;
        }
        html.dcui-enabled.dcui-page-view #container > article {
          clear: both;
        }
        html.dcui-enabled #visit_history {
          width: var(--dcui-page-width);
          border-color: var(--dcui-color-border);
          background: var(--dcui-color-subtle);
        }
        html.dcui-enabled #dcui-sidebar {
          display: block;
          width: var(--dcui-sidebar-width);
          color: var(--dcui-color-text);
          font: 12px/1.45 var(--dcui-font);
        }
        html.dcui-enabled #dcui-sidebar * {
          box-sizing: border-box;
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-card {
          margin-bottom: 14px;
          border: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-title {
          display: flex;
          align-items: center;
          justify-content: space-between;
          min-height: 26px;
          padding: 3px 10px;
          border-bottom: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-subtle);
          color: var(--dcui-color-text-soft);
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-title button {
          border: 0;
          padding: 0;
          background: transparent;
          color: var(--dcui-color-muted);
          cursor: pointer;
          font: 11px/1.4 var(--dcui-font);
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-title button:hover {
          color: var(--dcui-color-link);
          text-decoration: underline;
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-title button.dcui-gallery-settings-toggle {
          margin-left: auto;
          color: var(--dcui-color-text-strong);
          text-align: right;
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-title button.dcui-gallery-settings-toggle:hover {
          color: var(--dcui-color-text-strong);
        }
        html.dcui-enabled #dcui-sidebar .dcui-hotkeys > ul {
          display: grid;
          grid-template-columns: 1fr 1fr;
          margin: 0;
          padding: 5px 0 7px;
          list-style: none;
        }
        html.dcui-enabled #dcui-sidebar .dcui-hotkeys.dcui-hotkeys-favorites-pending {
          visibility: hidden;
        }
        html.dcui-enabled #dcui-sidebar .dcui-hotkeys li {
          display: flex;
          min-width: 0;
          align-items: center;
          height: 20px;
          padding: 2px 4px;
        }
        html.dcui-enabled #dcui-sidebar .dcui-hotkeys li:has(
          [data-role="sideGallery"],
          [data-role="sideMinor"],
          [data-role="sideMini"],
          [data-role="sidePerson"]
        ) {
          display: none !important;
        }
        html.dcui-enabled #dcui-sidebar .dcui-hotkeys kbd {
          flex: 0 0 auto;
          min-width: 27px;
          height: 15px;
          margin-right: 4px;
          border: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-surface-strong);
          color: var(--dcui-color-muted);
          font: 700 10px/13px monospace;
          text-align: center;
        }
        html.dcui-enabled #dcui-sidebar .dcui-hotkeys a,
        html.dcui-enabled #dcui-sidebar .dcui-hotkeys li > button {
          min-width: 0;
          overflow: hidden;
          border: 0;
          padding: 0;
          background: transparent;
          color: var(--dcui-color-muted);
          font: 11px/1.4 var(--dcui-font);
          text-decoration: none;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled #dcui-sidebar .dcui-hotkeys a:hover,
        html.dcui-enabled #dcui-sidebar .dcui-hotkeys li > button:hover {
          color: var(--dcui-color-link);
          text-decoration: underline;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings {
          position: relative;
          overflow: visible;
        }
        #dcui-sidebar .dcui-manage-settings {
          width:100%; padding:6px; border:0; border-top:1px solid var(--dcui-color-border);
          font:11px/17px var(--dcui-font); color:var(--dcui-color-link); background:var(--dcui-color-subtle); cursor:pointer;
        }
        #dcui-sidebar .dcui-gallery-settings:has(.dcui-pin-editor:not([hidden])) .dcui-manage-settings { display:none; }
        #dcui-sidebar dialog.dcui-settings-manager {
          position:fixed; inset:0; margin:auto; width:min(390px,94vw); max-height:80vh; height:fit-content;
          padding:16px; background:var(--dcui-color-surface); color:var(--dcui-color-text);
          border:1px solid var(--dcui-color-border-strong); font:12px/1.6 var(--dcui-font); text-align:left;
        }
        #dcui-sidebar .dcui-settings-manager::backdrop { background:rgba(0,0,0,.35); }
        #dcui-sidebar .dcui-settings-manager header, #dcui-sidebar .dcui-manage-actions {
          display:flex; justify-content:space-between; align-items:center; gap:5px;
        }
        #dcui-sidebar .dcui-settings-manager p { margin:10px 0; word-break:keep-all; }
        #dcui-sidebar .dcui-settings-manager button {
          border:1px solid var(--dcui-color-border); background:var(--dcui-color-subtle);
          font:inherit; color:var(--dcui-color-link); padding:4px 9px; cursor:pointer;
        }
        #dcui-sidebar .dcui-settings-manager [hidden] { display:none!important; }
        #dcui-sidebar .dcui-settings-manager button:disabled { opacity:.5; cursor:default; }
        #dcui-sidebar .dcui-settings-manager [data-changes] { max-height:38vh; overflow:auto; margin-top:10px; }
        #dcui-sidebar .dcui-settings-manager label { display:flex; gap:6px; align-items:center; padding:5px 0; cursor:pointer; overflow-wrap:anywhere; }
        #dcui-sidebar .dcui-settings-manager input[type=checkbox] { appearance:auto; width:14px; height:14px; flex:none; }
        #dcui-sidebar .dcui-gallery-settings-collapsed .dcui-settings-edit,
        #dcui-sidebar .dcui-setting-scope[hidden],
        #dcui-sidebar .dcui-pin-editor[hidden],
        #dcui-sidebar .dcui-gallery-settings-list ul[hidden] { display:none!important; }
        #dcui-sidebar .dcui-settings-edit { margin-left:auto; }
        #dcui-sidebar .dcui-settings-edit + .dcui-gallery-settings-toggle { margin-left:9px!important; }
        #dcui-sidebar .dcui-gallery-settings-collapsed .dcui-gallery-settings-toggle { margin-left:auto!important; }
        #dcui-sidebar .dcui-pin-editor button {
          display:flex; justify-content:space-between; align-items:center; width:100%; min-height:28px;
          padding:4px 9px; border:0; border-bottom:1px solid var(--dcui-color-border);
          cursor:pointer; background:var(--dcui-color-surface); color:var(--dcui-color-text-soft); font:11px/17px var(--dcui-font);
        }
        #dcui-sidebar .dcui-pin-editor button:hover { background:var(--dcui-color-surface-muted); }
        #dcui-sidebar .dcui-pin-editor span { font-size:15px; }
        #dcui-sidebar .dcui-pin-editor [aria-pressed=true] { color:var(--dcui-color-link); font-weight:bold; }
        #dcui-sidebar .dcui-gallery-settings-list li.dcui-pin-end { box-shadow:inset 0 -1px var(--dcui-color-link); border-bottom-color:var(--dcui-color-link)!important; }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-body {
          position: relative;
          padding: 0;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-body[hidden] {
          display: none !important;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-collapsed > .dcui-side-title {
          border-bottom: 0;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle {
          position: relative !important;
          float: none !important;
          width: 100%;
          margin: 0 !important;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-button {
          display: none !important;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle > .new {
          display: none !important;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list {
          position: static !important;
          display: block !important;
          width: 100% !important;
          margin: 0 !important;
          border: 0;
          background: var(--dcui-color-surface);
          box-shadow: none;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list .inner {
          padding: 4px 0;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list ul {
          margin: 0;
          padding: 0;
          list-style: none;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list li {
          min-height: 27px;
          margin: 0;
          border-bottom: 1px solid var(--dcui-color-border);
          padding: 0;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list li:last-child {
          border-bottom: 0;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list li.dcui-custom-setting:has(#dcui-enable-concept-alarm) {
          border-bottom-color: var(--dcui-color-border-strong);
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list li > button,
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list li > span {
          display: flex;
          box-sizing: border-box;
          width: 100%;
          min-height: 27px;
          align-items: center;
          border: 0;
          padding: 5px 9px;
          background: var(--dcui-color-surface);
          color: var(--dcui-color-text-soft);
          font: 11px/17px var(--dcui-font);
          text-align: left;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list li > button:hover {
          background: var(--dcui-color-surface-muted);
          color: var(--dcui-color-link);
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list li > .checkbox:hover {
          background: var(--dcui-color-surface-muted);
          color: var(--dcui-color-link);
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list .checkbox {
          position: relative !important;
          display: flex !important;
          width: 100%;
          min-width: 0;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          overflow: hidden;
          cursor: pointer;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list .checkbox label {
          min-width: 0;
          flex: 1 1 auto;
          overflow: hidden;
          color: inherit;
          text-overflow: ellipsis;
          white-space: nowrap;
          cursor: pointer;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list .checkbox input[type="checkbox"] {
          position: absolute !important;
          width: 1px !important;
          height: 1px !important;
          margin: -1px !important;
          opacity: 0;
          overflow: hidden;
          pointer-events: none;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list .checkbox .checkmark {
          position: relative !important;
          right: auto !important;
          bottom: auto !important;
          display: inline-block;
          flex: 0 0 14px;
          width: 14px !important;
          height: 14px !important;
          margin: 0 !important;
          border: 1px solid var(--dcui-color-border-control) !important;
          border-radius: 2px;
          background: var(--dcui-color-surface) !important;
          background-image: none !important;
          cursor: pointer;
        }
        html.dcui-enabled #dcui-sidebar .dcui-gallery-settings-bundle .setting_list .checkbox input[type="checkbox"]:checked + .checkmark {
          border-color: var(--dcui-color-nav-light) !important;
          background: var(--dcui-color-nav-light) !important;
        }
        html.dcui-enabled #dcui-sidebar [data-role="alarmState"] {
          color: var(--dcui-color-faint);
          font-size: 11px;
          font-weight: 700;
        }
        html.dcui-enabled #dcui-sidebar [data-role="alarmState"].dcui-on {
          color: var(--dcui-color-accent);
        }
        html.dcui-enabled #dcui-sidebar .dcui-alarm-summary p {
          margin: 0;
          padding: 10px 9px 5px;
          overflow: hidden;
          color: var(--dcui-color-text);
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled #dcui-sidebar .dcui-alarm-summary small {
          display: block;
          padding: 0 9px 10px;
          color: var(--dcui-color-muted);
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-links {
          margin: 0;
          padding: 5px 9px 8px;
          list-style: none;
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-links li {
          border-bottom: 1px dotted var(--dcui-color-border);
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-links li:last-child {
          border-bottom: 0;
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-links a {
          display: block;
          padding: 6px 2px;
          color: var(--dcui-color-text-soft);
          text-decoration: none;
        }
        html.dcui-enabled #dcui-sidebar .dcui-side-links a:hover {
          color: var(--dcui-color-link);
          text-decoration: underline;
        }
        html.dcui-enabled #dcui-sidebar .dcui-version-card {
          display: flex;
          justify-content: space-between;
          padding: 8px 9px;
          color: var(--dcui-color-muted);
        }
        html.dcui-enabled #visit_history {
          display: none !important;
        }
        html.dcui-enabled #dcui-shell .dcui-brand strong b {
          color: var(--dcui-color-text-soft);
        }
        html.dcui-enabled #dcui-shell .dcui-brand strong em {
          color: var(--dcui-color-link-secondary);
          font-style: normal;
        }
        html.dcui-enabled #dcui-shell .dcui-brand span {
          color: var(--dcui-color-muted);
          font-size: 12px;
        }
        html.dcui-enabled #dcui-shell .dcui-search-slot,
        html.dcui-enabled #dcui-shell #search_wrap,
        html.dcui-enabled #dcui-shell #search_wrap .top_search {
          width: 255px;
        }
        html.dcui-enabled #dcui-shell #search_wrap .top_search {
          display: flex;
          align-items: center;
          border: 0;
        }
        html.dcui-enabled #dcui-shell #search_wrap .inner_search {
          box-sizing: border-box;
          width: 211px;
          height: 30px;
          border: 3px solid var(--dcui-color-nav-light);
        }
        html.dcui-enabled #dcui-shell #search_wrap .in_keyword {
          box-sizing: border-box;
          width: 205px;
          height: 24px;
        }
        html.dcui-enabled #dcui-shell #search_wrap .bnt_search {
          width: 39px;
          height: 28px;
          margin-left: 5px !important;
          border: 1px solid var(--dcui-color-border-strong) !important;
          border-radius: 3px;
          background: linear-gradient(to bottom, var(--dcui-color-control-gradient-top) 0, var(--dcui-color-control-gradient-bottom) 100%) !important;
          color: var(--dcui-color-text-soft);
          font-size: 0;
        }
        html.dcui-enabled #dcui-shell #search_wrap .bnt_search::before {
          position: static;
          display: block;
          width: auto;
          height: auto;
          border: 0;
          border-radius: 0;
          color: var(--dcui-color-text-soft);
          font: 12px/26px var(--dcui-font);
          content: "검색";
        }
        html.dcui-enabled #dcui-shell #search_wrap .bnt_search::after {
          display: none;
        }
        html.dcui-enabled #dcui-shell .dcui-nav-spacer {
          flex: 1;
        }
        html.dcui-enabled #dcui-shell .dcui-nav-bar a[data-role="allBoards"],
        html.dcui-enabled #dcui-shell .dcui-nav-bar a[data-role="favorites"] {
          min-width: 0;
          padding-left: 11px;
          padding-right: 11px;
          border-right: 0;
        }
      `;
      document.documentElement.appendChild(style);
    },
  });

  let settingsModalState = null;
  let settingsModalTimers = [];
  let settingsModalLastTrigger = null;
  let settingsModalArmObserver = null;
  let settingsModalPointerCloseTrigger = null;
  let settingsUserMemoOpen = false;
  const SettingsModalView = Object.freeze({
    mount(card) {
      if (!card || document.getElementById("dcui-settings-modal")) return;

      const overlay = document.createElement("div");
      overlay.id = "dcui-settings-modal";
      overlay.hidden = true;
      overlay.innerHTML = '<section class="dcui-settings-modal-dialog" role="dialog" aria-modal="false" aria-labelledby="dcui-settings-modal-title" data-placement="right"><header><strong id="dcui-settings-modal-title">설정</strong><button type="button" class="dcui-settings-modal-close" aria-label="설정 패널 닫기">×</button></header><div class="dcui-settings-modal-host"></div></section>';
      document.body.appendChild(overlay);

      card.addEventListener("pointerdown", (event) => {
        const button = event.target.closest(".setting_list li:not(.dcui-custom-setting) button");
        if (!button) return;
        const selector = this.selectorFor(this.labelForButton(button));
        const visibleKnownPanel = selector
          ? [...document.querySelectorAll(selector)].some((node) => this.isVisible(node))
          : false;
        const stateMatches = Boolean(settingsModalState?.primary?.matches(selector || ":not(*)"));
        settingsModalPointerCloseTrigger = (!overlay.hidden && (settingsModalLastTrigger === button || stateMatches))
          || visibleKnownPanel
          ? button
          : null;
      }, true);

      card.addEventListener("click", (event) => {
        const button = event.target.closest(".setting_list li:not(.dcui-custom-setting) button");
        if (!button) return;
        const item = button.closest("li");
        const label = this.labelForButton(button);
        const panelSelector = this.selectorFor(label);
        if (button.id === "btn_user_memo_set") {
          event.preventDefault();
          event.stopImmediatePropagation();
          const visibleMemoPanel = [...document.querySelectorAll("#user_memo_config")]
            .some((node) => this.isVisible(node));
          if (settingsUserMemoOpen || visibleMemoPanel || settingsModalPointerCloseTrigger === button) {
            settingsUserMemoOpen = false;
            settingsModalPointerCloseTrigger = null;
            this.close();
            return;
          }

          settingsModalPointerCloseTrigger = null;
          settingsUserMemoOpen = true;
          document.querySelectorAll("#user_memo_config").forEach((node) => node.remove());
          ShellView.ensureNativeSettingsAnchor();
          this.arm(label, button);
          if (!this.runNativeInline(button)) {
            settingsUserMemoOpen = false;
            this.showLoadFailure(label);
          }
          return;
        }
        const sameOpenPanel = Boolean(
          settingsModalState?.primary
          && panelSelector
          && settingsModalState.primary.matches(panelSelector),
        );
        const visibleKnownPanel = panelSelector
          ? [...document.querySelectorAll(panelSelector)].some((node) => this.isVisible(node))
          : false;
        const sameTrigger = settingsModalLastTrigger === button
          || item?.classList.contains("dcui-settings-trigger-active")
          || sameOpenPanel
          || settingsModalPointerCloseTrigger === button;
        settingsModalPointerCloseTrigger = null;
        if ((!overlay.hidden && sameTrigger) || visibleKnownPanel) {
          event.preventDefault();
          event.stopImmediatePropagation();
          this.close();
          return;
        }
        if (!overlay.hidden && settingsModalLastTrigger && settingsModalLastTrigger !== button) {
          // Close the previous native layer before the next row's inline handler runs.
          // Closing later from the bubble-phase arm() can accidentally consume the
          // newly-created layer when moving quickly between different settings.
          this.close();
        }

        const nativeLayerSelector = button.id === "btn_user_memo_set"
          ? "#user_memo_config"
          : (button.id === "btn_trusted_site_set" ? "#trusted_site_config" : "");
        if (!nativeLayerSelector) return;
        document.querySelectorAll(nativeLayerSelector).forEach((node) => node.remove());
        ShellView.ensureNativeSettingsAnchor();
        // The original inline handler must run in DCInside's page context.
        // UserMemo/TrustedSite are not exposed to Tampermonkey's isolated world.
      }, true);

      card.addEventListener("click", (event) => {
        const button = event.target.closest(".setting_list li:not(.dcui-custom-setting) button");
        if (!button) return;
        this.arm(this.labelForButton(button), button);
      });
      card.addEventListener("click", (event) => {
        const checkbox = event.target.closest(".setting_list li .checkbox");
        if (!checkbox || event.target.closest("input, label")) return;
        const input = checkbox.querySelector('input[type="checkbox"]');
        if (!input || input.disabled) return;
        event.preventDefault();
        input.click();
      });
      overlay.querySelector(".dcui-settings-modal-close")?.addEventListener("click", () => this.close());
      overlay.addEventListener("click", (event) => {
        const checkboxControl = event.target.closest("#user_memo_table input[type='checkbox'], #user_memo_table .checkmark");
        const checkbox = checkboxControl?.closest(".checkbox");
        const input = checkbox?.querySelector('input[type="checkbox"]');
        if (!checkboxControl || !checkbox || !input || input.disabled) return;
        event.preventDefault();
        event.stopPropagation();
        input.checked = !input.checked;
        const table = checkbox.closest("#user_memo_table");
        const rowInputs = [...table.querySelectorAll(".memo_list .chk_um_list")];
        const isSelectAll = input.id === "chk_all_um_list"
          || Boolean(checkbox.closest(".cont_tit"));
        if (isSelectAll) rowInputs.forEach((rowInput) => { rowInput.checked = input.checked; });
        else {
          const allInput = table.querySelector("#chk_all_um_list, .cont_tit .checkbox input[type='checkbox']");
          if (allInput) allInput.checked = rowInputs.length > 0 && rowInputs.every((rowInput) => rowInput.checked);
        }
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }, true);
      overlay.addEventListener("click", (event) => {
        const memoRow = event.target.closest("#user_memo_table .memo_list .btn-wrap > button");
        const host = overlay.querySelector(".dcui-settings-modal-host");
        const memoList = memoRow?.closest(".memo_list");
        if (!memoRow || !host || !memoList || !settingsModalState) return;
        if (event.target.closest("label") && !event.target.closest("input[type='checkbox'], .checkmark")) {
          event.preventDefault();
        }
        const hostScrollTop = host.scrollTop;
        const memoScrollTop = memoList.scrollTop;
        const restoreScroll = () => {
          if (overlay.hidden || !settingsModalState) return;
          host.scrollTop = hostScrollTop;
          const currentMemoList = overlay.querySelector("#user_memo_table .memo_list");
          if (currentMemoList) currentMemoList.scrollTop = memoScrollTop;
        };
        [0, 50, 150, 350].forEach((delay) => window.setTimeout(restoreScroll, delay));
      }, true);
      overlay.addEventListener("click", (event) => {
        const closeButton = event.target.closest(".poply_whiteclose, .poply_bgblueclose, .poply_greyclose, .poply_bgclose, .poply_close, .btn_close");
        if (closeButton) {
          const eventPath = typeof event.composedPath === "function" ? event.composedPath() : [];
          const closesAuxiliary = eventPath.some((node) => node instanceof Element
            && (node.classList.contains("dcui-native-settings-auxiliary")
              || node.classList.contains("dcui-native-settings-nested")));
          if (closesAuxiliary) {
            window.setTimeout(() => {
              if (!overlay.hidden && settingsModalState) this.positionPanel();
            }, 0);
            return;
          }
          if (settingsModalState?.closing) return;
          window.setTimeout(() => this.close({ callNative: false }), 0);
        }
      });
      const closeSettingsOnOutside = (event) => {
        if (overlay.hidden || !settingsModalState) return;
        if (event.target.closest("#dcui-settings-modal .dcui-settings-modal-dialog")) return;
        if (event.target.closest("#dcui-sidebar .dcui-gallery-settings")) return;
        this.close();
      };
      document.addEventListener("pointerdown", closeSettingsOnOutside, true);
      document.addEventListener("click", closeSettingsOnOutside, true);
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !overlay.hidden) this.close();
      });
      const reposition = () => {
        if (!overlay.hidden && settingsModalState) {
          this.positionPanel();
        }
      };
      window.addEventListener("resize", reposition, { passive: true });
      window.addEventListener("scroll", reposition, { passive: true });
      this.injectStyle();
    },

    labelForButton(button) {
      const item = button?.closest("li");
      const labelCopy = (item?.querySelector("label") || button)?.cloneNode(true);
      labelCopy?.querySelectorAll(".new, .blind, script").forEach((node) => node.remove());
      return cleanText(labelCopy?.textContent || button?.textContent || item?.textContent);
    },

    runNativeInline(button) {
      const inlineHandler = button?.getAttribute("onclick");
      if (!inlineHandler) return false;
      const runner = document.createElement("button");
      runner.type = "button";
      runner.hidden = true;
      runner.tabIndex = -1;
      runner.setAttribute("aria-hidden", "true");
      runner.setAttribute("onclick", inlineHandler);
      document.body.appendChild(runner);
      try {
        runner.click();
        return true;
      } finally {
        runner.remove();
      }
    },

    arm(label, trigger) {
      if (settingsModalState) this.close();
      settingsModalLastTrigger = trigger || document.activeElement;
      document.querySelectorAll(".dcui-settings-trigger-active")
        .forEach((node) => node.classList.remove("dcui-settings-trigger-active"));
      settingsModalLastTrigger?.closest("li")?.classList.add("dcui-settings-trigger-active");
      this.showPending(label);
      settingsModalTimers.forEach((timer) => window.clearTimeout(timer));
      settingsModalArmObserver?.disconnect();
      settingsModalArmObserver = null;
      const capture = () => {
        const source = this.findPopup(label);
        if (!source) return false;
        settingsModalArmObserver?.disconnect();
        settingsModalArmObserver = null;
        this.open(source, label);
        return true;
      };
      settingsModalTimers = [0, 40, 120, 300, 700, 1400, 2600, 5000, 9000]
        .map((delay) => window.setTimeout(capture, delay));
      if (typeof MutationObserver === "function") {
        settingsModalArmObserver = new MutationObserver(capture);
        settingsModalArmObserver.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["class", "style", "hidden"],
        });
        settingsModalTimers.push(window.setTimeout(() => {
          settingsModalArmObserver?.disconnect();
          settingsModalArmObserver = null;
        }, 10000));
      }
      settingsModalTimers.push(window.setTimeout(() => this.showLoadFailure(label), 10000));
    },

    showPending(label) {
      const overlay = document.getElementById("dcui-settings-modal");
      const host = overlay?.querySelector(".dcui-settings-modal-host");
      if (!overlay || !host) return;
      overlay.querySelector("#dcui-settings-modal-title").textContent = label || "설정";
      overlay.querySelector(".dcui-settings-modal-dialog").dataset.source = "";
      host.innerHTML = '<div class="dcui-settings-loading" role="status">설정을 불러오는 중입니다.</div>';
      overlay.hidden = false;
      this.positionPanel();
    },

    showLoadFailure(label) {
      if (settingsModalState) return;
      const overlay = document.getElementById("dcui-settings-modal");
      const host = overlay?.querySelector(".dcui-settings-modal-host");
      if (!overlay || overlay.hidden || !host) return;
      overlay.querySelector("#dcui-settings-modal-title").textContent = label || "설정";
      host.innerHTML = '<div class="dcui-settings-loading dcui-settings-load-failed">설정 데이터를 불러오지 못했습니다.<small>로그인 상태나 네트워크 연결을 확인한 뒤 다시 눌러 주세요.</small></div>';
      if (label.includes("이용자 메모")) settingsUserMemoOpen = false;
    },

    selectorFor(label) {
      if (label.includes("이용자 메모")) return "#user_memo_config";
      if (label.includes("차단 설정")) return "#user_block";
      if (label.includes("자동 짤방")) return "#autozzal_setting_pop";
      if (label.includes("머리말") || label.includes("꼬리말")) return "#headTail_lay";
      if (label.includes("스포일러")) return "#spoiler_set_lyr";
      if (label.includes("동영상 설정")) return "#movie_set_lyr";
      if (label.includes("신뢰할 수 있는 사이트")) {
        return "#trusted_site_config, #trusted_site_set_lyr, #trusted_site_lyr, #trusted_site_pop, .trusted_site_wrap";
      }
      return "";
    },

    normalizePopup(node) {
      if (!node) return null;
      return node.matches(".pop_wrap") ? node : (node.closest(".pop_wrap") || node);
    },

    knownPopup(label) {
      const selector = this.selectorFor(label);
      const explicit = selector ? document.querySelector(selector) : null;
      if (explicit) return this.normalizePopup(explicit);
      if (label.includes("이용자 메모")) {
        return this.normalizePopup(document.querySelector("#user_memo_setting, #user_memo_table"));
      }
      if (label.includes("신뢰할 수 있는 사이트")) {
        return this.normalizePopup(document.querySelector("#trusted_site_table"));
      }
      return null;
    },

    isVisible(node) {
      if (!node || node.hidden) return false;
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    },

    popupCandidates() {
      return [...document.querySelectorAll(".pop_wrap")].filter((node) => {
        if (node.closest("#dcui-sidebar, #dcui-settings-modal, #alarmList, #alarmConf")) return false;
        if (["relation_popup", "visit_history_lyr", "my_favorite"].includes(node.id)) return false;
        return this.isVisible(node);
      });
    },

    findPopup(label) {
      return this.knownPopup(label) || this.popupCandidates()[0] || null;
    },

    open(source, label) {
      const overlay = document.getElementById("dcui-settings-modal");
      const host = overlay?.querySelector(".dcui-settings-modal-host");
      if (!overlay || !host || !source) return;
      if (settingsModalState?.primary === source && host.contains(source)) {
        this.moveAuxiliaryLayers();
        overlay.hidden = false;
        return;
      }

      if (settingsModalState) this.close({ callNative: false });
      host.replaceChildren();
      settingsModalState = { primary: source, entries: [], observer: null, closing: false };
      const nativeTitle = cleanText(source.querySelector(".pop_head h3, .pop_head strong")?.textContent);
      overlay.querySelector("#dcui-settings-modal-title").textContent = nativeTitle || label || "설정";
      overlay.querySelector(".dcui-settings-modal-dialog").dataset.source = source.id || "";
      this.moveLayer(source, false);
      overlay.hidden = false;
      this.positionPanel();
      this.moveAuxiliaryLayers();
      window.requestAnimationFrame(() => this.positionPanel());

      const observer = new MutationObserver(() => {
        if (!settingsModalState || settingsModalState.closing) return;
        window.requestAnimationFrame(() => {
          if (!settingsModalState || settingsModalState.closing) return;
          if (!this.isVisible(settingsModalState.primary)) {
            this.close({ callNative: false });
            return;
          }
          this.moveAuxiliaryLayers();
        });
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden"],
      });
      settingsModalState.observer = observer;
    },

    positionPanel() {
      const overlay = document.getElementById("dcui-settings-modal");
      const dialog = overlay?.querySelector(".dcui-settings-modal-dialog");
      const trigger = settingsModalLastTrigger;
      if (!dialog || !trigger?.isConnected) return;
      const anchor = trigger.closest("li") || trigger;
      const card = trigger.closest(".dcui-gallery-settings") || trigger.closest("#dcui-sidebar") || anchor;
      const anchorRect = anchor.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const edge = 12;
      const gap = 8;
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
      const sourceId = settingsModalState?.primary?.id || "";
      const compactPanel = /trusted|spoiler/i.test(sourceId);
      const preferredWidth = compactPanel ? 360 : 400;
      const targetWidth = Math.min(preferredWidth, Math.max(0, viewportWidth - edge * 2));
      const adjacentLeft = Math.round(cardRect.right + gap);
      const availableRight = viewportWidth - adjacentLeft - edge;
      const adjacentFits = availableRight >= targetWidth;
      const width = targetWidth;
      const constrained = !adjacentFits;
      const left = constrained
        ? Math.max(edge, viewportWidth - width - edge)
        : adjacentLeft;
      const top = Math.max(edge, Math.min(Math.round(anchorRect.top), viewportHeight - 150));
      dialog.dataset.constrained = constrained ? "true" : "false";
      dialog.style.left = `${left}px`;
      dialog.style.top = `${top}px`;
      dialog.style.width = `${width}px`;
      dialog.style.maxHeight = `${Math.max(138, viewportHeight - top - edge)}px`;
    },

    moveLayer(node, auxiliary) {
      const host = document.querySelector("#dcui-settings-modal .dcui-settings-modal-host");
      if (!host || !node || settingsModalState?.entries.some((entry) => entry.node === node)) return;
      settingsModalState.entries.push({
        node,
        parent: node.parentNode,
        nextSibling: node.nextSibling,
        style: node.getAttribute("style"),
      });
      node.classList.add("dcui-native-settings-layer");
      node.classList.toggle("dcui-native-settings-auxiliary", auxiliary);
      node.style.display = "block";
      node.style.position = "static";
      node.style.inset = "auto";
      node.style.width = "100%";
      node.style.maxWidth = "100%";
      node.style.height = "auto";
      node.style.margin = auxiliary ? "10px 0 0" : "0";
      node.style.transform = "none";
      host.appendChild(node);
    },

    moveAuxiliaryLayers() {
      const primary = settingsModalState?.primary;
      if (!primary) return;
      if (primary.id === "user_memo_config" || primary.querySelector("#user_memo_table")) {
        primary.querySelectorAll("#user_memo_table .memo_list .btn-wrap > button")
          .forEach((button) => {
            button.title = "메모 수정";
            button.setAttribute("aria-label", `${cleanText(button.textContent)} 메모 수정`);
          });
      }
      for (const node of this.popupCandidates()) {
        if (node === primary || primary.contains(node)) continue;
        this.moveLayer(node, true);
      }
      for (const node of primary.querySelectorAll(".pop_wrap")) {
        if (!this.isVisible(node)) continue;
        node.classList.add("dcui-native-settings-nested");
      }
    },

    close(options = {}) {
      settingsModalTimers.forEach((timer) => window.clearTimeout(timer));
      settingsModalTimers = [];
      settingsModalArmObserver?.disconnect();
      settingsModalArmObserver = null;
      const overlay = document.getElementById("dcui-settings-modal");
      const state = settingsModalState;
      const closingUserMemo = settingsUserMemoOpen
        || settingsModalLastTrigger?.id === "btn_user_memo_set"
        || state?.primary?.matches?.("#user_memo_config");
      if (closingUserMemo) settingsUserMemoOpen = false;
      if (!state) {
        if (overlay) overlay.hidden = true;
        overlay?.querySelector(".dcui-settings-modal-host")?.replaceChildren();
        document.querySelectorAll(".dcui-settings-trigger-active")
          .forEach((node) => node.classList.remove("dcui-settings-trigger-active"));
        if (settingsModalLastTrigger?.isConnected) settingsModalLastTrigger.focus({ preventScroll: true });
        settingsModalLastTrigger = null;
        return;
      }
      state.closing = true;
      state.observer?.disconnect();

      if (options.callNative !== false) {
        const closeButton = state.primary.querySelector(".poply_whiteclose, .poply_bgblueclose, .poply_greyclose, .poply_bgclose, .poply_close, .btn_close");
        try {
          closeButton?.click();
        } catch (_error) {
          // The restored layer is hidden below even if the native close handler fails.
        }
      }

      for (const entry of [...state.entries].reverse()) {
        const { node, parent, nextSibling, style } = entry;
        node.classList.remove("dcui-native-settings-layer", "dcui-native-settings-auxiliary");
        node.querySelectorAll(".dcui-native-settings-nested")
          .forEach((nested) => nested.classList.remove("dcui-native-settings-nested"));
        if (style == null) node.removeAttribute("style");
        else node.setAttribute("style", style);
        if (!node.isConnected) continue;
        if (parent?.isConnected) parent.insertBefore(node, nextSibling?.isConnected ? nextSibling : null);
        else document.body.appendChild(node);
        node.style.display = "none";
      }
      overlay.hidden = true;
      overlay.querySelector(".dcui-settings-modal-host")?.replaceChildren();
      settingsModalState = null;
      document.querySelectorAll(".dcui-settings-trigger-active")
        .forEach((node) => node.classList.remove("dcui-settings-trigger-active"));
      if (settingsModalLastTrigger?.isConnected) settingsModalLastTrigger.focus({ preventScroll: true });
      settingsModalLastTrigger = null;
    },

    injectStyle() {
      if (document.getElementById("dcui-settings-modal-style")) return;
      const style = document.createElement("style");
      style.id = "dcui-settings-modal-style";
      style.textContent = `
        #dcui-settings-modal {
          --dcui-settings-text: 12px;
          position: fixed;
          z-index: 12000;
          inset: 0;
          box-sizing: border-box;
          background: transparent;
          font-family: var(--dcui-font);
          pointer-events: none;
        }
        .dcui-native-settings-anchor {
          display: contents;
        }
        .dcui-native-settings-anchor > .gall_issuebox {
          display: none !important;
        }
        #dcui-settings-modal[hidden] {
          display: none;
        }
        #dcui-settings-modal .dcui-settings-modal-dialog {
          position: fixed;
          display: grid;
          grid-template-rows: 28px minmax(0, 1fr);
          box-sizing: border-box;
          border: 1px solid var(--dcui-color-border-strong);
          border-top: 2px solid var(--dcui-color-nav-light);
          border-radius: 0;
          background: var(--dcui-color-surface);
          box-shadow: 0 3px 12px rgba(28, 32, 52, 0.18);
          overflow: hidden;
          pointer-events: auto;
          font: var(--dcui-settings-text)/1.25 var(--dcui-font);
        }
        #dcui-settings-modal .dcui-settings-modal-dialog > header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 6px 0 8px;
          border-bottom: 1px solid var(--dcui-color-border-strong);
          background: var(--dcui-color-surface-muted);
          color: var(--dcui-color-nav);
          font-size: 13px;
        }
        #dcui-settings-modal .dcui-settings-modal-close {
          width: 20px;
          height: 20px;
          border: 0;
          padding: 0;
          background: transparent;
          color: var(--dcui-color-muted);
          font: 16px/20px Arial, sans-serif;
          cursor: pointer;
        }
        #dcui-settings-modal .dcui-settings-modal-close:hover {
          color: var(--dcui-color-link);
        }
        #dcui-settings-modal .dcui-settings-modal-dialog[data-source="user_memo_config"] .dcui-settings-modal-close {
          display: none !important;
        }
        #dcui-settings-modal #user_memo_config > .pop_content > .poply_whiteclose {
          display: none !important;
        }
        #dcui-settings-modal .dcui-settings-modal-host {
          min-height: 0;
          overflow: auto;
          padding: 4px;
          background: var(--dcui-color-surface);
        }
        #dcui-settings-modal .dcui-settings-loading {
          min-height: 54px;
          box-sizing: border-box;
          padding: 13px 9px;
          border: 1px solid var(--dcui-color-border-soft);
          background: var(--dcui-color-surface-notice);
          color: var(--dcui-color-muted);
          font-size: var(--dcui-settings-text);
          text-align: center;
        }
        #dcui-settings-modal .dcui-settings-loading small {
          display: block;
          margin-top: 4px;
          color: var(--dcui-color-faint);
          font-size: var(--dcui-settings-text);
        }
        #dcui-settings-modal .dcui-native-settings-layer,
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content {
          box-sizing: border-box;
          max-width: 100%;
        }
        #dcui-settings-modal .dcui-native-settings-layer {
          min-width: 0 !important;
          border: 0 !important;
          background: transparent !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content,
        #dcui-settings-modal .dcui-native-settings-layer.pop_content {
          position: static !important;
          width: 100% !important;
          min-width: 0 !important;
          height: auto !important;
          margin: 0 !important;
          border: 1px solid var(--dcui-color-border-strong) !important;
          background: var(--dcui-color-surface) !important;
          color: var(--dcui-color-text-soft);
          font: var(--dcui-settings-text)/1.25 var(--dcui-font) !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content > .pop_head:first-child,
        #dcui-settings-modal .dcui-native-settings-layer > .poply_whiteclose,
        #dcui-settings-modal .dcui-native-settings-layer > .poply_bgblueclose,
        #dcui-settings-modal .dcui-native-settings-layer > .poply_greyclose,
        #dcui-settings-modal .dcui-native-settings-layer > .poply_bgclose,
        #dcui-settings-modal .dcui-native-settings-layer > .poply_close,
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content > .poply_whiteclose,
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content > .poply_bgblueclose,
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content > .poply_greyclose,
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content > .poply_bgclose,
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content > .poply_close {
          display: none !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .inner {
          box-sizing: border-box;
          max-width: 100%;
        }
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content > .inner,
        #dcui-settings-modal .dcui-native-settings-layer.pop_content > .inner {
          width: 100% !important;
          padding: 5px 6px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer button,
        #dcui-settings-modal .dcui-native-settings-layer input,
        #dcui-settings-modal .dcui-native-settings-layer textarea,
        #dcui-settings-modal .dcui-native-settings-layer select {
          font-family: var(--dcui-font) !important;
          font-size: var(--dcui-settings-text) !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer p,
        #dcui-settings-modal .dcui-native-settings-layer h4,
        #dcui-settings-modal .dcui-native-settings-layer label,
        #dcui-settings-modal .dcui-native-settings-layer li,
        #dcui-settings-modal .dcui-native-settings-layer a {
          font-size: var(--dcui-settings-text) !important;
          line-height: 1.25 !important;
          word-break: keep-all;
          overflow-wrap: break-word;
        }
        #dcui-settings-modal .dcui-native-settings-layer .cont_tit {
          font-size: var(--dcui-settings-text) !important;
          line-height: 1.25 !important;
          white-space: nowrap;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tabcontent,
        #dcui-settings-modal .dcui-native-settings-layer .tabbox,
        #dcui-settings-modal .dcui-native-settings-layer .set_cont,
        #dcui-settings-modal .dcui-native-settings-layer .scrollarea,
        #dcui-settings-modal .dcui-native-settings-layer .textarea_box,
        #dcui-settings-modal .dcui-native-settings-layer .sch_box {
          box-sizing: border-box;
          max-width: 100%;
        }
        #dcui-settings-modal .dcui-native-settings-layer textarea,
        #dcui-settings-modal .dcui-native-settings-layer input[type="text"] {
          box-sizing: border-box;
          max-width: 100%;
        }
        #dcui-settings-modal .dcui-native-settings-layer input[type="text"],
        #dcui-settings-modal .dcui-native-settings-layer select {
          height: 22px !important;
          min-height: 22px !important;
          padding: 2px 4px !important;
          line-height: 16px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox {
          display: flex;
          box-sizing: border-box !important;
          width: 100% !important;
          height: 23px !important;
          min-height: 23px !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          border-bottom: 1px solid var(--dcui-color-nav-light) !important;
          background: var(--dcui-color-surface-muted) !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox button {
          display: flex !important;
          box-sizing: border-box !important;
          min-width: 0;
          width: auto !important;
          height: 23px !important;
          min-height: 23px !important;
          flex: 1 1 auto;
          align-items: center;
          justify-content: center;
          margin: 0 !important;
          border: 0 !important;
          border-right: 1px solid var(--dcui-color-border-strong) !important;
          padding: 0 5px !important;
          background: var(--dcui-color-surface-muted) !important;
          color: var(--dcui-color-text-soft) !important;
          font: var(--dcui-settings-text)/21px var(--dcui-font) !important;
          cursor: pointer;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox button:last-child {
          border-right: 0 !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox button.on {
          position: relative;
          height: 23px !important;
          margin-bottom: 0 !important;
          border: 1px solid var(--dcui-color-nav-light) !important;
          border-bottom-color: var(--dcui-color-on-accent) !important;
          background: var(--dcui-color-surface) !important;
          color: var(--dcui-color-link) !important;
          font-weight: 700 !important;
          z-index: 1;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox button p {
          display: block !important;
          margin: 0 !important;
          padding: 0 !important;
          font: inherit !important;
          white-space: nowrap !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox button .gallname,
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox button p.gallname {
          display: none !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox + .inner {
          margin: 0 !important;
          padding: 4px 6px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox + .inner > .tabcontent,
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox + .inner > .tabcontent > .tabbox {
          margin-top: 0 !important;
          padding-top: 0 !important;
        }
        #dcui-settings-modal #user_memo_setting > .tabbox,
        #dcui-settings-modal #user_memo_cont,
        #dcui-settings-modal #autozzal_setting_pop .tabcontent,
        #dcui-settings-modal #headTail_lay .tabcontent {
          margin-top: 0 !important;
          padding-top: 0 !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .btn_box {
          box-sizing: border-box;
          max-width: 100%;
        }
        #dcui-settings-modal .dcui-native-settings-layer .btn_box > button {
          min-width: 44px !important;
          height: 22px !important;
          padding: 0 7px !important;
          line-height: 20px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content > .btn_box,
        #dcui-settings-modal .dcui-native-settings-layer.pop_content > .btn_box {
          position: static !important;
          display: flex !important;
          box-sizing: border-box !important;
          width: 100% !important;
          min-height: 30px !important;
          height: 30px !important;
          align-items: center;
          justify-content: center;
          gap: 4px;
          margin: 0 !important;
          padding: 4px 6px !important;
          border-top: 1px solid var(--dcui-color-border-strong);
        }
        #dcui-settings-modal .dcui-native-settings-layer .pop_info {
          box-sizing: border-box;
          min-height: 0 !important;
          padding: 5px 6px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .pop_bg {
          display: none !important;
        }
        #dcui-settings-modal #user_memo_config .umome_wrap,
        #dcui-settings-modal #user_memo_setting,
        #dcui-settings-modal #user_memo_setting > .tabbox,
        #dcui-settings-modal #user_memo_cont,
        #dcui-settings-modal #user_memo_table,
        #dcui-settings-modal #user_memo_search {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
          margin-left: 0 !important;
          margin-right: 0 !important;
        }
        #dcui-settings-modal #user_memo_cont > .inr,
        #dcui-settings-modal #user_memo_table > .inr.flex {
          display: flex !important;
          width: 100% !important;
          align-items: center;
          gap: 5px;
          padding-left: 0 !important;
          padding-right: 0 !important;
        }
        #dcui-settings-modal #user_memo_cont .cont_tit,
        #dcui-settings-modal #user_memo_table .cont_tit {
          min-width: 0;
          margin: 0 !important;
          font-size: var(--dcui-settings-text) !important;
        }
        #dcui-settings-modal #user_memo_cont .textarea_box,
        #dcui-settings-modal #user_memo_cont textarea {
          width: 100% !important;
        }
        #dcui-settings-modal #user_memo_cont textarea {
          min-height: 44px !important;
          padding: 4px !important;
          line-height: 1.3 !important;
          resize: vertical;
        }
        #dcui-settings-modal #user_memo_cont .info_txt {
          margin-top: 5px !important;
          font-size: var(--dcui-settings-text) !important;
          word-break: keep-all;
        }
        #dcui-settings-modal #user_memo_cont .info_txt p {
          margin: 1px 0 !important;
        }
        #dcui-settings-modal #user_memo_table > .inr.flex {
          flex-wrap: wrap;
        }
        #dcui-settings-modal #user_memo_table .btn_tabbox {
          margin-left: auto;
          white-space: nowrap;
        }
        #dcui-settings-modal #user_memo_table .btn_txtbox {
          white-space: nowrap;
        }
        #dcui-settings-modal #user_memo_table .btn_txtbox.copydel > button {
          box-sizing: border-box !important;
          min-height: 22px !important;
          height: 22px !important;
          margin: 0 !important;
          padding: 0 6px !important;
          border: 1px solid var(--dcui-color-border-strong) !important;
          line-height: 20px !important;
        }
        #dcui-settings-modal #user_memo_table .memo_list {
          box-sizing: border-box;
          width: 100% !important;
          max-width: 100% !important;
          max-height: 125px;
          margin: 0 !important;
          padding: 0 !important;
          overflow-x: hidden !important;
          overflow-y: auto !important;
        }
        #dcui-settings-modal #user_memo_table .memo_list li {
          position: relative !important;
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
          min-height: 18px !important;
          height: 18px !important;
          margin: 0 !important;
          padding: 0 !important;
          list-style: none !important;
        }
        #dcui-settings-modal #user_memo_table .memo_list li::after {
          top: 50vh !important;
          bottom: auto !important;
        }
        #dcui-settings-modal #user_memo_table .memo_list .btn-wrap,
        #dcui-settings-modal #user_memo_table .memo_list .btn-wrap > .btn {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
          min-height: 18px !important;
          height: 18px !important;
          margin: 0 !important;
          padding: 0 3px !important;
          text-align: left !important;
        }
        #dcui-settings-modal #user_memo_table .memo_list .checkbox {
          display: flex !important;
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          align-items: center !important;
          gap: 2px;
        }
        #dcui-settings-modal #user_memo_table .memo_list label,
        #dcui-settings-modal #user_memo_table .memo_list .nik,
        #dcui-settings-modal #user_memo_table .memo_list .mone {
          display: inline !important;
          margin: 0 !important;
          padding: 0 !important;
          font: var(--dcui-settings-text)/18px var(--dcui-font) !important;
          white-space: nowrap !important;
        }
        #dcui-settings-modal #user_memo_search {
          display: flex !important;
          align-items: stretch;
          gap: 4px;
          min-height: 22px !important;
          height: 22px !important;
          margin: 4px 0 0 !important;
          padding: 0 !important;
        }
        #dcui-settings-modal #user_memo_search .array_latest {
          position: relative !important;
          inset: 0 auto auto 0 !important;
          display: block !important;
          flex: 0 0 60px;
          width: 60px !important;
          min-width: 60px !important;
          max-width: 60px !important;
          margin: 0 !important;
          padding: 0 !important;
          align-self: stretch !important;
          transform: translateY(-1px) !important;
        }
        #dcui-settings-modal #user_memo_search .array_latest > .select_area {
          position: relative !important;
          display: block !important;
          width: 60px !important;
          min-width: 60px !important;
          max-width: 60px !important;
          margin: 0 !important;
          transform: none !important;
          overflow: hidden !important;
        }
        #dcui-settings-modal #user_memo_search .intbox {
          display: flex !important;
          min-width: 0;
          flex: 1;
          width: auto !important;
          margin: 0 !important;
        }
        #dcui-settings-modal #user_memo_search .intbox input {
          min-width: 0;
          width: 100% !important;
          flex: 1;
        }
        #dcui-settings-modal .dcui-native-settings-layer :is(.select_box, .ul_selectric),
        #dcui-settings-modal .dcui-native-settings-layer .select_area,
        #dcui-settings-modal .dcui-native-settings-layer .intbox,
        #dcui-settings-modal .dcui-native-settings-layer .intbox > :is(input, button) {
          box-sizing: border-box !important;
          min-height: 22px !important;
          height: 22px !important;
          line-height: 20px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .select_area {
          position: relative !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 0 18px 0 5px !important;
          overflow: hidden !important;
          white-space: nowrap !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .select_area > .icon_option_more {
          position: absolute !important;
          inset: 50% 5px auto auto !important;
          display: block !important;
          width: 9px !important;
          min-width: 9px !important;
          max-width: 9px !important;
          height: 6px !important;
          min-height: 6px !important;
          max-height: 6px !important;
          margin: 0 !important;
          padding: 0 !important;
          transform: translateY(-50%) !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .intbox {
          display: flex !important;
          min-width: 0 !important;
          align-items: stretch !important;
          gap: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .intbox > input {
          min-width: 0 !important;
          flex: 1 1 auto;
        }
        #dcui-settings-modal .dcui-native-settings-layer .intbox > button {
          flex: 0 0 auto;
          margin: 0 !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer :is(
          .tab_menubox > button,
          .block_tab > button,
          .btn_tabbox > button,
          .btn_txtbox > button,
          .btn_box > button,
          .select_area,
          .intbox > button,
          .btn_enroll,
          .radiobox > label,
          .cont_tit
        ) {
          max-width: 100% !important;
          white-space: nowrap !important;
        }
        #dcui-settings-modal #trusted_site_config .inner,
        #dcui-settings-modal #trusted_site_table {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
        }
        #dcui-settings-modal #trusted_site_config .trusted_site_wrap > .inner {
          height: auto !important;
          min-height: 0 !important;
          max-height: 270px !important;
          overflow: auto !important;
        }
        #dcui-settings-modal #trusted_site_config .scrollarea {
          height: auto !important;
          max-height: 260px !important;
          overflow: auto !important;
        }
        #dcui-settings-modal #trusted_site_config .empty_box {
          display: flex;
          box-sizing: border-box !important;
          min-height: 110px !important;
          height: 110px !important;
          align-items: center;
          justify-content: center;
        }
        #dcui-settings-modal #trusted_site_table .site_list {
          margin: 0;
          padding: 0;
          list-style: none;
        }
        #dcui-settings-modal #trusted_site_table .site_list li {
          display: flex;
          min-height: 23px;
          align-items: center;
          gap: 3px;
          border-bottom: 1px solid var(--dcui-color-border-soft);
          padding: 0 3px;
        }
        #dcui-settings-modal #trusted_site_table .site_list p {
          min-width: 0;
          flex: 1;
          width: auto !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: var(--dcui-settings-text) !important;
        }
        #dcui-settings-modal #trusted_site_table .site_list .del {
          display: inline-flex !important;
          box-sizing: border-box !important;
          width: 26px !important;
          min-width: 26px !important;
          max-width: 26px !important;
          height: 20px !important;
          min-height: 20px !important;
          flex: 0 0 26px !important;
          align-items: center !important;
          justify-content: center !important;
          margin: 0 !important;
          border: 0;
          padding: 0 !important;
          background: transparent;
          background-image: none !important;
          color: var(--dcui-color-muted);
          font: var(--dcui-settings-text)/1.3 var(--dcui-font);
          text-indent: 0 !important;
          white-space: nowrap !important;
          word-break: keep-all !important;
          overflow-wrap: normal !important;
          cursor: pointer;
        }
        #dcui-settings-modal #trusted_site_table .site_list .del:hover {
          color: var(--dcui-color-link);
          text-decoration: underline;
        }
        #dcui-settings-modal #user_block .block_setting_box,
        #dcui-settings-modal #user_block .block_setting_box > .inner,
        #dcui-settings-modal #user_block .tabcontent,
        #dcui-settings-modal #user_block .pop_info,
        #dcui-settings-modal #user_block .word_wrap,
        #dcui-settings-modal #user_block .set_cont,
        #dcui-settings-modal #user_block .block_list {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
          margin-left: 0 !important;
          margin-right: 0 !important;
        }
        #dcui-settings-modal #user_block .block_setting_box,
        #dcui-settings-modal #user_block .block_setting_box > .inner,
        #dcui-settings-modal #user_block .tabcontent,
        #dcui-settings-modal #user_block .word_wrap {
          min-height: 0 !important;
          height: auto !important;
        }
        #dcui-settings-modal #user_block .tabcontent {
          padding-left: 0 !important;
          padding-right: 0 !important;
          overflow-x: hidden !important;
        }
        #dcui-settings-modal #user_block .block_tab {
          display: flex !important;
          box-sizing: border-box !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        #dcui-settings-modal #user_block .block_tab button {
          width: auto !important;
          min-width: 0 !important;
          height: 23px !important;
          flex: 1 1 0;
          margin: 0 !important;
          padding: 0 5px !important;
          line-height: 21px !important;
        }
        #dcui-settings-modal #user_block,
        #dcui-settings-modal #user_block button,
        #dcui-settings-modal #user_block input,
        #dcui-settings-modal #user_block label,
        #dcui-settings-modal #user_block p,
        #dcui-settings-modal #user_block h4 {
          font-size: var(--dcui-settings-text) !important;
          line-height: 1.25 !important;
        }
        #dcui-settings-modal #user_block .pop_content.block_setting_wrap {
          overflow: hidden !important;
        }
        #dcui-settings-modal #user_block .pop_content > .pop_info {
          min-height: 0 !important;
          padding: 4px 6px !important;
        }
        #dcui-settings-modal #user_block .pop_content > .pop_info p,
        #dcui-settings-modal #user_block .tabcontent > .pop_info h4,
        #dcui-settings-modal #user_block .tabcontent > .pop_info p {
          width: auto !important;
          margin: 0 !important;
        }
        #dcui-settings-modal #user_block .all_setting > .pop_info,
        #dcui-settings-modal #user_block .part_setting > .part_schbox + .pop_info {
          position: relative !important;
          display: grid !important;
          grid-template-columns: minmax(0, 1fr) 66px;
          grid-template-areas:
            "block-title block-switch"
            "block-description block-switch";
          min-height: 42px !important;
          align-items: center;
          column-gap: 7px;
          row-gap: 2px;
          padding: 5px 6px !important;
        }
        #dcui-settings-modal #user_block .all_setting > .pop_info h4,
        #dcui-settings-modal #user_block .part_setting > .part_schbox + .pop_info h4 {
          grid-area: block-title;
          display: inline-flex !important;
          align-items: center;
          white-space: nowrap;
        }
        #dcui-settings-modal #user_block .part_setting > .part_schbox + .pop_info h4 .icon_mini,
        #dcui-settings-modal #user_block .part_setting > .part_schbox + .pop_info h4 .icon_person {
          display: none !important;
        }
        #dcui-settings-modal #user_block .all_setting > .pop_info p,
        #dcui-settings-modal #user_block .part_setting > .part_schbox + .pop_info p {
          grid-area: block-description;
          min-width: 0;
          padding-right: 0 !important;
          word-break: keep-all;
          overflow-wrap: normal;
        }
        #dcui-settings-modal #user_block .all_setting > .pop_info .setting_onoff,
        #dcui-settings-modal #user_block .part_setting > .part_schbox + .pop_info .setting_onoff {
          position: static !important;
          grid-area: block-switch;
          width: 66px !important;
          margin: 0 !important;
          justify-self: end;
          align-self: center;
        }
        #dcui-settings-modal #user_block .word_wrap {
          padding: 0 6px !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text {
          grid-template-columns: 70px minmax(0, 1fr) 40px;
          min-height: 35px !important;
          height: auto !important;
          padding: 6px 0 !important;
          border-bottom: 1px dashed var(--dcui-color-border-strong);
        }
        #dcui-settings-modal #user_block .set_cont.add_text .cont_tit {
          display: block !important;
          justify-self: start;
          align-self: center;
          width: 70px !important;
          padding: 0 !important;
          text-align: left !important;
          white-space: nowrap !important;
          word-break: normal !important;
          overflow-wrap: normal !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text .intxt,
        #dcui-settings-modal #user_block .part_schbox .set_cont .intxt {
          box-sizing: border-box !important;
          width: 100% !important;
          min-width: 0 !important;
          height: 22px !important;
          padding: 2px 4px !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text .btn_enroll,
        #dcui-settings-modal #user_block .part_schbox .set_cont .btn_enroll {
          box-sizing: border-box !important;
          width: 40px !important;
          min-width: 40px !important;
          height: 22px !important;
          padding: 0 4px !important;
          line-height: 20px !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text .block_list:empty {
          display: none !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text .block_list:not(:empty) {
          display: flex !important;
          flex-wrap: wrap;
          gap: 3px 6px;
          min-height: 0 !important;
          height: auto !important;
          padding: 4px 0 0 !important;
        }
        #dcui-settings-modal #user_block .part_setting > .pop_info:first-child {
          display: block !important;
          min-height: 0 !important;
          padding: 5px 6px !important;
        }
        #dcui-settings-modal #user_block .part_setting > .pop_info:first-child h4 {
          margin-bottom: 4px !important;
          white-space: nowrap;
        }
        #dcui-settings-modal #user_block .block_list.gall {
          display: flex !important;
          flex-wrap: wrap;
          align-items: center;
          gap: 3px 7px;
          max-height: 58px;
          overflow: auto;
          padding: 0 !important;
        }
        #dcui-settings-modal #user_block .block_list.gall li,
        #dcui-settings-modal #user_block .block_list.gall li > span {
          display: inline-flex !important;
          width: auto !important;
          align-items: center;
          white-space: nowrap;
        }
        #dcui-settings-modal #user_block .block_list.gall li {
          min-height: 16px !important;
          height: 16px !important;
          gap: 2px;
          margin: 0 !important;
          padding: 0 !important;
          font-size: var(--dcui-settings-text) !important;
          line-height: 16px !important;
        }
        #dcui-settings-modal #user_block .block_list.gall li > span {
          min-width: 0;
          height: 16px !important;
          font: var(--dcui-settings-text)/16px var(--dcui-font) !important;
        }
        #dcui-settings-modal #user_block .block_list.gall .icon_mini,
        #dcui-settings-modal #user_block .block_list.gall .icon_person {
          display: none !important;
        }
        #dcui-settings-modal #user_block .block_list.gall li > button {
          position: static !important;
          display: inline-flex !important;
          width: 12px !important;
          min-width: 12px !important;
          height: 12px !important;
          align-items: center;
          justify-content: center;
          margin: 0 !important;
          padding: 0 !important;
        }
        #dcui-settings-modal #user_block .part_schbox {
          display: grid !important;
          grid-template-columns: max-content minmax(0, 1fr);
          grid-template-areas:
            "gallery-title gallery-types"
            "gallery-search gallery-search"
            "gallery-results gallery-results"
            "gallery-empty gallery-empty";
          box-sizing: border-box !important;
          width: 100% !important;
          min-height: 0 !important;
          gap: 5px 6px;
          padding: 6px 6px 10px !important;
          overflow: visible !important;
        }
        #dcui-settings-modal #user_block .part_schbox + .pop_info {
          margin-top: 5px !important;
          border-top: 1px solid var(--dcui-color-border-strong);
        }
        #dcui-settings-modal #user_block .part_schbox .fl {
          float: none !important;
        }
        #dcui-settings-modal #user_block .part_schbox .gall_sel_tit {
          grid-area: gallery-title;
          margin: 0 !important;
          white-space: nowrap;
          align-self: center;
        }
        #dcui-settings-modal #user_block .part_schbox > .fl:not(.gall_sel_tit):not(.set_cont) {
          grid-area: gallery-types;
          display: flex !important;
          min-width: 0;
          align-items: center;
          gap: 7px;
          white-space: nowrap;
        }
        #dcui-settings-modal #user_block .part_schbox .radiobox,
        #dcui-settings-modal #user_block .part_schbox .radiobox label {
          display: inline-flex !important;
          align-items: center;
          white-space: nowrap;
        }
        #dcui-settings-modal #user_block .part_schbox .radiobox {
          position: relative !important;
          height: 16px !important;
          gap: 2px;
          padding: 0 !important;
        }
        #dcui-settings-modal #user_block .part_schbox .radiobox input {
          position: absolute !important;
          width: 12px !important;
          height: 12px !important;
          margin: 0 !important;
          opacity: 0;
          cursor: pointer;
        }
        #dcui-settings-modal #user_block .part_schbox .radiobox .checkmark {
          position: static !important;
          display: inline-block !important;
          order: -1;
          box-sizing: border-box !important;
          width: 10px !important;
          height: 10px !important;
          margin: 0 !important;
          border: 1px solid var(--dcui-color-border-control) !important;
          border-radius: 50%;
          background: var(--dcui-color-surface) !important;
        }
        #dcui-settings-modal #user_block .part_schbox .radiobox input:checked + .checkmark {
          border-color: var(--dcui-color-nav-light) !important;
          background: var(--dcui-color-nav-light) !important;
          box-shadow: inset 0 0 0 2px var(--dcui-color-control-highlight);
        }
        #dcui-settings-modal #user_block .part_schbox > .set_cont {
          grid-area: gallery-search;
          display: grid !important;
          grid-template-columns: minmax(0, 1fr) 40px;
          gap: 4px;
          min-height: 0 !important;
          padding: 0 !important;
        }
        #dcui-settings-modal #user_block .part_schbox .block_sch_gall {
          grid-area: gallery-results;
          position: static !important;
          float: none !important;
          box-sizing: border-box !important;
          width: 100% !important;
          min-height: 0 !important;
          height: auto !important;
          max-height: 80px;
          overflow: auto;
          margin: 0 !important;
          padding: 0 !important;
        }
        #dcui-settings-modal #user_block .part_schbox .block_sch_gall:empty {
          display: none !important;
        }
        #dcui-settings-modal #user_block .part_schbox .block_sch_gall:not(:empty) {
          display: block !important;
          border: 1px solid var(--dcui-color-border-strong);
          padding: 3px 5px !important;
        }
        #dcui-settings-modal #user_block .part_schbox .block_sch_gall li {
          min-height: 18px !important;
          margin: 0 !important;
          padding: 0 !important;
          font: var(--dcui-settings-text)/18px var(--dcui-font) !important;
        }
        #dcui-settings-modal #user_block .part_schbox .empty_sch_gall {
          grid-area: gallery-empty;
          margin: 0 !important;
        }
        #dcui-settings-modal #user_block .pop_content.block_setting_wrap > .btn_box {
          position: static !important;
          display: flex !important;
          min-height: 30px !important;
          height: 30px !important;
          align-items: center;
          justify-content: center;
          gap: 4px;
          margin: 0 !important;
          padding: 4px 6px !important;
          border-top: 1px solid var(--dcui-color-border-strong);
        }
        #dcui-settings-modal #autozzal_setting_pop .jjalbang_set,
        #dcui-settings-modal #autozzal_setting_pop .tabcontent,
        #dcui-settings-modal #autozzal_setting_pop .scrollarea,
        #dcui-settings-modal #headTail_lay .txtmark_setting_wrap,
        #dcui-settings-modal #headTail_lay .tabcontent,
        #dcui-settings-modal #headTail_lay .tabbox,
        #dcui-settings-modal #headTail_lay .set_cont {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
          margin-left: 0 !important;
          margin-right: 0 !important;
        }
        #dcui-settings-modal #autozzal_setting_pop .jjalbang_list img,
        #dcui-settings-modal #autozzal_setting_pop .jjalbang_list .jjal {
          max-width: 125px !important;
          max-height: 125px !important;
          object-fit: contain;
        }
        #dcui-settings-modal #autozzal_setting_pop #autozzal_setting > .inner,
        #dcui-settings-modal #autozzal_setting_pop #autozzal_setting > .inner > .tabcontent,
        #dcui-settings-modal #autozzal_setting_pop .jjalbang_set .scrollarea,
        #dcui-settings-modal #autozzal_setting_pop .jjalbang_set .empty_box {
          height: auto !important;
          min-height: 0 !important;
        }
        #dcui-settings-modal #autozzal_setting_pop #autozzal_setting > .inner {
          max-height: 330px !important;
          overflow: auto !important;
        }
        #dcui-settings-modal #autozzal_setting_pop .jjalbang_set .scrollarea {
          max-height: 220px !important;
        }
        #dcui-settings-modal #autozzal_setting_pop .jjalbang_set .empty_box {
          padding: 10px 6px !important;
        }
        #dcui-settings-modal #headTail_lay .pop_info,
        #dcui-settings-modal #headTail_lay .set_cont > .inr {
          box-sizing: border-box !important;
          width: 100% !important;
        }
        #dcui-settings-modal #headTail_lay .set_cont > .inr {
          display: flex !important;
          min-height: 21px;
          align-items: center;
          gap: 5px;
        }
        #dcui-settings-modal #headTail_lay .textarea_box,
        #dcui-settings-modal #headTail_lay textarea {
          width: 100% !important;
        }
        #dcui-settings-modal #headTail_lay textarea {
          min-height: 38px !important;
          padding: 4px !important;
          line-height: 1.3 !important;
          resize: vertical;
        }
        #dcui-settings-modal #headTail_lay label,
        #dcui-settings-modal #headTail_lay h4,
        #dcui-settings-modal #headTail_lay p,
        #dcui-settings-modal #headTail_lay .tit {
          font-size: var(--dcui-settings-text) !important;
          line-height: 1.25 !important;
        }
        #dcui-settings-modal #spoiler_set_lyr .spoiler_setting_wrap,
        #dcui-settings-modal #spoiler_set_lyr .inner,
        #dcui-settings-modal #spoiler_set_lyr .set_cont {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
        }
        #dcui-settings-modal #spoiler_set_lyr .set_cont {
          position: relative;
          min-height: 40px !important;
          padding: 5px 40px 5px 6px !important;
        }
        #dcui-settings-modal #spoiler_set_lyr .set_cont .tit,
        #dcui-settings-modal #spoiler_set_lyr .set_cont .txt {
          width: auto !important;
          margin: 0 !important;
        }
        #dcui-settings-modal #spoiler_set_lyr .set_cont .tit {
          font-size: var(--dcui-settings-text) !important;
          line-height: 1.25 !important;
        }
        #dcui-settings-modal #spoiler_set_lyr .set_cont .txt,
        #dcui-settings-modal #spoiler_set_lyr .pop_info {
          font-size: var(--dcui-settings-text) !important;
          line-height: 1.25 !important;
        }
        #dcui-settings-modal #user_block .pop_info p {
          white-space: normal !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text {
          display: grid !important;
          grid-template-columns: max-content minmax(0, 1fr) auto;
          align-items: center;
          gap: 4px;
        }
        #dcui-settings-modal #user_block .set_cont.add_text .cont_tit {
          position: static !important;
          width: auto !important;
          margin: 0 !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text .intxt {
          width: 100% !important;
          min-width: 0 !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text .btn_enroll {
          position: static !important;
          margin: 0 !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text .block_list {
          grid-column: 2 / -1;
        }
        #dcui-settings-modal .dcui-native-settings-layer .dcui-native-settings-nested,
        #dcui-settings-modal .dcui-native-settings-layer.dcui-native-settings-auxiliary {
          position: relative !important;
          inset: auto !important;
          width: 100% !important;
          max-width: 100% !important;
          height: auto !important;
          margin: 7px 0 0 !important;
          transform: none !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer.dcui-native-settings-auxiliary > .pop_content > .pop_head:first-child,
        #dcui-settings-modal .dcui-native-settings-layer .dcui-native-settings-nested > .pop_content > .pop_head:first-child {
          position: relative !important;
          display: flex !important;
          box-sizing: border-box !important;
          width: 100% !important;
          min-height: 24px !important;
          height: 24px !important;
          align-items: center !important;
          margin: 0 !important;
          padding: 0 25px 0 7px !important;
          border: 0 !important;
          border-bottom: 1px solid var(--dcui-color-border-strong) !important;
          background: var(--dcui-color-surface-muted) !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer.dcui-native-settings-auxiliary > .pop_content > .pop_head:first-child :is(h3, strong),
        #dcui-settings-modal .dcui-native-settings-layer .dcui-native-settings-nested > .pop_content > .pop_head:first-child :is(h3, strong) {
          margin: 0 !important;
          padding: 0 !important;
          color: var(--dcui-color-text-soft) !important;
          font: 700 var(--dcui-settings-text)/23px var(--dcui-font) !important;
          white-space: nowrap !important;
        }
        #dcui-settings-modal .dcui-native-settings-auxiliary > :is(.poply_whiteclose, .poply_bgblueclose, .poply_greyclose, .poply_bgclose, .poply_close, .btn_close),
        #dcui-settings-modal .dcui-native-settings-nested > :is(.poply_whiteclose, .poply_bgblueclose, .poply_greyclose, .poply_bgclose, .poply_close, .btn_close) {
          position: absolute !important;
          top: 3px !important;
          right: 4px !important;
          left: auto !important;
          bottom: auto !important;
          z-index: 3 !important;
          display: block !important;
          width: 18px !important;
          height: 18px !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          background: transparent !important;
          color: transparent !important;
          font-size: 0 !important;
          cursor: pointer !important;
        }
        #dcui-settings-modal .checkbox {
          position: relative !important;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        #dcui-settings-modal .checkbox input[type="checkbox"] {
          position: absolute !important;
          width: 1px !important;
          height: 1px !important;
          opacity: 0;
          pointer-events: none;
        }
        #dcui-settings-modal .checkbox .checkmark {
          position: relative !important;
          display: inline-block;
          flex: 0 0 12px;
          width: 12px !important;
          height: 12px !important;
          border: 1px solid var(--dcui-color-border-control) !important;
          border-radius: 2px;
          background: var(--dcui-color-surface) !important;
          background-image: none !important;
        }
        #dcui-settings-modal .checkbox input[type="checkbox"]:checked + .checkmark {
          border-color: var(--dcui-color-nav-light) !important;
          background: var(--dcui-color-nav-light) !important;
        }
        #dcui-settings-modal .checkbox input[type="checkbox"]:checked + .checkmark::after {
          position: absolute;
          top: 1px;
          left: 3px;
          width: 3px;
          height: 6px;
          border: solid var(--dcui-color-on-accent);
          border-width: 0 2px 2px 0;
          content: "";
          transform: rotate(45deg);
        }
        #dcui-settings-modal .dcui-settings-modal-dialog {
          grid-template-rows: 30px minmax(0, 1fr);
          font-size: var(--dcui-settings-text);
          line-height: 1.3;
        }
        #dcui-settings-modal .dcui-settings-modal-dialog > header {
          padding-right: 7px;
          padding-left: 9px;
          font-size: 13px;
        }
        #dcui-settings-modal .dcui-settings-modal-host {
          padding: 5px;
        }
        #dcui-settings-modal .dcui-native-settings-layer > .pop_content,
        #dcui-settings-modal .dcui-native-settings-layer.pop_content {
          font-size: var(--dcui-settings-text) !important;
          line-height: 1.3 !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer :is(button, input, textarea, select),
        #dcui-settings-modal .dcui-native-settings-layer :is(p, h4, label, li, a, .cont_tit),
        #dcui-settings-modal #user_block :is(button, input, label, p, h4),
        #dcui-settings-modal #headTail_lay :is(label, h4, p, .tit),
        #dcui-settings-modal #spoiler_set_lyr :is(.set_cont .tit, .set_cont .txt, .pop_info) {
          font-size: var(--dcui-settings-text) !important;
          line-height: 1.3 !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer input[type="text"],
        #dcui-settings-modal .dcui-native-settings-layer select,
        #dcui-settings-modal .dcui-native-settings-layer :is(.select_box, .ul_selectric),
        #dcui-settings-modal .dcui-native-settings-layer .select_area,
        #dcui-settings-modal .dcui-native-settings-layer .intbox,
        #dcui-settings-modal .dcui-native-settings-layer .intbox > :is(input, button) {
          min-height: 24px !important;
          height: 24px !important;
          line-height: 22px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox,
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox button,
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox button.on,
        #dcui-settings-modal #user_block .block_tab button {
          min-height: 25px !important;
          height: 25px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .tab_menubox button,
        #dcui-settings-modal #user_block .block_tab button {
          font-size: var(--dcui-settings-text) !important;
          line-height: 23px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer .btn_box > button,
        #dcui-settings-modal #user_memo_table .btn_txtbox.copydel > button {
          min-height: 24px !important;
          height: 24px !important;
          line-height: 22px !important;
        }
        #dcui-settings-modal #user_memo_table .memo_list li,
        #dcui-settings-modal #user_memo_table .memo_list .btn-wrap,
        #dcui-settings-modal #user_memo_table .memo_list .btn-wrap > .btn {
          min-height: 20px !important;
          height: 20px !important;
        }
        #dcui-settings-modal #user_memo_table .memo_list :is(label, .nik, .mone) {
          font-size: var(--dcui-settings-text) !important;
          line-height: 20px !important;
        }
        #dcui-settings-modal #user_memo_search {
          min-height: 24px !important;
          height: 24px !important;
        }
        #dcui-settings-modal #user_memo_search .array_latest,
        #dcui-settings-modal #user_memo_search .array_latest > .select_area {
          flex-basis: 86px;
          width: 86px !important;
          min-width: 86px !important;
          max-width: 86px !important;
        }
        #dcui-settings-modal #trusted_site_table .site_list li {
          min-height: 25px;
        }
        #dcui-settings-modal #trusted_site_table .site_list :is(p, .del) {
          font-size: var(--dcui-settings-text) !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text {
          min-height: 39px !important;
        }
        #dcui-settings-modal #user_block .set_cont.add_text .intxt,
        #dcui-settings-modal #user_block .part_schbox .set_cont .intxt,
        #dcui-settings-modal #user_block .set_cont.add_text .btn_enroll,
        #dcui-settings-modal #user_block .part_schbox .set_cont .btn_enroll {
          height: 24px !important;
          line-height: 22px !important;
        }
        #dcui-settings-modal #user_block .block_list.gall li,
        #dcui-settings-modal #user_block .block_list.gall li > span {
          min-height: 18px !important;
          height: 18px !important;
          font-size: var(--dcui-settings-text) !important;
          line-height: 18px !important;
        }
        #dcui-settings-modal #user_block .part_schbox .block_sch_gall li {
          min-height: 20px !important;
          font-size: var(--dcui-settings-text) !important;
          line-height: 20px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer.dcui-native-settings-auxiliary > .pop_content > .pop_head:first-child,
        #dcui-settings-modal .dcui-native-settings-layer .dcui-native-settings-nested > .pop_content > .pop_head:first-child {
          min-height: 26px !important;
          height: 26px !important;
        }
        #dcui-settings-modal .dcui-native-settings-layer.dcui-native-settings-auxiliary > .pop_content > .pop_head:first-child :is(h3, strong),
        #dcui-settings-modal .dcui-native-settings-layer .dcui-native-settings-nested > .pop_content > .pop_head:first-child :is(h3, strong) {
          font-size: 13px !important;
          line-height: 25px !important;
        }
        html.dcui-enabled #dcui-sidebar .setting_list li.dcui-settings-trigger-active > button {
          background: var(--dcui-color-surface-selected);
          color: var(--dcui-color-link);
          font-weight: 700;
        }
      `;
      document.documentElement.appendChild(style);
    },
  });

  let subjectTargetPromise = null;
  const SUBJECT_TARGET_CACHE_TTL_MS = 30 * 60 * 1000;

  const ListView = Object.freeze({
    mount() {
      const listRoot = DcAdapter.listRoot();
      const listTable = DcAdapter.listTable();
      if (!listRoot || !listTable) return null;

      listRoot.classList.add("dcui-list");
      listTable.classList.add("dcui-list-table");
      this.decorateRows();
      this.decorateTable(listTable);
      this.decorateControls();
      this.syncSubjectCells();
      this.injectStyle();
      this.watchTable(listRoot);
      return { listRoot, listTable };
    },

    decorateRows(root = document) {
      const currentPostNo = pageContext.pageType === "view"
        ? new URL(location.href).searchParams.get("no")
        : null;
      for (const row of DcAdapter.queryAll("table.gall_list tr.ub-content", root)) {
        if (row.dataset.dcuiDecorated === "true") continue;

        const numberText = cleanText(row.querySelector(".gall_num")?.textContent);
        const subjectText = cleanText(row.querySelector(".gall_subject")?.textContent);
        const rowType = cleanText(row.dataset.type);
        const titleCell = row.querySelector("td.gall_tit");
        const postLink = titleCell?.querySelector('a[href*="/view/"][href*="no="]');
        if (titleCell?.querySelector(":scope > a:not(.reply_numbox)")) {
          const titleLine = document.createElement("span");
          titleLine.className = "dcui-title-line";
          titleLine.append(...titleCell.childNodes);
          titleCell.append(titleLine);
        }
        let rowPostNo = /^\d+$/.test(numberText) ? numberText : "";
        try {
          if (postLink) rowPostNo = new URL(postLink.href, location.href).searchParams.get("no") || rowPostNo;
        } catch (_error) {
          // Keep the number cell fallback for malformed links.
        }
        row.classList.toggle("dcui-row-notice", rowType === "icon_notice" || numberText === "공지");
        row.classList.toggle("dcui-row-survey", numberText === "설문");
        row.classList.toggle("dcui-row-ad", numberText === "AD" || subjectText === "AD" || Boolean(row.querySelector(".icon_ad")));
        row.classList.toggle("dcui-current-post", Boolean(currentPostNo && rowPostNo === currentPostNo));
        row.dataset.dcuiDecorated = "true";
      }
    },

    decorateTable(listTable) {
      const rows = Array.from(listTable.querySelectorAll("tbody tr.ub-content"));
      const headers = Array.from(listTable.querySelectorAll("thead th"));
      const headerByText = (label) => headers.find((header) => cleanText(header.textContent) === label) || null;
      const numberHeader = listTable.querySelector("thead .gall_num") || headerByText("번호");
      const subjectHeader = listTable.querySelector("thead .gall_subject") || headerByText("말머리");
      const hasSubjectColumn = rows.some((row) => row.querySelector(".gall_subject"));
      listTable.classList.toggle("dcui-has-subject-column", hasSubjectColumn);

      if (numberHeader) {
        const label = hasSubjectColumn ? "번호" : "말머리";
        if (cleanText(numberHeader.textContent) !== label) numberHeader.textContent = label;
        numberHeader.classList.toggle("dcui-hidden-number", hasSubjectColumn);
        numberHeader.classList.toggle("dcui-tab-cell", !hasSubjectColumn);
      }
      if (subjectHeader) {
        if (cleanText(subjectHeader.textContent) !== "말머리") subjectHeader.textContent = "말머리";
        subjectHeader.classList.add("dcui-tab-cell");
      }
      if (hasSubjectColumn && listTable.dataset.dcuiNumberColumnRemoved !== "true") {
        const numberColumnIndex = headers.indexOf(numberHeader);
        const numberColumn = listTable.querySelectorAll("colgroup col")[numberColumnIndex];
        numberColumn?.remove();
        listTable.dataset.dcuiNumberColumnRemoved = "true";
      }

      for (const row of rows) {
        const numberCell = row.querySelector(".gall_num");
        const subjectCell = row.querySelector(".gall_subject");
        const originalNumber = cleanText(numberCell?.textContent);
        const tabLabel = this.tabLabel(row, originalNumber, subjectCell);

        if (hasSubjectColumn) {
          numberCell?.classList.add("dcui-hidden-number");
          if (subjectCell) {
            subjectCell.classList.add("dcui-tab-cell");
            if (!cleanText(subjectCell.textContent)) subjectCell.textContent = tabLabel;
          }
        } else if (numberCell) {
          numberCell.classList.add("dcui-tab-cell");
          if (cleanText(numberCell.textContent) !== tabLabel) numberCell.textContent = tabLabel;
        }
      }

      const labels = [
        [".gall_tit", "제목", "제목"],
        [".gall_writer", "글쓴이", "글쓴이"],
        [".gall_date", "작성일", "날짜"],
        [".gall_count", "조회", "조회"],
        [".gall_recommend", "추천", "추천"],
      ];
      for (const [selector, originalLabel, label] of labels) {
        const header = listTable.querySelector(`thead ${selector}`) || headerByText(originalLabel);
        if (header) header.textContent = label;
      }
    },

    watchTable(listRoot) {
      if (listRoot.__dcuiListTableObserver || typeof MutationObserver !== "function") return;
      let refreshQueued = false;
      let observer = null;
      const refresh = () => {
        refreshQueued = false;
        const listTable = DcAdapter.listTable(listRoot);
        if (!listTable) return;
        listTable.classList.add("dcui-list-table");
        this.decorateRows(listTable);
        this.decorateTable(listTable);
        this.syncSubjectCells();
        // Refresher changes history and replaces tbody without reloading.
        // Its preview can temporarily change a list URL to a view URL.
        if (PageContext.fromLocation()?.pageType === pageContext.pageType) {
          ShellView.configureDirectionalShortcuts(pageContext,
            document.querySelector('#dcui-sidebar [data-role="sidePrevious"]'),
            document.querySelector('#dcui-sidebar [data-role="sideNext"]'));
        }
        observer?.takeRecords();
      };
      const queueRefresh = () => {
        if (refreshQueued) return;
        refreshQueued = true;
        queueMicrotask(refresh);
      };
      observer = new MutationObserver((records) => {
        const relevant = records.some((record) => {
          const target = record.target instanceof Element ? record.target : record.target.parentElement;
          if (target?.closest("table.gall_list")) return true;
          return Array.from(record.addedNodes).some((node) => node instanceof Element
            && (node.matches("table.gall_list") || Boolean(node.querySelector("table.gall_list"))));
        });
        if (relevant) queueRefresh();
      });
      observer.observe(listRoot, { childList: true, subtree: true });
      listRoot.__dcuiListTableObserver = observer;
    },

    tabLabel(row, numberText, subjectCell) {
      const subject = cleanText(subjectCell?.textContent);
      if (subject) return subject;
      if (row.classList.contains("dcui-row-notice") || numberText === "공지") return "공지";
      if (row.classList.contains("dcui-row-survey") || numberText === "설문") return "설문";
      if (row.classList.contains("dcui-row-ad") || numberText === "AD") return "AD";
      return "일반";
    },

    shouldShowGalleryCover(currentLocation = location) {
      if (pageContext.pageType !== "list") return false;
      const currentUrl = new URL(currentLocation.href);
      const page = currentUrl.searchParams.get("page");
      if (page !== null && page !== "1") return false;
      if (currentUrl.searchParams.has("search_head") || currentUrl.searchParams.get("our_rank") === "1") return false;
      const exceptionMode = currentUrl.searchParams.get("exception_mode") || "";
      if (exceptionMode && exceptionMode !== "recommend") return false;
      return !["s_type", "s_keyword", "search_pos", "search_keyword", "keyword"]
        .some((key) => cleanText(currentUrl.searchParams.get(key)));
    },

    mountMiniMemberControl(meta, root = document, sourceBoxOverride = null) {
      if (!meta) return null;
      let join = meta.querySelector(".dcui-gallery-join");
      const memberSource = meta.querySelector(".dcui-gallery-members.membernum")
        || root.querySelector(".mini_set.membernum, .membernum")
        || document.querySelector(".mini_intro_box .mini_set.membernum, .mini_intro_box .membernum");
      const sourceBox = sourceBoxOverride
        || root.querySelector(":scope > .box")
        || document.querySelector(".issue_contentbox .img_contbox .membernum + .box, .minor_intro_box .img_contbox .membernum + .box, .mini_intro_box .img_contbox .membernum + .box, .person_intro_box .img_contbox .membernum + .box")
        || (memberSource?.nextElementSibling?.matches(".box") ? memberSource.nextElementSibling : null);
      const nativeBox = join?.querySelector(":scope > .box") || sourceBox;
      const sourceState = nativeBox?.parentElement !== join
        && nativeBox?.nextElementSibling?.matches(".txt.font_grey")
        && /가입|승인/.test(cleanText(nativeBox.nextElementSibling.textContent))
        ? nativeBox.nextElementSibling
        : null;
      const state = join?.querySelector(":scope > .txt.font_grey") || sourceState;
      const looseControl = join?.querySelector(":scope > .smallestgag")
        || root.querySelector(".box > .smallestgag");
      if (!nativeBox && !state && !looseControl) return null;

      for (const node of Array.from(nativeBox?.childNodes || [])) {
        if (node.nodeType === Node.TEXT_NODE && cleanText(node.textContent) === "<") node.remove();
      }

      if (!join) {
        join = document.createElement("div");
        join.className = "dcui-gallery-join";
      }
      if (memberSource) join.appendChild(memberSource);
      if (nativeBox) join.appendChild(nativeBox);
      else if (looseControl) join.appendChild(looseControl);
      if (state) join.appendChild(state);
      const question = document.querySelector("#join_question_div");
      if (question) join.appendChild(question);
      meta.appendChild(join);
      return join;
    },

    mountGalleryIntro(pageHead) {
      if (!pageHead) return null;
      const existing = document.querySelector(".dcui-gallery-intro");
      if (existing) {
        const text = existing.querySelector(".dcui-gallery-intro-text");
        if (pageHead.parentElement !== existing) existing.insertBefore(pageHead, text || null);
        pageHead.classList.add("dcui-gallery-intro-title");
        this.mountMiniMemberControl(existing.querySelector(".dcui-gallery-meta"));
        return existing;
      }

      const source = document.querySelector(".issue_contentbox .img_contbox, .minor_intro_box .img_contbox, .mini_intro_box .img_contbox, .person_intro_box .img_contbox");
      if (!source) return null;
      const coverSource = source.querySelector(".mintro_imgbox .cover, .bgcover .cover");
      const description = cleanText(source.querySelector(".mintro_txt")?.textContent);
      const rankLabel = cleanText(source.querySelector(".mini_ranktxt, .rank_txt, .ranktxt")?.textContent);
      const rankNumber = cleanText(source.querySelector(".mini_ranknum, .rank_num, .ranknum")?.textContent);
      const rankIconSource = source.querySelector(".rankingcon");
      const memberLabel = cleanText(source.querySelector(".mini_set.membernum .txt, .membernum .txt")?.textContent);
      const memberNumber = cleanText(source.querySelector(".mini_set.membernum .members_num, .membernum .members_num")?.textContent);
      const memberSource = source.querySelector(".mini_set.membernum, .membernum");
      const memberBox = memberSource?.nextElementSibling?.matches(".box")
        ? memberSource.nextElementSibling
        : null;
      const memberState = memberBox?.nextElementSibling?.matches(".txt.font_grey")
        && /가입|승인/.test(cleanText(memberBox.nextElementSibling.textContent))
        ? memberBox.nextElementSibling
        : null;
      const hasMemberControl = Boolean(memberState
        || Array.from(memberBox?.children || []).some((node) => node.tagName !== "SCRIPT"));
      if (!coverSource && !description && !rankLabel && !rankNumber && !memberLabel && !memberNumber && !hasMemberControl) return null;

      const intro = document.createElement("section");
      intro.className = "dcui-gallery-intro";
      intro.setAttribute("aria-label", "갤러리 소개");
      const anchorParent = pageHead.parentNode;
      const anchorNext = pageHead.nextSibling;
      let galleryCover = null;

      if (coverSource && this.shouldShowGalleryCover()) {
        const imageContainer = document.createElement("div");
        imageContainer.className = "dcui-gallery-cover";
        const popupSource = source.querySelector(".mintro_imgbox")?.getAttribute("href") || "";
        const popupUrl = popupSource.match(/imgPop\(\s*['"]([^'"]+)/)?.[1] || "";
        const originalImageUrl = popupUrl.replace(/\/viewimagePop\.php(?=\?)/, "/viewimage.php");
        const backgroundImage = coverSource.style.backgroundImage || getComputedStyle(coverSource).backgroundImage;
        const thumbnailUrl = backgroundImage.match(/^url\((['"]?)(.*)\1\)$/)?.[2] || "";
        const imageUrl = originalImageUrl || thumbnailUrl;
        if (imageUrl) {
          const image = document.createElement("img");
          image.src = imageUrl;
          image.alt = "갤러리 대문 이미지";
          image.decoding = "async";
          if (originalImageUrl && thumbnailUrl) {
            const useThumbnailFallback = () => {
              if (image.src === thumbnailUrl) return;
              image.src = thumbnailUrl;
            };
            image.addEventListener("error", useThumbnailFallback, { once: true });
            image.addEventListener("load", () => {
              const ratio = image.naturalHeight ? image.naturalWidth / image.naturalHeight : 0;
              if (image.naturalWidth < 128 || image.naturalHeight < 64 || ratio > 4 || ratio < 0.25) {
                useThumbnailFallback();
              }
            });
          }
          imageContainer.appendChild(image);
        } else {
          const cover = document.createElement("span");
          cover.style.backgroundImage = backgroundImage;
          cover.setAttribute("role", "img");
          cover.setAttribute("aria-label", "갤러리 대문 이미지");
          imageContainer.appendChild(cover);
        }
        galleryCover = imageContainer;
      }

      pageHead.classList.add("dcui-gallery-intro-title");
      intro.appendChild(pageHead);

      const text = document.createElement("div");
      text.className = "dcui-gallery-intro-text";
      if (rankLabel || rankNumber || memberLabel || memberNumber || hasMemberControl) {
        const meta = document.createElement("div");
        meta.className = "dcui-gallery-meta";
        if (rankLabel || rankNumber) {
          const rank = document.createElement("span");
          rank.className = "dcui-gallery-rank";
          const icon = rankIconSource?.cloneNode(false) || document.createElement("span");
          icon.classList.add("dcui-gallery-rank-icon");
          icon.setAttribute("aria-hidden", "true");
          if (!rankIconSource) {
            icon.classList.add("dcui-gallery-rank-icon-fallback");
            icon.textContent = "●";
          }
          const value = document.createElement("strong");
          value.textContent = [rankLabel, rankNumber].filter(Boolean).join(" ");
          rank.append(icon, value);
          meta.appendChild(rank);
        }
        if (memberLabel || memberNumber) {
          if (memberSource) {
            memberSource.classList.add("dcui-gallery-members");
            meta.appendChild(memberSource);
          } else {
            const member = document.createElement("span");
            member.className = "dcui-gallery-members";
            member.innerHTML = '<span class="dcui-gallery-members-icon" aria-hidden="true"></span>';
            const value = document.createElement("strong");
            value.textContent = [memberLabel || "멤버", memberNumber].filter(Boolean).join(" ");
            member.appendChild(value);
            meta.appendChild(member);
          }
        }
        this.mountMiniMemberControl(meta, source, memberBox);
        text.appendChild(meta);
      }
      if (description) {
        const paragraph = document.createElement("p");
        paragraph.textContent = description;
        text.appendChild(paragraph);
      }
      intro.appendChild(text);
      if (galleryCover) anchorParent?.insertBefore(galleryCover, anchorNext);
      anchorParent?.insertBefore(intro, anchorNext);
      return intro;
    },

    bindRelationPopup(pageHead) {
      const relationButton = pageHead?.querySelector(".gall_issuebox .relate");
      if (!relationButton) return;
      AnchoredPopupController.bind({
        trigger: relationButton,
        popupSelector: "#relation_popup",
        anchor: () => relationButton.closest(".page_head") || relationButton,
        popupClass: "dcui-relation-popup",
        nativeFunction: "open_relation",
        closeSelector: ".poply_bgblueclose",
      });
    },

    managerNames(row) {
      if (!row) return [];
      const names = [];
      const seen = new Set();
      const nameNodes = Array.from(row.querySelectorAll(".mng_nick"));
      for (const source of nameNodes) {
        const copy = source.cloneNode(true);
        copy.querySelectorAll(".mng_nick").forEach((nested) => nested.remove());
        copy.querySelectorAll("button, script, style, .btn_user_data, .pop_wrap").forEach((node) => node.remove());
        for (const idNode of copy.querySelectorAll("[title]")) {
          const fullId = cleanText(idNode.getAttribute("title"));
          if (fullId) idNode.textContent = fullId.length > 8 ? `${fullId.slice(0, 8)}…` : fullId;
        }
        const name = cleanText(copy.textContent);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        names.push(name);
      }

      if (names.length === 0) {
        const fallback = row.querySelector(".cont")?.cloneNode(true);
        fallback?.querySelectorAll("button, script, style, .btn_user_data, .pop_wrap").forEach((node) => node.remove());
        const raw = cleanText(fallback?.textContent);
        for (const name of raw.split(/\s*,\s*|\s{2,}/).map(cleanText).filter(Boolean)) {
          if (seen.has(name)) continue;
          seen.add(name);
          names.push(name);
        }
      }
      return names;
    },

    managerRows() {
      const rows = [];
      const seen = new Set();
      const labels = new Set(["매니저", "부매니저", "개설일"]);
      const selectors = [
        ".issue_contentbox .info_cont",
        ".minor_intro_box .info_cont",
        ".mini_intro_box .info_cont",
        ".person_intro_box .info_cont",
        ".info_contbox .info_cont",
      ];
      for (const row of document.querySelectorAll(selectors.join(","))) {
        const label = cleanText(row.querySelector(".tit, dt, strong")?.textContent).replace(/:$/, "");
        if (!labels.has(label) || seen.has(label)) continue;
        seen.add(label);
        rows.push({ label, row });
      }
      return rows;
    },

    mountManagerLine(pageHead) {
      if (!pageHead) return null;

      const galleryIntro = pageHead.closest(".dcui-gallery-intro");
      const existing = document.querySelector(".dcui-manager-line");
      if (existing) {
        if (galleryIntro) galleryIntro.appendChild(existing);
        else if (pageHead.nextElementSibling !== existing) pageHead.insertAdjacentElement("afterend", existing);
        return existing;
      }

      const rows = this.managerRows();
      const rowByLabel = (label) => rows.find((item) => item.label === label)?.row || null;
      const managers = this.managerNames(rowByLabel("매니저"));
      const subManagers = this.managerNames(rowByLabel("부매니저"));
      const openingDate = cleanText(rowByLabel("개설일")?.querySelector(".cont, dd, p")?.textContent);
      const reportButton = document.querySelector([
        ".issue_contentbox .btn_mngadmin_report",
        ".minor_intro_box .btn_mngadmin_report",
        ".mini_intro_box .btn_mngadmin_report",
        ".person_intro_box .btn_mngadmin_report",
        ".info_contbox .btn_mngadmin_report",
      ].join(","));
      if (managers.length === 0 && subManagers.length === 0 && !openingDate && !reportButton) return null;

      const introText = galleryIntro?.querySelector(".dcui-gallery-intro-text");
      if (openingDate && introText && !introText.querySelector(".dcui-opening-date")) {
        const date = document.createElement("span");
        date.className = "dcui-opening-date";
        date.innerHTML = "<strong>개설일:</strong> ";
        date.append(document.createTextNode(openingDate));
        introText.appendChild(date);
      }

      const line = document.createElement("div");
      line.className = "dcui-manager-line";
      line.title = [
        managers.length ? `매니저: ${managers.join(", ")}` : "",
        subManagers.length ? `부매니저: ${subManagers.join(", ")}` : "",
        openingDate ? `개설일: ${openingDate}` : "",
      ].filter(Boolean).join(" · ");

      const appendGroup = (label, names, className = "") => {
        if (names.length === 0) return null;
        const group = document.createElement("div");
        group.className = "dcui-manager-group";
        if (className) group.classList.add(className);
        group.dataset.managerLabel = label;
        const heading = document.createElement("strong");
        heading.textContent = `${label}:`;
        const value = document.createElement("span");
        value.className = "dcui-manager-value";
        value.textContent = names.join(", ");
        group.append(heading, value);
        line.appendChild(group);
        return { group, value };
      };
      appendGroup("매니저", managers);

      const subManagerGroup = appendGroup("부매니저", subManagers.slice(0, 2), "dcui-submanager-group");
      if (subManagerGroup && subManagers.length > 2) {
        const extraRow = document.createElement("div");
        extraRow.className = "dcui-submanager-extra-row";
        extraRow.hidden = true;
        const extraNames = document.createElement("span");
        extraNames.className = "dcui-submanager-extra";
        extraNames.textContent = subManagers.slice(2).join(", ");
        extraRow.appendChild(extraNames);
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "dcui-submanager-toggle";
        toggle.setAttribute("aria-label", `부매니저 ${subManagers.length - 2}명 더 보기`);
        toggle.setAttribute("aria-expanded", "false");
        toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="m3 6 5 5 5-5Z"></path></svg>';
        subManagerGroup.group.append(toggle, extraRow);
      }

      if (openingDate && !introText) {
        appendGroup("개설일", [openingDate], "dcui-opening-date-group");
      }

      if (reportButton) {
        const reportRow = document.createElement("div");
        reportRow.className = "dcui-manager-report-row";
        reportRow.dataset.managerLabel = "갤러리 관리 내역";
        reportRow.title = "";
        reportButton.title = "";
        reportRow.appendChild(reportButton);
        line.appendChild(reportRow);
        const nativeOnclick = reportButton.getAttribute("onclick") || "";
        if (/\bget_manage_report\s*\(/.test(nativeOnclick)) {
          AnchoredPopupController.bind({
            trigger: reportButton,
            popupSelector: "#pop_manage_report_list",
            anchor: () => reportButton.closest(".dcui-manager-line") || reportButton,
            popupClass: "dcui-manager-report-popup",
            nativeFunction: "get_manage_report",
            closeSelector: ".poply_whiteclose",
          });
        }
      }

      line.addEventListener("click", (event) => {
        const toggle = event.target.closest?.(".dcui-submanager-toggle");
        if (toggle && line.contains(toggle)) {
          event.preventDefault();
          const extraRow = toggle.closest(".dcui-submanager-group")?.querySelector(".dcui-submanager-extra-row");
          const expanded = toggle.getAttribute("aria-expanded") === "true";
          toggle.setAttribute("aria-expanded", String(!expanded));
          toggle.setAttribute("aria-label", expanded
            ? `부매니저 ${subManagers.length - 2}명 더 보기`
            : "부매니저 접기");
          if (extraRow) extraRow.hidden = expanded;
          return;
        }

      }, true);

      if (galleryIntro) galleryIntro.appendChild(line);
      else pageHead.insertAdjacentElement("afterend", line);
      return line;
    },

    boardTab(label, href, active = false, className = "") {
      const link = document.createElement("a");
      link.className = `dcui-board-tab ${className}`.trim();
      link.href = href;
      link.textContent = label;
      if (active) {
        link.classList.add("dcui-active");
        link.setAttribute("aria-current", "page");
      }
      return link;
    },

    layoutBoardNavigation(nav) {
      const more = nav?.querySelector(":scope > .dcui-board-more");
      const menu = nav?.querySelector(":scope > .dcui-board-more-menu");
      if (!nav || !more || !menu) return;

      const listTabs = nav.closest(".list_array_option");
      listTabs?.style.removeProperty("width");
      nav.style.removeProperty("flex");
      nav.style.removeProperty("width");

      const wasOpen = more.classList.contains("dcui-open");
      const movable = Array.from(nav.querySelectorAll(".dcui-board-tab[data-overflow-order]"))
        .sort((left, right) => Number(left.dataset.overflowOrder) - Number(right.dataset.overflowOrder));
      for (const link of movable) nav.insertBefore(link, more);
      const firstHead = movable[0];
      if (firstHead) {
        const navBox = nav.getBoundingClientRect();
        const firstHeadBox = firstHead.getBoundingClientRect();
        const navBorderLeft = Number.parseFloat(getComputedStyle(nav).borderLeftWidth) || 0;
        menu.style.setProperty(
          "--dcui-board-menu-start",
          `${Math.max(0, firstHeadBox.left - navBox.left - navBorderLeft)}px`,
        );
      }
      more.hidden = true;
      more.classList.remove("dcui-active");

      const firstRowOverflows = () => {
        const navTop = nav.getBoundingClientRect().top;
        const rowItems = Array.from(nav.children)
          .filter((child) => child !== menu && !child.hidden);
        return nav.scrollWidth > nav.clientWidth + 1
          || rowItems.some((item) => item.getBoundingClientRect().top > navTop + 2);
      };

      if (!firstRowOverflows()) {
        more.classList.remove("dcui-open");
        more.querySelector("button")?.setAttribute("aria-expanded", "false");
        return;
      }
      const overflowWidth = nav.getBoundingClientRect().width;
      nav.style.flex = `0 0 ${overflowWidth}px`;
      nav.style.width = `${overflowWidth}px`;
      more.hidden = false;
      for (let index = movable.length - 1; index >= 0 && firstRowOverflows(); index -= 1) {
        menu.prepend(movable[index]);
      }
      nav.style.removeProperty("flex");
      nav.style.removeProperty("width");
      more.classList.toggle("dcui-active", Boolean(menu.querySelector(".dcui-active")));
      more.classList.toggle("dcui-open", wasOpen);
      more.querySelector("button")?.setAttribute("aria-expanded", String(wasOpen));
    },

    bindBoardMore(nav, more) {
      const button = more.querySelector("button");
      const close = () => {
        more.classList.remove("dcui-open");
        button?.setAttribute("aria-expanded", "false");
      };
      button?.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (more.hidden) {
          close();
          return;
        }
        const open = more.classList.toggle("dcui-open");
        button.setAttribute("aria-expanded", String(open));
      });
      more.addEventListener("click", (event) => event.stopPropagation());
      document.addEventListener("click", close);
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") close();
      });

      const layout = () => this.layoutBoardNavigation(nav);
      window.requestAnimationFrame(layout);
      window.addEventListener("resize", layout, { passive: true });
      if (typeof ResizeObserver === "function") {
        let observedWidth = nav.getBoundingClientRect().width;
        const observer = new ResizeObserver(([entry]) => {
          const nextWidth = entry?.contentRect.width || nav.getBoundingClientRect().width;
          if (Math.abs(nextWidth - observedWidth) < 0.5) return;
          observedWidth = nextWidth;
          layout();
        });
        observer.observe(nav);
        nav.__dcuiResizeObserver = observer;
      }
    },

    mountBoardNavigation(listTabs) {
      if (!listTabs) return;
      const mountedNav = listTabs.querySelector(".dcui-board-nav");
      if (mountedNav) {
        this.syncSubjectCells(mountedNav);
        return;
      }

      const currentUrl = new URL(location.href);
      const exceptionMode = currentUrl.searchParams.get("exception_mode") || "";
      const searchHead = currentUrl.searchParams.get("search_head");
      const originalTabs = listTabs.querySelector(".array_tab");
      const originalHeads = listTabs.querySelector(".center_box");
      const rankButton = originalTabs?.querySelector("button.our_rank_tab");
      const rankActive = rankButton?.classList.contains("on");
      const extraTabs = [];
      for (const group of [originalTabs, originalHeads]) {
        if (!group) continue;
        for (const control of group.querySelectorAll("button, a[href], a[onclick]")) {
          const action = control.getAttribute("onclick") || "";
          if (control === rankButton || /\blistKindTab\(\s*['"](?:all|recommend|notice)['"]/.test(action)
            || /\blistSearchHead\(\d+\)/.test(action)) continue;
          if (group === originalHeads) {
            const label = cleanText(control.textContent);
            if ((control.matches("a") && label === "전체") || (control.matches("button") && label === "말머리 더보기")) continue;
          }
          if (control.closest("[hidden], [inert], [aria-hidden=true]") || !control.getClientRects().length) continue;
          extraTabs.push(control);
        }
      }
      const isSelected = (control) => control.matches(".on, [aria-current=page], [aria-selected=true]");
      const nativeActive = rankActive || extraTabs.some(isSelected);
      const nav = document.createElement("nav");
      nav.className = "dcui-board-nav";
      nav.setAttribute("aria-label", "갤러리 글 분류");

      const home = this.boardTab(
        "전체글",
        pageContext.urls.list,
        !nativeActive && !exceptionMode && searchHead === null,
        "dcui-board-tab-home",
      );
      home.innerHTML = `
        <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
          <path d="M3 10.7 12 3l9 7.7v9.1a1.2 1.2 0 0 1-1.2 1.2h-5.1v-6.2H9.3V21H4.2A1.2 1.2 0 0 1 3 19.8Z"></path>
        </svg>
        <span class="blind">전체글 1페이지</span>
      `;
      nav.appendChild(home);
      const conceptActive = !nativeActive && exceptionMode === "recommend";
      if (!pageContext.isRealtimeBest) {
        const conceptTab = this.boardTab(
          "개념글",
          pageContext.urls.concept,
          conceptActive,
          "dcui-board-tab-concept",
        );
        conceptTab.setAttribute("aria-label", "개념글 보기");
        nav.appendChild(conceptTab);
      }

      if (rankButton) {
        rankButton.classList.add("dcui-board-tab");
        if (rankActive) {
          rankButton.classList.add("dcui-active");
          rankButton.setAttribute("aria-current", "page");
        }
        nav.appendChild(rankButton);
      }

      const overflowLinks = [];
      for (const control of extraTabs) {
        control.classList.add("dcui-board-tab", "dcui-native-tab");
        if (isSelected(control)) {
          control.classList.add("dcui-active");
          control.setAttribute("aria-current", "page");
        }
        overflowLinks.push(control);
      }
      for (const source of originalHeads?.querySelectorAll("a") || []) {
        const label = cleanText(source.textContent);
        const headValue = source.getAttribute("onclick")?.match(/listSearchHead\((\d+)\)/)?.[1];
        if (!label || headValue === undefined) continue;
        const target = new URL(pageContext.urls.list);
        target.searchParams.set("search_head", headValue);
        overflowLinks.push(this.boardTab(label, target.href, !nativeActive && !exceptionMode && searchHead === headValue));
      }

      overflowLinks.push(this.boardTab("공지", pageContext.urls.notice, !nativeActive && exceptionMode === "notice"));
      overflowLinks.forEach((link, index) => {
        link.dataset.overflowOrder = String(index);
        nav.appendChild(link);
      });

      const more = document.createElement("div");
      more.className = "dcui-board-more";
      more.hidden = true;
      more.innerHTML = `
        <button type="button" class="dcui-board-more-button" aria-label="말머리 더보기" aria-expanded="false">
          <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="m3 6 5 5 5-5Z"></path></svg>
        </button>
      `;
      nav.appendChild(more);
      const moreMenu = document.createElement("div");
      moreMenu.className = "dcui-board-more-menu";
      moreMenu.setAttribute("role", "menu");
      nav.appendChild(moreMenu);
      listTabs.prepend(nav);
      originalTabs?.classList.add("dcui-board-nav-source");
      originalHeads?.classList.add("dcui-board-nav-source");
      this.syncSubjectCells(nav);
      this.bindBoardMore(nav, more);
    },

    subjectTargets(root = document, nav = root.querySelector?.(".dcui-board-nav")) {
      const targets = new Map();
      for (const link of nav?.querySelectorAll("a.dcui-board-tab:not(.dcui-native-tab)") || []) {
        const label = cleanText(link.textContent);
        if (label) targets.set(label, link.href);
      }
      for (const source of root.querySelectorAll?.(".list_array_option .center_box a") || []) {
        const label = cleanText(source.textContent);
        const headValue = source.getAttribute("onclick")?.match(/listSearchHead\((\d+)\)/)?.[1];
        if (!label || headValue === undefined) continue;
        const target = new URL(pageContext.urls.list);
        target.searchParams.set("search_head", headValue);
        targets.set(label, target.href);
      }
      targets.set("공지", pageContext.urls.notice);
      return targets;
    },

    subjectTargetCacheKey() {
      return `dcui:subject-targets:${pageContext.galleryKey}`;
    },

    readSubjectTargetCache() {
      const cached = GM_getValue(this.subjectTargetCacheKey(), null);
      if (!cached || !Array.isArray(cached.entries)) {
        return { targets: new Map(), fresh: false };
      }
      const entries = cached.entries.filter((entry) => (
        Array.isArray(entry)
        && entry.length === 2
        && typeof entry[0] === "string"
        && typeof entry[1] === "string"
      ));
      const savedAt = Number(cached.savedAt) || 0;
      return {
        targets: new Map(entries),
        fresh: Date.now() - savedAt <= SUBJECT_TARGET_CACHE_TTL_MS,
      };
    },

    cacheSubjectTargets(targets) {
      const entries = Array.from(targets).filter(([label, href]) => label && href);
      const hasSearchHead = entries.some(([, href]) => {
        try {
          return new URL(href, location.href).searchParams.has("search_head");
        } catch (_error) {
          return false;
        }
      });
      if (!hasSearchHead) return false;
      GM_setValue(this.subjectTargetCacheKey(), {
        savedAt: Date.now(),
        entries,
      });
      return true;
    },

    loadSubjectTargets() {
      if (!subjectTargetPromise) {
        subjectTargetPromise = AutomatedRequestCoordinator.run(async (signal) => {
          const response = await fetch(pageContext.urls.list, {
            credentials: "include",
            cache: "no-store",
            signal,
          });
          if (!response.ok) throw new Error(`말머리 목록 요청 실패: ${response.status}`);
          const html = AutomatedRequestCoordinator.requireNonEmpty(await response.text());
          const targets = this.subjectTargets(new DOMParser().parseFromString(html, "text/html"));
          this.cacheSubjectTargets(targets);
          return targets;
        });
      }
      return subjectTargetPromise;
    },

    subjectCellLabel(cell) {
      return cleanText(cell.querySelector(".subject_inner")?.textContent || cell.textContent);
    },

    linkSubjectCells(targets) {
      for (const cell of document.querySelectorAll("table.dcui-list-table tbody tr.ub-content .dcui-tab-cell")) {
        const existing = cell.querySelector(":scope > .dcui-subject-filter-link");
        if (existing?.shadowRoot) continue;
        const label = this.subjectCellLabel(cell);
        const targetHref = targets.get(label);
        if (!targetHref) continue;

        // Refresher reads a row's first light-DOM anchor as its post URL.
        // Keep our generated filter link separate while retaining the native
        // cell content through a slot and a real, keyboard-accessible anchor.
        const host = existing || document.createElement("span");
        host.className = "dcui-subject-filter-link";
        const shadow = host.attachShadow({ mode: "open" });
        const style = document.createElement("style");
        style.textContent = `
          a { display: block; overflow: hidden; color: inherit; font: inherit;
            text-decoration: none; text-overflow: ellipsis; white-space: nowrap; }
          a:hover, a:focus-visible { color: var(--dcui-color-link); text-decoration: underline; }
          a:focus-visible { outline: 2px solid var(--dcui-color-accent); outline-offset: -2px; }
        `;
        const link = document.createElement("a");
        link.href = targetHref;
        link.setAttribute("aria-label", `${label} 말머리 글만 보기`);
        link.appendChild(document.createElement("slot"));
        const originalTooltip = cell.querySelector(".subject_inner");
        if (originalTooltip) {
          // DC sends a shortened label plus the complete name in its hover layer.
          // Preserve both native nodes and hover handlers; only change presentation.
          const fullLabel = document.createElement("span");
          fullLabel.className = "full-label";
          fullLabel.textContent = label;
          link.appendChild(fullLabel);
          style.textContent += `
            .full-label { display: none; }
            :host-context(html.dcui-enabled) slot { display: none; }
            :host-context(html.dcui-enabled) .full-label { display: inline; }
          `;
          cell.addEventListener("mouseover", () => {
            // Measure at hover time so font loading and layout changes are reflected.
            // Leave native showLayer handlers intact, including in the original UI.
            const fits = link.clientWidth > 0
              && fullLabel.getBoundingClientRect().width <= link.clientWidth;
            cell.classList.toggle("dcui-subject-fits", fits);
          }, { capture: true });
        }
        for (const type of ["click", "auxclick", "contextmenu"]) {
          link.addEventListener(type, (event) => {
            link.href = galleryBoardHref(link.href);
            // A filter click must not open the row's Refresher preview.
            event.stopPropagation();
          });
        }
        shadow.append(style, link);
        if (!existing) {
          for (const child of [...cell.childNodes]) {
            if (child !== originalTooltip) host.appendChild(child);
          }
          cell.prepend(host);
        }
      }
    },

    syncSubjectCells(nav = null) {
      const localTargets = this.subjectTargets(document, nav || undefined);
      const cached = this.readSubjectTargetCache();
      const knownTargets = new Map([...cached.targets, ...localTargets]);
      this.linkSubjectCells(knownTargets);
      const localTargetsAreComplete = this.cacheSubjectTargets(localTargets);
      const hasFreshTargets = cached.fresh || localTargetsAreComplete;
      const hasUnlinkedSupportedCell = Array.from(document.querySelectorAll(
        "table.dcui-list-table tbody tr.ub-content .dcui-tab-cell:not(:has(> .dcui-subject-filter-link))",
      )).some((cell) => !["", "설문", "AD"].includes(this.subjectCellLabel(cell)));
      const needsRemoteTargets = !hasFreshTargets && hasUnlinkedSupportedCell;
      const needsFreshViewTargets = pageContext.pageType === "view" && !hasFreshTargets;
      if (!needsRemoteTargets && !needsFreshViewTargets) return;

      this.loadSubjectTargets().then((remoteTargets) => {
        const mergedTargets = new Map([...remoteTargets, ...localTargets]);
        this.linkSubjectCells(mergedTargets);
      }).catch((error) => {
        if (error?.name === "EmptyAutomatedResponseError") {
          console.warn("[DC 자동 요청] 빈 응답으로 모든 자동 요청을 중지했습니다.");
        } else if (error?.name !== "AbortError") {
          console.debug("[DC 말머리 매핑] 목록 확인 실패", error);
        }
        // 원본 목록 요청이 실패하면 이미 확인된 로컬 말머리 링크만 유지한다.
      });
    },

    syncGalleryHeader() {
      const listTabs = document.querySelector(".list_array_option");
      const pageHead = document.querySelector(".page_head");
      if (pageContext.pageType !== "list" || !listTabs || !pageHead || !listTabs.parentNode) return false;

      const tabsParent = listTabs.parentNode;
      const galleryIntro = this.mountGalleryIntro(pageHead);
      this.bindRelationPopup(pageHead);
      const managerLine = this.mountManagerLine(pageHead);
      const galleryCover = document.querySelector(".dcui-gallery-cover");
      const headerRoot = galleryCover || galleryIntro || pageHead;
      const featuredPosts = FeaturedPostsView.mount(pageContext);
      const leftContent = DcAdapter.leftContent();
      if (featuredPosts && leftContent?.firstElementChild !== featuredPosts) {
        leftContent?.prepend(featuredPosts);
      }
      if (headerRoot.parentNode !== tabsParent
        || !(headerRoot.compareDocumentPosition(listTabs) & Node.DOCUMENT_POSITION_FOLLOWING)) {
        tabsParent.insertBefore(headerRoot, listTabs);
      }
      if (galleryCover && galleryIntro && galleryCover.nextElementSibling !== galleryIntro) {
        galleryCover.insertAdjacentElement("afterend", galleryIntro);
      }
      if (!galleryIntro && managerLine && pageHead.nextElementSibling !== managerLine) {
        pageHead.insertAdjacentElement("afterend", managerLine);
      }
      this.mountBoardNavigation(listTabs);
      const headerTail = galleryIntro || managerLine || pageHead;
      if (headerTail.nextElementSibling !== listTabs) {
        headerTail.insertAdjacentElement("afterend", listTabs);
      }
      return Boolean(managerLine);
    },

    watchGalleryHeader() {
      if (document.documentElement.dataset.dcuiHeaderWatch === "true") return;
      document.documentElement.dataset.dcuiHeaderWatch = "true";

      const sync = () => {
        this.syncGalleryHeader();
        this.mountBottomMenu();
      };
      window.setTimeout(sync, 300);
      window.setTimeout(sync, 1200);
      window.setTimeout(sync, 3000);

      const leftContent = DcAdapter.leftContent();
      if (!leftContent || typeof MutationObserver !== "function") return;
      let frame = 0;
      const observer = new MutationObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(sync);
      });
      observer.observe(leftContent, { childList: true, subtree: true });
      window.setTimeout(() => observer.disconnect(), 5000);
    },

    decorateControls() {
      for (const button of document.querySelectorAll(".array_tab button")) {
        const label = cleanText(button.textContent);
        if (label === "전체글") button.textContent = "전체글";
        if (label === "개념글") button.textContent = "개념글";
      }

      for (const button of document.querySelectorAll(".list_bottom_btnbox button, .view_bottom_btnbox button")) {
        const label = cleanText(button.textContent);
        if (label === "전체글" || label === "목록으로") button.textContent = "전체글";
        if (label === "개념글") button.textContent = "개념글";
      }

      this.syncGalleryHeader();
      this.watchGalleryHeader();
      this.mountListSizeControl();
      this.mountBottomMenu();

      if (pageContext.pageType === "list") this.alignSidebarToList();
    },

    mountSearchTabs(article) {
      if (pageContext.pageType !== "list" || !new URLSearchParams(location.search).get("s_keyword")) return;
      const board = article.querySelector(":scope > .gall_listwrap");
      const all = article.querySelector(":scope > #kakao_search");
      if (!board || !all || article.querySelector(":scope > .dcui-search-tabs")) return;

      all.querySelector("table.gall_list")?.classList.add("dcui-list-table");
      const tabs = document.createElement("div");
      tabs.className = "dcui-search-tabs";
      tabs.setAttribute("role", "tablist");
      tabs.setAttribute("aria-label", "검색 범위");
      const panels = [board, all];
      const pager = all.querySelector(".bottom_paging_box");
      const sync = () => ShellView.configureDirectionalShortcuts(pageContext,
        document.querySelector('#dcui-sidebar [data-role="sidePrevious"]'),
        document.querySelector('#dcui-sidebar [data-role="sideNext"]'));
      if (pager) new MutationObserver(sync).observe(pager, { childList: true });
      const select = index => {
        article.dataset.dcuiSearchScope = index === 1 ? "all" : "board";
        sync();
        for (const [i, button] of [...tabs.children].entries()) {
          button.setAttribute("aria-selected", String(i === index));
          button.tabIndex = i === index ? 0 : -1;
        }
      };
      panels.forEach((panel, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.id = "dcui-search-tab-" + index;
        button.textContent = index ? "전체 검색" : "게시판 검색";
        button.setAttribute("role", "tab");
        if (!panel.id) panel.id = "dcui-board-search-results";
        button.setAttribute("aria-controls", panel.id);
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", button.id);
        button.addEventListener("click", () => select(index));
        button.addEventListener("keydown", event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          event.stopPropagation();
          const target = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
          select(target);
          tabs.children[target].focus();
        });
        tabs.append(button);
      });
      board.before(tabs);
      const page = Number(location.hash.match(/^#dcui-all-page=(\d+)$/)?.[1]);
      select(page && pager ? 1 : 0);
      if (page && pager) {
        history.replaceState(history.state, "", location.pathname + location.search);
        if (page > 1) ShellView.openGlobalSearchPage(pager, page);
      }
    },

    mountRecentKeywords(wrap) {
      const input = wrap?.querySelector('input[name="search_keyword"]');
      if (!input || wrap.querySelector(".dcui-recent-keywords")) return;
      const key = "dcui:recent-keywords-v1";
      const read = () => {
        const items = GM_getValue(key, []);
        return Array.isArray(items) ? items.filter(item => typeof item === "string" && item) : [];
      };
      const panel = document.createElement("div");
      panel.className = "dcui-recent-keywords";
      panel.hidden = true;
      wrap.append(panel);
      input.autocomplete = "off";
      const close = () => { panel.hidden = true; };
      const remember = () => {
        const term = input.value.trim();
        if (!term || !document.documentElement.classList.contains("dcui-enabled")) return;
        const items = read();
        if (items[0] !== term) GM_setValue(key, [term, ...items.filter(item => item !== term)].slice(0, 20));
        close();
      };
      const button = (label, action) => {
        const node = document.createElement("button");
        node.type = "button";
        node.textContent = label;
        node.addEventListener("click", action);
        return node;
      };
      const render = () => {
        const filter = input.value.trim().toLowerCase();
        const items = read().filter(item => item.toLowerCase().includes(filter));
        panel.replaceChildren();
        panel.hidden = !items.length;
        if (panel.hidden) return;
        const header = document.createElement("div");
        header.append("최근 검색어", button("전체 삭제", () => {
          GM_deleteValue(key);
          input.focus();
          close();
        }));
        panel.append(header);
        for (const term of items) {
          const row = document.createElement("div");
          const select = button(term, () => {
            input.value = term;
            close();
            wrap.querySelector(".bnt_search")?.click();
          });
          select.title = term;
          const remove = button("×", () => {
            const scrollTop = panel.scrollTop;
            GM_setValue(key, read().filter(item => item !== term));
            input.focus({ preventScroll: true });
            render();
            panel.scrollTop = scrollTop;
          });
          remove.setAttribute("aria-label", term + " 검색어 삭제");
          row.append(select, remove);
          panel.append(row);
        }
        panel.scrollTop = 0;
      };
      input.addEventListener("focus", render);
      input.addEventListener("click", render);
      input.addEventListener("input", render);
      input.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.isComposing && event.keyCode !== 229) remember();
      }, true);
      wrap.querySelector(".bnt_search")?.addEventListener("click", remember, true);
      input.form?.addEventListener("submit", remember, true);
      wrap.addEventListener("keydown", event => {
        if (event.key === "Escape" && !panel.hidden) {
          input.focus();
          close();
        }
      });
      wrap.addEventListener("focusout", event => {
        if (event.relatedTarget !== input && !panel.contains(event.relatedTarget)) close();
      });
      panel.addEventListener("mousedown", event => {
        if (event.target.closest("button")) event.preventDefault();
      });
    },

    mountBottomMenu() {
      const listArticle = DcAdapter.listRoot()?.closest("article");
      const paging = listArticle?.querySelector(":scope > .bottom_paging_wrap");
      if (!paging?.parentNode) return null;
      const existing = listArticle.querySelector(":scope > .dcui-fm-bottom-menu");
      if (existing) {
        if (existing.nextElementSibling !== paging) paging.parentNode.insertBefore(existing, paging);
        return existing;
      }

      const searchForm = listArticle.querySelector(":scope > form .buttom_search_wrap")?.closest("form");
      const bottomButtons = [...listArticle.querySelectorAll(":scope > .list_bottom_btnbox button")];
      const conceptButton = bottomButtons.find((button) => cleanText(button.textContent) === "개념글");
      const conceptActive = new URL(location.href).searchParams.get("exception_mode") === "recommend";
      const writeButton = listArticle.querySelector(":scope > .list_bottom_btnbox #btn_write")
        || bottomButtons.find((button) => cleanText(button.textContent) === "글쓰기");
      if (!searchForm && !conceptButton && !writeButton) return null;

      const menu = document.createElement("div");
      menu.className = "dcui-fm-bottom-menu";
      if (searchForm) {
        const searchWrap = searchForm.querySelector(".buttom_search_wrap");
        const searchInput = searchWrap?.querySelector(".bottom_search");
        const searchType = searchWrap?.querySelector(".bottom_array");
        const searchTypeArea = searchType?.querySelector(".select_area");
        searchInput?.classList.add("dcui-control-frame");
        searchTypeArea?.classList.add("dcui-control-frame");
        searchTypeArea?.querySelector(":scope > .inner")?.classList.add("dcui-control-addon");
        if (searchWrap && searchInput && searchType) searchWrap.append(searchInput, searchType);
        const options = searchType?.querySelector("#searchTypeLayer");
        if (options) searchTypeArea?.addEventListener("click", () => {
          if (!options.offsetHeight) return;
          const rect = searchTypeArea.getBoundingClientRect();
          const below = window.innerHeight - rect.bottom;
          options.classList.toggle("dcui-open-above", below < options.scrollHeight + 10 && rect.top > below);
        });
        this.mountRecentKeywords(searchWrap);
        menu.appendChild(searchForm);
      }
      const actions = document.createElement("div");
      actions.className = "dcui-fm-bottom-actions";
      if (conceptButton) {
        let conceptControl = conceptButton;
        if (conceptActive) {
          conceptControl = document.createElement("a");
          conceptControl.href = pageContext.urls.list;
          conceptControl.className = "dcui-fm-bottom-button dcui-fm-concept-button dcui-active";
          conceptControl.textContent = "개념글";
          conceptControl.dataset.dcuiToggleUrl = pageContext.urls.list;
          conceptControl.setAttribute("aria-current", "page");
          conceptControl.setAttribute("aria-label", "개념글, 전체글 목록으로 돌아가기");
        } else {
          conceptControl.classList.add("dcui-fm-bottom-button", "dcui-fm-concept-button");
          conceptButton.setAttribute("aria-pressed", "false");
          conceptButton.setAttribute("aria-label", "개념글 보기");
        }
        actions.appendChild(conceptControl);
      }
      if (writeButton) {
        writeButton.classList.add("dcui-fm-bottom-button", "dcui-fm-write-button");
        actions.appendChild(writeButton);
      }
      if (actions.childElementCount > 0) menu.appendChild(actions);
      paging.parentNode.insertBefore(menu, paging);
      this.mountSearchTabs(listArticle);
      return menu;
    },

    mountListSizeControl() {
      const control = document.querySelector(".list_array_option .array_num");
      const select = control?.querySelector("#sarray_numbers");
      const currentLink = control?.querySelector(".select_area > a");
      const optionLinks = [...(control?.querySelectorAll("#listSizeLayer a") || [])];
      if (!control || !select || !currentLink || optionLinks.length === 0) return;

      control.classList.add("dcui-list-size-control");
      control.closest(".right_box")?.querySelector(".switch_btnbox .btn_write")
        ?.classList.add("dcui-top-write-button");
      const currentSize = cleanText(currentLink.textContent).match(/(?:30|50|100)/)?.[0] || select.value || "30";
      select.value = currentSize;
      currentLink.setAttribute("aria-haspopup", "listbox");
      currentLink.setAttribute("aria-label", `페이지당 게시글 ${currentSize}개`);
      control.querySelector("#listSizeLayer")?.setAttribute("role", "listbox");
      optionLinks.forEach((link) => {
        const size = cleanText(link.textContent).match(/(?:30|50|100)/)?.[0];
        if (!size) return;
        link.setAttribute("role", "option");
        link.setAttribute("aria-selected", String(size === currentSize));
      });

      if (!control.dataset.dcuiListSizePreferenceBound) {
        control.dataset.dcuiListSizePreferenceBound = "true";
        control.addEventListener("click", (event) => {
          const option = event.target.closest?.("#listSizeLayer a");
          if (!option || !control.contains(option)) return;
          const size = cleanText(option.textContent).match(/(?:30|50|100)/)?.[0];
          if (size) ListSizeConfig.set(size);
        }, true);
      }
    },

    alignSidebarToList() {
      const sidebar = document.getElementById("dcui-sidebar");
      if (!sidebar) return;
      sidebar.style.marginTop = "0px";
    },

    injectStyle() {
      if (document.getElementById("dcui-list-style")) return;

      const style = document.createElement("style");
      style.id = "dcui-list-style";
      style.textContent = `
        html.dcui-enabled .list_array_option {
          display: flex !important;
          align-items: flex-end;
          justify-content: space-between;
          min-height: 38px;
          margin-top: 12px;
          border-bottom: 0;
        }
        html.dcui-enabled .list_array_option::after {
          display: none !important;
        }
        html.dcui-enabled .array_tab {
          display: inline-flex;
          flex: 0 0 auto;
          align-items: flex-end;
          gap: 2px;
          width: auto !important;
          height: 38px;
        }
        html.dcui-enabled .array_tab button {
          min-width: 76px;
          height: 34px;
          border: 1px solid var(--dcui-color-border);
          border-bottom: 0;
          border-radius: 0;
          background: var(--dcui-color-surface);
          color: var(--dcui-color-text-soft);
          font-size: 12px;
          font-weight: 700;
        }
        html.dcui-enabled .array_tab button:hover {
          border-color: var(--dcui-control-border-hover);
          color: var(--dcui-color-link);
        }
        html.dcui-enabled .array_tab button.on {
          border-color: var(--dcui-color-nav-light);
          background: var(--dcui-color-nav-light);
          color: var(--dcui-color-on-accent);
        }
        html.dcui-enabled .list_array_option .right_box {
          float: none;
          width: auto;
          padding-top: 4px;
        }
        html.dcui-enabled .list_array_option .output_array {
          display: flex !important;
          align-items: center;
          gap: 6px;
          padding-top: 0;
        }
        html.dcui-enabled .list_array_option .select_area,
        html.dcui-enabled .list_array_option .btn_write {
          height: 29px;
          border: 1px solid var(--dcui-color-border);
          border-radius: 0;
          background: var(--dcui-color-surface);
          color: var(--dcui-color-text-soft);
          line-height: 27px;
        }
        html.dcui-enabled .list_array_option .btn_write {
          display: inline-block;
          min-width: 64px;
          padding: 0 10px;
          border-color: var(--dcui-color-nav-light);
          background: var(--dcui-color-nav-light);
          color: var(--dcui-color-on-accent);
          font-weight: 700;
          text-align: center;
        }
        html.dcui-enabled .dcui-list {
          border-top: 2px solid var(--dcui-color-nav-light);
        }
        html.dcui-enabled table.dcui-list-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          color: var(--dcui-color-text);
          font-family: var(--dcui-font);
        }
        html.dcui-enabled table.dcui-list-table thead th {
          height: 34px;
          border-bottom: 1px solid var(--dcui-color-border-strong);
          background: var(--dcui-color-subtle);
          color: var(--dcui-color-text-soft);
          font-size: 11px;
          font-weight: 700;
          text-align: center;
        }
        html.dcui-enabled table.dcui-list-table tbody tr {
          transition: background-color 100ms ease;
        }
        html.dcui-enabled table.dcui-list-table tbody tr:hover {
          background: var(--dcui-color-surface-hover);
        }
        html.dcui-enabled table.dcui-list-table tbody td {
          height: 34px;
          padding-top: 0;
          padding-bottom: 0;
          border-bottom: 1px solid var(--dcui-color-border-soft);
          color: var(--dcui-color-text);
          font-size: 12px;
          line-height: 34px;
        }
        html.dcui-enabled table.dcui-list-table .gall_num,
        html.dcui-enabled table.dcui-list-table .gall_date,
        html.dcui-enabled table.dcui-list-table .gall_count,
        html.dcui-enabled table.dcui-list-table .gall_recommend {
          color: var(--dcui-color-muted);
          font-size: 11px;
          text-align: center;
        }
        html.dcui-enabled table.dcui-list-table .gall_tit {
          padding-left: 8px;
        }
        html.dcui-enabled table.gall_list tbody tr.ub-content.block-disable {
          display: none !important;
        }
        html:not(.dcui-enabled) .dcui-title-line {
          display: contents;
        }
        html.dcui-enabled table.dcui-list-table .dcui-title-line {
          display: flex;
          align-items: center;
          contain: inline-size;
          min-width: 0;
          gap: 4px;
          white-space: nowrap;
        }
        html.dcui-enabled table.dcui-list-table :is(.dcui-title-line, .gall_tit) > a:not(.reply_numbox) {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: var(--dcui-color-text-strong);
          text-decoration: none;
        }
        html.dcui-enabled table.dcui-list-table .dcui-title-line > .reply_numbox,
        html.dcui-enabled table.dcui-list-table .dcui-title-line > .reply_num {
          flex: none;
        }
        html.dcui-enabled table.dcui-list-table .sch_cmt {
          display: flex;
          align-items: baseline;
          contain: inline-size;
          min-width: 0;
          height: auto;
          min-height: 20px;
          line-height: 20px;
        }
        html.dcui-enabled table.dcui-list-table .sch_cmt a:not(.reply_numbox) {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled table.dcui-list-table .sch_cmt .reply_numbox {
          flex: none;
        }
        html.dcui-enabled table.dcui-list-table :is(.dcui-title-line, .gall_tit) > a:not(.reply_numbox):visited {
          color: var(--dcui-color-faint);
        }
        html.dcui-enabled table.dcui-list-table :is(.dcui-title-line, .gall_tit) > a:not(.reply_numbox):hover {
          color: var(--dcui-color-link);
          text-decoration: underline;
        }
        html.dcui-enabled table.dcui-list-table .reply_numbox,
        html.dcui-enabled table.dcui-list-table .reply_num {
          color: var(--dcui-color-link);
          font-size: 11px;
          font-weight: 400;
        }
        html.dcui-enabled table.dcui-list-table .gall_writer {
          overflow: hidden;
          padding: 0 6px;
          text-align: left;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled table.dcui-list-table .gall_writer[user_name="운영자"] {
          text-align: center;
        }
        html.dcui-enabled table.dcui-list-table .gall_writer .addbox:has(> .dcui-user-identifier) {
          display: inline-flex;
          align-items: center;
          width: 100%;
          min-width: 0;
          vertical-align: middle;
        }
        html.dcui-enabled table.dcui-list-table .gall_writer .addbox:has(> .dcui-user-identifier) > .nickname,
        html.dcui-enabled table.dcui-list-table .gall_writer .addbox:has(> .dcui-user-identifier) > .writer_nikcon {
          flex: 0 0 auto;
          max-width: none;
        }
        html.dcui-enabled table.dcui-list-table .gall_writer .dcui-user-identifier {
          flex: 0 1 auto;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          margin-left: 3px;
          color: var(--dcui-color-faint);
          font-size: 9px;
          font-weight: 400;
        }
        html.dcui-enabled table.dcui-list-table .gall_writer:has(.user_data.add) {
          overflow: visible;
        }
        html.dcui-enabled table.dcui-list-table tr.dcui-row-notice {
          background: var(--dcui-color-surface-notice);
        }
        html.dcui-enabled table.dcui-list-table tr.dcui-row-notice .gall_num,
        html.dcui-enabled table.dcui-list-table tr.dcui-row-notice .dcui-title-line > a {
          color: var(--dcui-color-link);
          font-weight: 700;
        }
        html.dcui-enabled table.dcui-list-table tr.dcui-row-survey {
          background: var(--dcui-color-surface-survey);
        }
        html.dcui-enabled table.dcui-list-table tr.dcui-row-ad {
          background: var(--dcui-color-surface-ad);
        }
        html.dcui-enabled .list_bottom_btnbox button:not(.useradmin_btnbox *) {
          height: 30px;
          border: 1px solid var(--dcui-color-border);
          border-radius: 0;
          background: var(--dcui-color-surface);
          color: var(--dcui-color-text-soft);
          line-height: 28px;
        }
        html.dcui-enabled .list_bottom_btnbox .btn_blue:not(.useradmin_btnbox *),
        html.dcui-enabled .list_bottom_btnbox #btn_write {
          border-color: var(--dcui-color-nav-light);
          background: var(--dcui-color-nav-light);
          color: var(--dcui-color-on-accent);
        }
        html.dcui-enabled .bottom_paging_wrap {
          display: flex !important;
          align-items: flex-start;
          justify-content: center;
          gap: 10px;
          min-height: 48px;
          margin-top: 4px;
          padding: 9px 10px 0;
          border-top: 1px solid var(--dcui-color-border);
        }
        html.dcui-enabled .bottom_paging_wrap::after {
          display: none !important;
        }
        html.dcui-enabled .bottom_paging_box {
          display: flex;
          flex: 0 1 auto;
          box-sizing: border-box;
          height: 26px !important;
          min-height: 0 !important;
          align-items: center;
          justify-content: center;
          gap: 2px;
          width: auto !important;
          padding: 0 !important;
        }
        html.dcui-enabled .bottom_paging_box > a,
        html.dcui-enabled .bottom_paging_box > em {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          min-width: 27px;
          width: 27px;
          height: 27px;
          margin: 0 !important;
          padding: 0 !important;
          border: 1px solid transparent;
          color: var(--dcui-color-text-soft);
          font-style: normal;
          line-height: 25px;
          text-decoration: none;
        }
        html.dcui-enabled .bottom_paging_box > a:hover {
          border-color: var(--dcui-color-border);
          color: var(--dcui-color-link);
        }
        html.dcui-enabled .bottom_paging_box > em {
          border-color: var(--dcui-color-nav-light);
          background: var(--dcui-color-nav-light);
          color: var(--dcui-color-on-accent);
          font-weight: 700;
        }
        html.dcui-enabled .bottom_paging_box .page_first,
        html.dcui-enabled .bottom_paging_box .page_prev,
        html.dcui-enabled .bottom_paging_box .page_next,
        html.dcui-enabled .bottom_paging_box .page_end {
          width: 42px;
          min-width: 42px;
          overflow: visible;
          background-image: none !important;
          font-size: 11px !important;
          text-indent: 0 !important;
        }
        html.dcui-enabled .bottom_movebox {
          position: static;
          flex: 0 0 auto;
          width: auto;
          margin: 0;
        }
        html.dcui-enabled .buttom_search_wrap {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100% !important;
          height: 32px;
          margin: 14px 0 28px;
        }
        html.dcui-enabled .buttom_search_wrap .bottom_array {
          float: none;
          width: 125px;
          height: 32px;
        }
        html.dcui-enabled .buttom_search_wrap .select_area {
          height: 32px;
          margin: 0 !important;
          border: 1px solid var(--dcui-color-border);
          border-radius: 0;
          background: var(--dcui-color-surface);
          color: var(--dcui-color-text-soft);
          line-height: 30px;
        }
        html.dcui-enabled .buttom_search_wrap .bottom_search {
          position: static !important;
          float: none;
          width: 320px;
          height: 32px;
          margin: 0 0 0 5px !important;
          border: 1px solid var(--dcui-color-nav-light);
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled .buttom_search_wrap .bottom_search .inner_search {
          float: left;
          width: 281px;
          height: 30px;
          margin: 0 !important;
        }
        html.dcui-enabled .buttom_search_wrap .bottom_search .in_keyword {
          width: 281px;
          height: 30px;
        }
        html.dcui-enabled .buttom_search_wrap .bottom_search .bnt_search {
          float: right;
          width: 37px;
          height: 30px;
          margin: 0 !important;
          background-color: var(--dcui-color-nav-light);
        }
        html.dcui-enabled .page_head {
          position: relative;
          min-height: 42px;
          margin-bottom: 0;
          border-bottom: 0;
        }
        html.dcui-enabled .page_head h2 {
          position: relative;
          margin: 4px 0 0;
          padding: 0 0 0 24px;
          font-size: 20px;
          line-height: 26px;
        }
        html.dcui-enabled .page_head h2::before {
          position: absolute;
          top: 0;
          left: 0;
          width: 14px;
          height: 26px;
          border-radius: 2px;
          background: var(--dcui-color-text-soft);
          content: "";
        }
        html.dcui-enabled .page_head h2 a {
          color: var(--dcui-color-text-soft);
          font-size: 20px;
          line-height: 26px;
          text-decoration: none;
        }
        html.dcui-enabled .page_head .pagehead_titicon {
          display: none !important;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head > .fl {
          display: flex;
          float: none;
          min-width: 0;
          flex: 1 1 auto;
          align-items: center;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head h2 {
          float: none !important;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head .favorite {
          display: inline-flex !important;
          float: none !important;
          align-items: center;
          margin: 3px 0 0 8px !important;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head .favorite button {
          display: inline-flex;
          width: 28px !important;
          height: 29px !important;
          align-items: center;
          justify-content: center;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head .favorite button .icon_favorite {
          margin: 0 !important;
          transform: scale(1.2);
          transform-origin: center;
        }
        html.dcui-enabled.dcui-page-view .page_head .gall_issuebox > button[onclick*="gt_toggle_issue("] {
          display: none !important;
        }
        html.dcui-enabled .page_head .gall_issuebox .issue_gallinfo,
        html.dcui-enabled .page_head .gall_issuebox > .bundle {
          display: none !important;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head .gall_issuebox {
          display: flex !important;
          float: none !important;
          flex: 0 0 auto;
          align-items: center;
          margin-left: 10px;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head .gall_issuebox .relate {
          display: inline-flex !important;
          height: 24px;
          align-items: center;
          border: 0;
          padding: 0;
          background: transparent;
          color: var(--dcui-color-muted);
          font: 11px/24px var(--dcui-font);
          cursor: pointer;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head .gall_issuebox .relate:hover {
          color: var(--dcui-color-link);
          text-decoration: underline;
        }
        html.dcui-enabled .page_head .adr_copy,
        html.dcui-enabled .page_head .gall_useinfo {
          display: none !important;
        }
        html.dcui-enabled .issue_contentbox,
        html.dcui-enabled .minor_intro_box,
        html.dcui-enabled .mini_intro_box,
        html.dcui-enabled .person_intro_box {
          display: none !important;
        }
        html.dcui-enabled .issue_wrap {
          border-top: 0 !important;
        }
        html.dcui-enabled .dcui-gallery-intro {
          position: relative;
          z-index: 2;
          display: flex;
          box-sizing: border-box;
          width: 100%;
          min-height: 0;
          align-items: center;
          flex-direction: column;
          gap: 3px;
          margin: 0 0 8px;
          padding: 0 20px 5px;
          border: 0;
          border-radius: 0;
          background: transparent;
          color: var(--dcui-color-text-soft);
        }
        html.dcui-enabled .dcui-gallery-cover {
          position: relative;
          z-index: 1;
          display: flex;
          width: fit-content;
          max-width: 100%;
          align-items: center;
          justify-content: center;
          margin: -4px auto 9px;
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled.dcui-gallery-cover-hidden .dcui-gallery-cover {
          display: none !important;
        }
        html.dcui-enabled .dcui-gallery-cover > img {
          display: block;
          width: auto;
          max-width: 100%;
          height: auto;
          max-height: 450px;
          object-fit: contain;
        }
        html.dcui-enabled .dcui-gallery-cover > span {
          display: block;
          width: 100%;
          aspect-ratio: 16 / 9;
          max-height: 450px;
          background-position: center;
          background-repeat: no-repeat;
          background-size: contain;
        }
        html.dcui-enabled .dcui-gallery-intro-text {
          display: flex;
          box-sizing: border-box;
          width: min(800px, 100%);
          min-width: 0;
          align-items: center;
          flex-direction: row;
          gap: 10px;
          padding: 0 2px;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head {
          display: flex;
          box-sizing: border-box;
          width: min(800px, 100%);
          min-height: 34px;
          align-items: center;
          justify-content: space-between;
          margin: 0;
          padding: 0 2px;
          border: 0;
        }
        html.dcui-enabled .dcui-gallery-intro > .page_head h2 {
          margin-top: 2px;
        }
        html.dcui-enabled .dcui-gallery-meta {
          display: flex;
          flex: 0 0 auto;
          align-items: center;
          gap: 12px;
          min-height: 16px;
        }
        html.dcui-enabled .dcui-gallery-rank,
        html.dcui-enabled .dcui-gallery-members {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: var(--dcui-color-nav);
          font-size: 12px;
        }
        html.dcui-enabled .dcui-gallery-rank-icon {
          display: inline-block;
          flex: 0 0 auto;
          float: none !important;
          margin: 0 !important;
        }
        html.dcui-enabled .dcui-gallery-rank-icon-fallback {
          color: #e64b45;
          font-size: 9px;
        }
        html.dcui-enabled .dcui-gallery-rank strong,
        html.dcui-enabled .dcui-gallery-members strong {
          font-weight: 700;
        }
        html.dcui-enabled .dcui-gallery-members {
          float: none !important;
          margin: 0 !important;
          color: var(--dcui-color-muted);
        }
        html.dcui-enabled .dcui-gallery-join {
          position: relative;
          display: inline-flex;
          flex: 0 0 auto;
          align-items: center;
          gap: 6px;
        }
        html.dcui-enabled .dcui-gallery-join > .box {
          display: inline-flex;
          float: none !important;
          align-items: center;
          margin: 0 !important;
        }
        html.dcui-enabled .dcui-gallery-join .smallestgag {
          float: none !important;
          margin: 0 !important;
        }
        html.dcui-enabled .dcui-gallery-join > .txt.font_grey {
          display: inline-flex;
          align-items: center;
          margin: 0;
          font-size: 12px;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-gallery-members-icon {
          position: relative;
          display: inline-block;
          width: 12px;
          height: 12px;
        }
        html.dcui-enabled .dcui-gallery-members-icon::before {
          position: absolute;
          top: 0;
          left: 4px;
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: var(--dcui-color-muted);
          content: "";
        }
        html.dcui-enabled .dcui-gallery-members-icon::after {
          position: absolute;
          bottom: 0;
          left: 2px;
          width: 9px;
          height: 6px;
          border-radius: 5px 5px 2px 2px;
          background: var(--dcui-color-muted);
          content: "";
        }
        html.dcui-enabled .dcui-gallery-intro-text p {
          flex: 1 1 auto;
          min-width: 0;
          margin: 0;
          overflow: hidden;
          color: var(--dcui-color-text-soft);
          font-size: 12px;
          line-height: 18px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-opening-date {
          flex: 0 0 auto;
          margin-left: auto;
          color: var(--dcui-color-muted);
          font-size: 11px;
          line-height: 18px;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-opening-date strong {
          color: var(--dcui-color-muted);
          font-weight: 400;
        }
        html.dcui-enabled .dcui-manager-line {
          position: relative;
          z-index: 3;
          display: flex;
          box-sizing: border-box;
          width: 100%;
          min-height: 20px;
          margin: -6px 0 7px;
          padding: 0 20px;
          overflow: visible;
          border: 0;
          background: transparent;
          color: var(--dcui-color-muted);
          font-size: 11px;
          line-height: 17px;
          align-items: flex-start;
          gap: 14px;
        }
        html.dcui-enabled .dcui-gallery-intro + .dcui-manager-line {
          margin-top: 0;
        }
        html.dcui-enabled .dcui-gallery-intro > .dcui-manager-line {
          width: min(800px, 100%);
          min-height: 17px;
          margin: 0;
          padding: 0 2px 2px;
        }
        html.dcui-enabled .dcui-manager-group {
          display: flex;
          min-width: 0;
          align-items: flex-start;
        }
        html.dcui-enabled .dcui-submanager-group {
          display: grid;
          flex: 1 1 0;
          grid-template-columns: max-content max-content 17px minmax(0, 1fr);
          grid-template-rows: 17px auto;
          align-items: start;
          justify-content: start;
        }
        html.dcui-enabled .dcui-manager-group:not(.dcui-submanager-group) {
          flex: 0 0 auto;
        }
        html.dcui-enabled .dcui-manager-group:not(.dcui-submanager-group) .dcui-manager-value {
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-manager-group strong {
          display: block !important;
          flex: 0 0 auto;
          width: auto !important;
          margin-right: 4px;
          color: var(--dcui-color-muted);
          font-weight: 400;
          white-space: nowrap !important;
        }
        html.dcui-enabled .dcui-manager-value {
          display: inline;
          min-width: 0;
          color: var(--dcui-color-link);
          white-space: normal;
        }
        html.dcui-enabled .dcui-manager-value[hidden] {
          display: none !important;
        }
        html.dcui-enabled .dcui-submanager-toggle,
        html.dcui-enabled .dcui-manager-report-row .btn_mngadmin_report {
          display: inline-block;
          width: auto;
          height: 17px;
          margin: 0;
          padding: 0;
          border: 0;
          background: transparent;
          color: var(--dcui-color-link) !important;
          font: 11px/17px var(--dcui-font);
          vertical-align: top;
          cursor: pointer;
        }
        html.dcui-enabled .dcui-submanager-toggle {
          grid-column: 3;
          grid-row: 1;
          width: 17px;
          margin-left: 3px;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-submanager-toggle svg {
          display: block;
          width: 12px;
          height: 12px;
          margin: 2px auto;
          fill: currentColor;
          transition: transform 0.15s ease;
        }
        html.dcui-enabled .dcui-submanager-toggle[aria-expanded="true"] svg {
          transform: rotate(180deg);
        }
        html.dcui-enabled .dcui-submanager-extra-row {
          grid-column: 2 / -1;
          grid-row: 2;
          min-width: 0;
          padding-top: 1px;
          color: var(--dcui-color-link);
          line-height: 17px;
          overflow-wrap: anywhere;
        }
        html.dcui-enabled .dcui-submanager-extra-row[hidden] {
          display: none !important;
        }
        html.dcui-enabled .dcui-manager-report-row {
          flex: 0 0 auto;
          min-height: 17px;
          margin-left: auto;
          padding: 0;
        }
        html.dcui-enabled .dcui-manager-report-row .btn_mngadmin_report:hover,
        html.dcui-enabled .dcui-submanager-toggle:hover {
          text-decoration: underline;
        }
        html.dcui-enabled .dcui-manager-report-row .btn_mngadmin_report[aria-busy="true"],
        html.dcui-enabled .dcui-gallery-intro .gall_issuebox .relate[aria-busy="true"] {
          opacity: 0.55;
          cursor: progress;
        }
        html.dcui-enabled #container > .left_content {
          position: relative;
        }
        html.dcui-enabled.dcui-relation-popup-opening #relation_popup:not(.dcui-anchored-popup) {
          visibility: hidden !important;
        }
        html.dcui-enabled #container > .left_content > .dcui-anchored-popup {
          background-color: var(--dcui-color-surface) !important;
          color: var(--dcui-color-text);
          position: absolute !important;
          top: var(--dcui-anchored-popup-top, 0) !important;
          right: var(--dcui-anchored-popup-right, 0) !important;
          bottom: auto !important;
          left: auto !important;
          z-index: 10020 !important;
          box-sizing: border-box;
          max-width: 100% !important;
          max-height: none !important;
          margin: 0 !important;
          transform: none !important;
        }
        html.dcui-enabled .list_array_option {
          position: relative;
          display: flex !important;
          box-sizing: border-box;
          width: 100%;
          min-height: 37px;
          height: auto !important;
          align-items: flex-start;
          margin: 0 0 8px;
          padding: 0;
          column-gap: 8px;
          border: 0;
          border-radius: 0;
          background: transparent;
          box-shadow: none;
          overflow: visible;
        }
        html.dcui-enabled .list_array_option::before {
          display: none;
          content: none;
        }
        html.dcui-enabled .list_array_option .dcui-board-nav-source {
          display: none !important;
        }
        html.dcui-enabled .dgr-panel {
          max-width: 100%;
          background: var(--dcui-color-surface-selected);
          color: var(--dcui-color-text);
        }
        html.dcui-enabled .dgr-panel :is(h2, .dgr-body, .dgr-guide > div, .dgr-action button) {
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled .dgr-panel :is(h2, summary, .dgr-action button, .dgr-mine, .dgr-winner-link) {
          color: var(--dcui-color-link);
        }
        html.dcui-enabled .dgr-panel :is(h2 small, .dgr-note) {
          color: var(--dcui-color-muted);
        }
        html.dcui-enabled .dgr-panel :is(.dgr-mine, .dgr-boundary, .dgr-podium:not(.dgr-guide) > div) {
          background: var(--dcui-color-surface-selected);
        }
        html.dcui-enabled .dgr-panel .dgr-row {
          border-color: var(--dcui-color-border-soft);
        }
        html.dcui-enabled .dcui-board-nav {
          position: relative;
          z-index: 5;
          display: flex;
          flex: 0 1 auto;
          box-sizing: border-box;
          width: auto;
          max-width: calc(100% - 159px);
          min-width: 0;
          align-items: center;
          flex-wrap: wrap;
          gap: 0;
          min-height: 37px;
          height: 37px;
          border: 1px solid var(--dcui-color-border);
          border-radius: 2px;
          background: var(--dcui-color-surface);
          box-shadow: 0 1px 1px rgb(0 0 0 / 8%);
          overflow: visible;
        }
        html.dcui-enabled .dcui-board-tab {
          display: inline-flex;
          flex: 0 0 auto;
          min-width: 0;
          height: 35px;
          align-items: center;
          justify-content: center;
          margin: 0;
          padding: 0 12px;
          border: 0;
          border-right: 1px solid var(--dcui-color-border-soft);
          border-radius: 0;
          background: transparent;
          color: var(--dcui-color-muted);
          font-size: 11px;
          font-weight: 700;
          line-height: 35px;
          text-decoration: none;
        }
        html.dcui-enabled .dcui-board-tab.dcui-native-tab {
          box-sizing: border-box;
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-board-tab:hover {
          border-color: var(--dcui-color-border-soft);
          background: var(--dcui-color-subtle);
          color: var(--dcui-color-link);
        }
        html.dcui-enabled .dcui-board-tab.dcui-active {
          margin: 0;
          background: var(--dcui-color-surface-selected);
          color: var(--dcui-color-nav);
          box-shadow: none;
        }
        html.dcui-enabled .dcui-board-tab-home,
        html.dcui-enabled .dcui-board-tab-concept {
          background: var(--dcui-color-surface-selected);
          color: var(--dcui-color-nav);
        }
        html.dcui-enabled .dcui-board-tab-concept.dcui-active {
          color: var(--dcui-color-link-secondary);
        }
        html.dcui-enabled .dcui-board-tab-home {
          min-width: 38px;
          width: 38px;
          padding: 0;
        }
        html.dcui-enabled .dcui-board-tab-home svg {
          width: 14px;
          height: 14px;
          fill: currentColor;
        }
        html.dcui-enabled .dcui-board-more {
          position: relative;
          display: flex;
          flex: 0 0 33px;
          width: 33px;
          height: 35px;
          margin-left: 0;
        }
        html.dcui-enabled .dcui-board-more[hidden] {
          display: none !important;
        }
        html.dcui-enabled .dcui-board-more-button {
          display: inline-flex;
          width: 33px;
          height: 35px;
          align-items: center;
          justify-content: center;
          padding: 0;
          border: 0;
          border-left: 1px solid var(--dcui-color-border-soft);
          background: var(--dcui-color-surface-notice);
          color: var(--dcui-color-muted);
          cursor: pointer;
        }
        html.dcui-enabled .dcui-board-more-button:hover,
        html.dcui-enabled .dcui-board-more.dcui-active .dcui-board-more-button,
        html.dcui-enabled .dcui-board-more.dcui-open .dcui-board-more-button {
          background: var(--dcui-color-surface-selected);
          color: var(--dcui-color-nav);
        }
        html.dcui-enabled .dcui-board-more-button svg {
          width: 13px;
          height: 13px;
          fill: currentColor;
          transition: transform 120ms ease;
        }
        html.dcui-enabled .dcui-board-more.dcui-open .dcui-board-more-button svg {
          transform: rotate(180deg);
        }
        html.dcui-enabled .dcui-board-more-menu {
          position: absolute;
          z-index: 6;
          top: calc(100% + 1px);
          left: 0;
          display: none;
          box-sizing: border-box;
          width: 100%;
          min-height: 29px;
          padding: 4px 38px 4px var(--dcui-board-menu-start, 0px);
          flex-wrap: wrap;
          align-items: center;
          border: 1px solid var(--dcui-color-border-strong);
          border-radius: 0 0 2px 2px;
          background: var(--dcui-color-surface-notice);
          box-shadow: inset 0 1px 0 var(--dcui-color-control-highlight);
        }
        html.dcui-enabled .dcui-board-more.dcui-open + .dcui-board-more-menu {
          display: flex;
        }
        html.dcui-enabled .dcui-board-more[hidden] + .dcui-board-more-menu {
          display: none !important;
        }
        html.dcui-enabled .dcui-board-more-menu .dcui-board-tab {
          height: 29px;
          padding: 0 12px;
          border-right: 1px solid var(--dcui-color-border-soft);
          line-height: 29px;
          white-space: nowrap;
        }
        html.dcui-enabled .list_array_option .right_box {
          position: relative;
          z-index: 4;
          display: flex !important;
          box-sizing: border-box !important;
          flex: 0 0 160px !important;
          min-width: 160px !important;
          max-width: 160px !important;
          width: 160px !important;
          height: 37px;
          align-self: flex-start;
          margin: 0 0 0 auto !important;
          padding: 0 !important;
          border: 0;
          border-radius: 0;
          background: transparent;
          box-shadow: none;
        }
        html.dcui-enabled .list_array_option .right_box .output_array {
          display: flex !important;
          box-sizing: border-box;
          width: 100%;
          height: 37px;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
          margin: 0;
          padding: 0;
        }
        html.dcui-enabled .list_array_option .right_box .switch_btnbox {
          display: flex !important;
          flex: 0 0 auto;
          width: auto;
          height: 35px;
          align-items: center;
          margin: 0;
          padding: 0;
          font-size: 0;
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control {
          position: relative;
          float: none !important;
          box-sizing: border-box;
          width: 67px !important;
          flex: 0 0 67px;
          height: 32px;
          margin: 0 !important;
          border: 1px solid var(--dcui-color-border-strong);
          border-radius: 3px;
          background: linear-gradient(to bottom, var(--dcui-color-control-gradient-top) 0, var(--dcui-color-control-gradient-bottom) 100%);
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control > select {
          display: none !important;
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control > .select_area {
          display: block !important;
          box-sizing: border-box;
          width: 100% !important;
          height: 30px !important;
          margin: 0 !important;
          border: 0;
          background: transparent;
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control > .select_area > a {
          position: relative;
          display: block;
          box-sizing: border-box;
          width: 100%;
          height: 30px;
          overflow: hidden;
          padding: 0 20px 0 9px;
          color: var(--dcui-color-muted);
          font: 700 10px/30px var(--dcui-font);
          text-align: left;
          text-decoration: none;
          white-space: nowrap;
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control > .select_area > a:hover {
          background: var(--dcui-color-surface-selected);
          color: var(--dcui-color-nav);
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control .icon_option_more {
          position: absolute !important;
          top: 13px !important;
          right: 9px !important;
          width: 0 !important;
          height: 0 !important;
          margin: 0 !important;
          border: 4px solid transparent !important;
          border-top-color: var(--dcui-color-muted) !important;
          background: none !important;
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control > #listSizeLayer {
          position: absolute !important;
          z-index: 100;
          top: 35px !important;
          right: -1px !important;
          left: auto !important;
          box-sizing: border-box;
          width: 67px !important;
          margin: 0 !important;
          padding: 2px 0 !important;
          border: 1px solid var(--dcui-color-border-control);
          background: var(--dcui-color-surface);
          box-shadow: 0 3px 7px rgb(0 0 0 / 15%);
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control > #listSizeLayer li {
          display: block;
          width: 100%;
          height: 24px;
          margin: 0;
          padding: 0;
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control > #listSizeLayer a {
          display: block;
          box-sizing: border-box;
          width: 100%;
          height: 24px;
          padding: 0 7px;
          color: var(--dcui-color-text-soft);
          font: 10px/24px var(--dcui-font);
          text-align: left;
          text-decoration: none;
          white-space: nowrap;
        }
        html.dcui-enabled .list_array_option .dcui-list-size-control > #listSizeLayer a:hover {
          background: var(--dcui-color-surface-selected);
          color: var(--dcui-color-nav);
        }
        html.dcui-enabled .dcui-list {
          border-top: 0;
        }
        html.dcui-enabled table.dcui-list-table {
          table-layout: auto;
        }
        html.dcui-enabled table.dcui-list-table thead th {
          box-sizing: border-box;
          height: 33px;
          padding: 7px 6px 5px;
          border-top: 1px solid var(--dcui-color-border-strong);
          border-bottom: 1px solid var(--dcui-color-border-control);
          background: linear-gradient(to bottom, var(--dcui-color-control-gradient-top) 0, var(--dcui-color-control-gradient-soft-bottom) 100%);
          box-shadow: inset 0 -1px 0 var(--dcui-color-control-highlight);
          color: var(--dcui-color-text-soft);
          font-size: 13px;
          white-space: nowrap;
        }
        html.dcui-enabled table.dcui-list-table tbody td {
          box-sizing: border-box;
          height: 36px;
          padding: 6px 6px 4px;
          color: var(--dcui-color-text-soft);
          font-size: 11px;
          line-height: 20px;
        }
        html.dcui-enabled table.dcui-list-table .dcui-hidden-number,
        html.dcui-enabled table.dcui-list-table.dcui-has-subject-column .gall_num {
          display: none !important;
        }
        html.dcui-enabled table.dcui-list-table .dcui-tab-cell {
          box-sizing: border-box;
          width: 68px;
          max-width: 68px;
          padding-left: 8px;
          padding-right: 8px;
          color: var(--dcui-color-link-muted);
          text-align: center;
          white-space: nowrap;
        }
        html.dcui-enabled table.dcui-list-table .dcui-subject-filter-link {
          display: block;
          overflow: hidden;
          width: 100%;
          max-width: 52px;
          color: inherit;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled table.dcui-list-table .dcui-subject-fits > .subject_inner {
          display: none !important;
        }
        html.dcui-enabled table.dcui-list-table .dcui-subject-filter-link:hover,
        html.dcui-enabled table.dcui-list-table .dcui-subject-filter-link:focus-visible {
          color: var(--dcui-color-link);
          text-decoration: underline;
        }
        html.dcui-enabled table.dcui-list-table .gall_tit {
          width: auto;
          padding: 6px 6px 4px;
          text-align: left;
        }
        html.dcui-enabled table.dcui-list-table :is(.dcui-title-line, .gall_tit) > a:not(.reply_numbox) {
          color: var(--dcui-color-text-strong);
          font-size: 13px;
          line-height: 20px;
        }
        html.dcui-enabled.dcui-realtime-best table.dcui-list-table {
          table-layout: fixed;
        }
        html.dcui-enabled.dcui-realtime-best table.dcui-list-table colgroup col:nth-child(5),
        html.dcui-enabled.dcui-realtime-best table.dcui-list-table .gall_count {
          width: 68px;
          min-width: 68px;
        }
        html.dcui-enabled.dcui-realtime-best table.dcui-list-table
          tbody tr.thum > td {
          height: 57px;
          vertical-align: middle;
        }
        html.dcui-enabled.dcui-realtime-best table.dcui-list-table
          tbody tr.thum .gall_tit {
          padding-top: 3px;
          padding-bottom: 4px;
        }
        html.dcui-enabled.dcui-realtime-best table.dcui-list-table
          tbody tr.thum .dcui-title-line > a:not(.reply_numbox) {
          position: relative;
          box-sizing: border-box;
          height: 50px;
          padding-top: 15px;
          padding-left: 80px;
        }
        html.dcui-enabled.dcui-realtime-best table.dcui-list-table
          tbody tr.thum .thumimg {
          position: absolute !important;
          top: 0 !important;
          left: 0 !important;
          width: 70px !important;
          height: 50px !important;
          overflow: hidden;
          transform: none !important;
          background: var(--dcui-color-surface-muted);
        }
        html.dcui-enabled.dcui-realtime-best table.dcui-list-table
          tbody tr.thum .thumimg > img {
          position: static !important;
          display: block;
          width: 70px !important;
          height: 50px !important;
          object-fit: cover;
        }
        html.dcui-enabled.dcui-realtime-best table.dcui-list-table
          tbody tr.thum .reply_numbox {
          vertical-align: middle;
        }
        html.dcui-enabled table.dcui-list-table .gall_writer {
          width: 108px;
          min-width: 94px;
          max-width: 116px;
          text-align: left;
        }
        html.dcui-enabled table.dcui-list-table .gall_date {
          width: 72px;
          min-width: 72px;
        }
        html.dcui-enabled table.dcui-list-table .gall_count,
        html.dcui-enabled table.dcui-list-table .gall_recommend {
          width: 52px;
          min-width: 45px;
        }
        html.dcui-enabled table.dcui-list-table .gall_recommend {
          color: var(--dcui-color-link-bright);
          font-weight: 700;
        }
        html.dcui-enabled table.dcui-list-table tr.dcui-row-notice,
        html.dcui-enabled table.dcui-list-table tbody tr:hover {
          background: var(--dcui-color-surface-muted);
        }
        html.dcui-enabled table.dcui-list-table tbody tr.dcui-current-post,
        html.dcui-enabled table.dcui-list-table tbody tr.dcui-current-post:hover,
        html.dcui-enabled table.dcui-list-table tbody tr.dcui-current-post > td {
          background: var(--dcui-color-surface-selected) !important;
        }
        html.dcui-enabled table.dcui-list-table tbody tr.dcui-current-post .dcui-tab-cell {
          box-shadow: inset 3px 0 0 var(--dcui-color-nav-light);
          color: var(--dcui-color-nav);
          font-weight: 700;
        }
        html.dcui-enabled table.dcui-list-table tbody tr.dcui-current-post .dcui-title-line > a:not(.reply_numbox) {
          color: var(--dcui-color-nav);
          font-weight: 700;
        }
        html.dcui-enabled .list_bottom_btnbox:not(:has(> .useradmin_btnbox)),
        html.dcui-enabled .list_bottom_btnbox:has(+ .dcui-fm-bottom-menu) > :is(.clear, .fl):has(.list_bottom) {
          display: none !important;
        }
        html.dcui-enabled .list_bottom_btnbox:has(> .useradmin_btnbox) {
          min-height: 0;
          margin: 0;
          padding: 8px 0 0;
        }
        html.dcui-enabled .list_bottom_btnbox > .useradmin_btnbox,
        html.dcui-enabled .list_bottom_btnbox:has(> .useradmin_btnbox) + .dcui-fm-bottom-menu {
          margin: 0;
        }
        html.dcui-enabled .dcui-fm-bottom-menu {
          display: flex;
          box-sizing: border-box;
          align-items: flex-start;
          justify-content: space-between;
          min-height: 43px;
          margin-top: -1px;
          padding: 7px 10px;
          border-top: 1px solid var(--dcui-color-border-strong);
        }
        html.dcui-enabled .dcui-fm-bottom-menu form,
        html.dcui-enabled .dcui-fm-bottom-menu fieldset {
          margin: 0;
          padding: 0;
          border: 0;
        }
        html.dcui-enabled .dcui-fm-bottom-menu .buttom_search_wrap {
          display: flex;
          width: auto !important;
          height: 28px;
          margin: 0;
        }
        html.dcui-enabled .dcui-fm-bottom-menu .buttom_search_wrap { position: relative; }
        .dcui-search-tabs { display: none; }
        html.dcui-enabled .dcui-search-tabs {
          display: flex;
          align-items: stretch;
          border-bottom: 1px solid var(--dcui-color-border-strong);
          margin-bottom: 6px;
        }
        html.dcui-enabled .dcui-search-tabs button {
          display: block;
          padding: 0 15px;
          border: 0;
          background: transparent;
          color: var(--dcui-color-text-soft);
          font: 12px/32px var(--dcui-font);
          cursor: pointer;
        }
        html.dcui-enabled .dcui-search-tabs button:hover { background: var(--dcui-color-surface-hover); }
        html.dcui-enabled .dcui-search-tabs button[aria-selected="true"] {
          color: var(--dcui-color-nav-light);
          box-shadow: inset 0 -2px var(--dcui-color-nav-light);
          font-weight: bold;
        }
        html.dcui-enabled [data-dcui-search-scope="board"] > #kakao_search,
        html.dcui-enabled [data-dcui-search-scope="all"] > :is(.gall_listwrap,.list_bottom_btnbox,.bottom_paging_wrap,.result_guide),
        html.dcui-enabled [data-dcui-search-scope="all"] > .dcui-fm-bottom-menu .dcui-fm-bottom-actions,
        html.dcui-enabled [data-dcui-search-scope] > #kakao_search :is(.list_result_tit, col:first-child, th:first-child, td.gall_num) {
          display: none !important;
        }
        html.dcui-enabled [data-dcui-search-scope="all"] { display: flex; flex-direction: column; }
        html.dcui-enabled [data-dcui-search-scope="all"] > .dcui-fm-bottom-menu {
          order: 1;
          margin-top: 8px;
        }
        html.dcui-enabled #kakao_search table.dcui-list-table { table-layout: fixed; }
        html.dcui-enabled #kakao_search table.dcui-list-table col:last-child { width: 72px !important; }
        html.dcui-enabled #kakao_search table.dcui-list-table :is(.gall_name, .gall_tit) {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled #kakao_search table.dcui-list-table .gall_tit > a:not(.reply_numbox) {
          display: inline-block;
          line-height: inherit;
          max-width: 100%;
          vertical-align: middle;
        }
        .dcui-recent-keywords { display: none; }
        html.dcui-enabled .dcui-recent-keywords:not([hidden]) {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          position: absolute;
          z-index: 100;
          bottom: 100%;
          left: 0;
          width: 100%;
          max-height: min(230px, 40vh);
          overflow: auto;
          box-sizing: border-box;
          background: var(--dcui-color-surface);
          border: 1px solid var(--dcui-color-border-strong);
          color: var(--dcui-color-text);
          font: 12px/28px var(--dcui-font);
        }
        html.dcui-enabled .dcui-recent-keywords > div {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-left: 8px;
        }
        html.dcui-enabled .dcui-recent-keywords > div:first-child {
          grid-column: 1 / -1;
          position: sticky;
          top: 0;
          background: var(--dcui-color-surface-muted);
          font-weight: bold;
        }
        html.dcui-enabled .dcui-recent-keywords > div:hover { background: var(--dcui-color-surface-hover); }
        html.dcui-enabled .dcui-recent-keywords button {
          padding: 0 8px;
          flex: none;
          color: var(--dcui-color-text-soft);
          font: 12px/28px var(--dcui-font);
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-recent-keywords button:first-child:not(:only-child) {
          flex: 1;
          min-width: 0;
          padding: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          text-align: left;
          color: var(--dcui-color-text);
        }
        html.dcui-enabled .dcui-fm-bottom-menu .bottom_array {
          box-sizing: border-box;
          width: 105px;
          height: 28px;
          margin-left: 4px;
          border: 0;
          background: transparent;
        }
        html.dcui-enabled .dcui-fm-bottom-menu .select_area {
          position: relative;
          box-sizing: border-box;
          width: 100% !important;
          max-width: 100% !important;
          height: 28px;
          overflow: hidden;
          padding: 0 24px 0 7px;
          border-radius: var(--dcui-control-radius);
          color: var(--dcui-color-nav-light);
          cursor: pointer;
          font: 10px/26px var(--dcui-font);
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-fm-bottom-menu #searchTypeLayer.dcui-open-above {
          top: auto !important;
          bottom: calc(100% + 2px) !important;
        }
        html.dcui-enabled .dcui-fm-bottom-menu #searchTypeLayer {
          max-height: calc(50vh - 24px);
          overflow-y: auto;
        }
        html.dcui-enabled:has(#css-darkmode) table.dcui-list-table .gall_tit .mark:not(.spoiler) {
          color: #ffdf89 !important;
          background: #51401c !important;
        }
        html.dcui-enabled #dcui-sidebar :is([data-role="sidePrevious"],[data-role="sideNext"])[aria-disabled="true"] {
          opacity: .5;
          cursor: default;
        }
        html.dcui-enabled .dcui-fm-bottom-menu #search_type_txt {
          display: block;
          overflow: hidden;
          max-width: 72px;
          color: var(--dcui-color-nav-light);
          font-size: 10px;
          line-height: 26px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-fm-bottom-menu .select_area > .inner {
          position: absolute !important;
          inset: 0 0 0 auto !important;
          display: flex !important;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          width: 23px !important;
          height: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
          border-left-color: var(--dcui-control-addon-border);
          background: var(--dcui-control-addon-surface);
        }
        html.dcui-enabled .dcui-fm-bottom-menu .select_area > .inner > .icon_option_more {
          position: static !important;
          display: block !important;
          box-sizing: content-box !important;
          width: 0 !important;
          height: 0 !important;
          margin: 3px 0 0 !important;
          border: 3px solid transparent !important;
          border-top-color: var(--dcui-color-nav-light) !important;
          background: none !important;
        }
        html.dcui-enabled .dcui-fm-bottom-menu .bottom_search {
          position: relative !important;
          box-sizing: border-box;
          width: 175px;
          height: 28px;
          overflow: hidden;
          margin-left: 0 !important;
          border-radius: var(--dcui-control-radius);
        }
        html.dcui-enabled .dcui-fm-bottom-menu .bottom_search .inner_search {
          float: none !important;
          width: 100%;
          height: 26px;
        }
        html.dcui-enabled .dcui-fm-bottom-menu .bottom_search .in_keyword {
          box-sizing: border-box;
          width: 100%;
          height: 26px;
          padding-right: 32px !important;
          background: transparent;
        }
        html.dcui-enabled .dcui-fm-bottom-menu .buttom_search_wrap .bottom_search > .bnt_search {
          position: absolute !important;
          inset: 1px 1px auto auto !important;
          top: 1px !important;
          right: 1px !important;
          left: auto !important;
          float: none !important;
          box-sizing: border-box;
          width: 26px;
          height: 26px;
          overflow: hidden;
          border: 0 !important;
          background: transparent !important;
        }
        html.dcui-enabled .dcui-fm-bottom-menu .buttom_search_wrap .bottom_search > .bnt_search::before {
          position: absolute;
          top: 6px;
          left: 6px;
          box-sizing: border-box;
          width: 8px;
          height: 8px;
          border: 1.5px solid var(--dcui-color-icon);
          border-radius: 50%;
          content: "";
        }
        html.dcui-enabled .dcui-fm-bottom-menu .buttom_search_wrap .bottom_search > .bnt_search::after {
          position: absolute;
          top: 14px;
          left: 13px;
          width: 5px;
          height: 1.5px;
          background: var(--dcui-color-icon);
          content: "";
          transform: rotate(45deg);
          transform-origin: left center;
        }
        html.dcui-enabled .dcui-fm-bottom-actions {
          display: flex;
          flex: 0 0 auto;
          align-items: center;
          gap: 5px;
        }
        html.dcui-enabled .dcui-fm-bottom-button,
        html.dcui-enabled .list_array_option .dcui-top-write-button {
          display: inline-flex;
          box-sizing: border-box;
          height: 28px;
          align-items: center;
          justify-content: center;
          margin: 0;
          padding: 0 12px;
          border: 1px solid var(--dcui-color-border-strong);
          border-radius: 3px;
          background: linear-gradient(to bottom, var(--dcui-color-control-gradient-top) 0, var(--dcui-color-control-gradient-bottom) 100%);
          color: var(--dcui-color-text-soft);
          font: 11px/26px var(--dcui-font);
          letter-spacing: normal;
          white-space: normal;
          cursor: pointer;
          text-decoration: none;
        }
        html.dcui-enabled .dcui-fm-bottom-button,
        html.dcui-enabled .list_array_option .dcui-top-write-button {
          text-shadow: none;
        }
        html.dcui-enabled .dcui-fm-bottom-actions > .dcui-fm-bottom-button,
        html.dcui-enabled .list_array_option .dcui-top-write-button {
          width: auto !important;
          min-width: 64px !important;
        }
        html.dcui-enabled .list_array_option .dcui-top-write-button {
          border-color: var(--dcui-color-border-strong) !important;
          color: var(--dcui-color-text-soft) !important;
          min-width: 70px !important;
          height: 32px;
          padding-right: 14px;
          padding-left: 14px;
          line-height: 30px;
        }
        html.dcui-enabled .dcui-fm-concept-button.dcui-active {
          color: var(--dcui-color-link-secondary);
          font-weight: 700;
        }
        html.dcui-enabled .dcui-fm-write-button::before,
        html.dcui-enabled .list_array_option .dcui-top-write-button::before {
          width: auto;
          height: auto;
          margin: 0 4px 0 0;
          background: none;
          font: inherit;
          letter-spacing: normal;
          color: var(--dcui-color-muted);
          content: "✎";
        }
        html.dcui-enabled .dcui-fm-bottom-button:hover,
        html.dcui-enabled .list_array_option .dcui-top-write-button:hover {
          border-color: var(--dcui-color-faint);
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.2);
          text-decoration: none;
        }
        html.dcui-enabled .bottom_paging_wrap {
          box-sizing: border-box;
          height: 36px !important;
          min-height: 36px;
          margin-top: 0;
          padding-top: 10px;
          border-top: 0;
        }
        html.dcui-enabled .bottom_paging_box > a,
        html.dcui-enabled .bottom_paging_box > em {
          width: auto;
          min-width: 26px;
          height: 26px;
          padding: 0 6px !important;
          border-radius: 2px;
          color: var(--dcui-color-faint);
          font: 700 12px/24px Tahoma, sans-serif;
        }
        html.dcui-enabled .bottom_paging_box > em {
          border-color: var(--dcui-color-faint);
          background: var(--dcui-color-subtle);
          color: var(--dcui-color-text-soft);
        }
        html.dcui-enabled .bottom_paging_box .page_end,
        html.dcui-enabled .bottom_movebox {
          display: none !important;
        }
      `;
      document.documentElement.appendChild(style);
    },
  });

  const ArticleView = Object.freeze({
    mount(context) {
      if (context.pageType !== "view") return null;

      const articleRoot = DcAdapter.articleRoot();
      if (!articleRoot) return null;

      articleRoot.classList.add("dcui-article");
      const articleHeader = DcAdapter.articleHeader();
      const articleBody = DcAdapter.articleBody();
      const commentRoot = DcAdapter.commentRoot();
      articleHeader?.classList.add("dcui-article-header");
      articleBody?.classList.add("dcui-article-body");
      commentRoot?.classList.add("dcui-comments");
      this.decorateHeader(articleHeader);
      this.bindRecommendationReadinessGuard();
      this.mountQuickNavigation({ articleRoot, articleHeader, articleBody, commentRoot });
      this.injectStyle();
      this.bindResponsiveMovieFrames(articleBody);

      return { articleRoot, articleHeader, articleBody, commentRoot };
    },

    mountQuickNavigation({ articleRoot, articleHeader, articleBody, commentRoot }) {
      if (document.getElementById("dcui-article-quick-nav")) return;

      const ensureTargetId = (node, fallbackId) => {
        if (!node) return "";
        if (!node.id) node.id = fallbackId;
        return node.id;
      };
      const targets = [
        {
          role: "top",
          label: "위로",
          icon: "\uf062",
          target: document.getElementById("top") || articleHeader || articleRoot,
          fallbackId: "dcui-article-top",
        },
        {
          role: "bottom",
          label: "아래로",
          icon: "\uf063",
          target: document.getElementById("bottom_listwrap")
            || document.querySelector(".view_bottom_btnbox")
            || articleBody,
          fallbackId: "dcui-article-bottom",
        },
        {
          role: "comments",
          label: "댓글로 가기",
          icon: "\uf075",
          target: commentRoot,
          fallbackId: "dcui-comments-anchor",
        },
      ];
      if (targets.some((item) => !item.target)) return;

      const nav = document.createElement("nav");
      nav.id = "dcui-article-quick-nav";
      nav.setAttribute("aria-label", "본문 빠른 이동");
      for (const item of targets) {
        const targetId = ensureTargetId(item.target, item.fallbackId);
        const link = document.createElement("a");
        link.href = `#${targetId}`;
        link.dataset.role = item.role;
        link.setAttribute("aria-label", item.label);
        link.addEventListener("click", (event) => {
          event.preventDefault();
          if (item.role === "top") {
            window.scrollTo({ top: 0, behavior: "auto" });
            return;
          }
          item.target.scrollIntoView({ behavior: "auto", block: "start" });
        });

        const icon = document.createElement("span");
        icon.className = `dcui-quick-nav-icon dcui-quick-nav-icon-${item.role}`;
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = item.icon;
        const text = document.createElement("b");
        text.textContent = item.label;
        link.append(icon, text);
        nav.appendChild(link);
      }
      document.body.appendChild(nav);
    },

    bindResponsiveMovieFrames(articleBody) {
      const root = articleBody?.querySelector(".writing_view_box") || articleBody;
      if (!root || root.dataset.dcuiMovieFramesBound === "true") return;
      root.dataset.dcuiMovieFramesBound = "true";
      const selector = 'iframe[id^="movieIcon"][src*="/board/movie/movie_view"]';
      const prepare = (frame) => {
        if (!(frame instanceof HTMLIFrameElement)) return;
        if (frame.dataset.dcuiResponsiveMovieBound !== "true") {
          frame.dataset.dcuiResponsiveMovieBound = "true";
          frame.addEventListener("load", () => this.fitResponsiveMovieFrame(frame));
        }
        this.fitResponsiveMovieFrame(frame);
      };
      const scan = (scope = root) => {
        if (scope.matches?.(selector)) prepare(scope);
        scope.querySelectorAll?.(selector).forEach(prepare);
      };

      scan();
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          record.addedNodes.forEach((node) => {
            if (node instanceof Element) scan(node);
          });
        }
      });
      observer.observe(root, { childList: true, subtree: true });
    },

    fitResponsiveMovieFrame(frame, attempt = 0) {
      if (!frame?.isConnected) return;
      let innerDocument;
      try {
        innerDocument = frame.contentDocument;
      } catch {
        return;
      }
      const container = innerDocument?.querySelector(".v-container");
      const videoInbox = innerDocument?.querySelector(".video_inbox");
      if (!container || !videoInbox) {
        if (attempt < 6) {
          window.setTimeout(() => this.fitResponsiveMovieFrame(frame, attempt + 1), 150 * (attempt + 1));
        }
        return;
      }

      const originalWidth = Number.parseFloat(container.style.width) || container.getBoundingClientRect().width;
      const originalHeight = Number.parseFloat(videoInbox.style.height) || videoInbox.getBoundingClientRect().height;
      if (!(originalWidth > 0) || !(originalHeight > 0)) return;

      let style = innerDocument.getElementById("dcui-responsive-movie-style");
      if (!style) {
        style = innerDocument.createElement("style");
        style.id = "dcui-responsive-movie-style";
        innerDocument.head.appendChild(style);
      }
      style.textContent = `
        html, body {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: hidden !important;
        }
        .v-container {
          box-sizing: border-box !important;
          width: min(100%, ${originalWidth}px) !important;
          max-width: 100% !important;
        }
        .video_wrap, .video_inbox, .dc_mv, .video_infobox {
          box-sizing: border-box !important;
          width: 100% !important;
          max-width: 100% !important;
        }
        .video_wrap {
          display: block !important;
        }
        .video_inbox {
          height: auto !important;
          aspect-ratio: ${originalWidth} / ${originalHeight};
        }
        .dc_mv {
          display: block !important;
          height: 100% !important;
          object-fit: contain;
        }
      `;
      frame.style.setProperty("width", "100%", "important");
      frame.style.setProperty("max-width", "100%", "important");
      frame.style.setProperty("display", "block", "important");

      frame.__dcuiMovieResizeObserver?.disconnect();
      const syncHeight = () => {
        if (!frame.isConnected || !container.isConnected) return;
        const height = Math.ceil(container.getBoundingClientRect().height);
        if (height > 0) frame.style.setProperty("height", `${height}px`, "important");
      };
      const resizeObserver = new ResizeObserver(syncHeight);
      resizeObserver.observe(container);
      frame.__dcuiMovieResizeObserver = resizeObserver;
      innerDocument.defaultView?.requestAnimationFrame(() => {
        syncHeight();
        innerDocument.defaultView?.requestAnimationFrame(syncHeight);
      });
    },

    bindRecommendationReadinessGuard() {
      if (document.documentElement.dataset.dcuiRecommendationGuard === "true") return;
      document.documentElement.dataset.dcuiRecommendationGuard = "true";
      const queued = new WeakSet();
      const replaying = new WeakSet();
      const ready = (button) => {
        const galleryId = cleanText(document.getElementById("id")?.value);
        const encryptedNo = cleanText(document.getElementById("e_s_n_o")?.value);
        const postNo = cleanText(button?.dataset.no);
        const token = document.cookie.match(/(?:^|;\s*)ci_c=([^;]+)/)?.[1] || "";
        return Boolean(galleryId && encryptedNo && postNo && token);
      };

      document.addEventListener("click", (event) => {
        const button = event.target.closest?.(".btn_recom_up, .btn_recom_down");
        if (!button) return;
        if (replaying.has(button)) {
          replaying.delete(button);
          return;
        }
        if (ready(button)) return;

        event.preventDefault();
        event.stopImmediatePropagation();
        if (queued.has(button)) return;
        queued.add(button);
        const startedAt = performance.now();
        const retry = () => {
          if (!button.isConnected) {
            queued.delete(button);
            return;
          }
          if (ready(button) || performance.now() - startedAt >= 2500) {
            queued.delete(button);
            replaying.add(button);
            button.click();
            return;
          }
          window.setTimeout(retry, 50);
        };
        window.setTimeout(retry, 50);
      }, true);
    },

    decorateHeader(articleHeader) {
      if (!articleHeader || articleHeader.dataset.dcuiHeaderDecorated === "true") return;

      const title = articleHeader.querySelector(".title");
      const originalDate = articleHeader.querySelector(".gall_date");
      if (title && originalDate) {
        const date = document.createElement("span");
        date.className = "dcui-article-date";
        date.textContent = cleanText(originalDate.getAttribute("title") || originalDate.textContent);
        title.appendChild(date);
        originalDate.classList.add("dcui-original-date");
      }

      const metrics = [
        [articleHeader.querySelector(".gall_count"), "조회"],
        [articleHeader.querySelector(".gall_reply_num"), "추천"],
      ];
      for (const [node, label] of metrics) {
        if (!node) continue;
        const value = cleanText(node.textContent).match(/[\d,]+/)?.[0] || "0";
        node.textContent = `${label} ${value}`;
      }
      const comment = articleHeader.querySelector(".gall_comment a");
      if (comment) {
        const value = cleanText(comment.textContent).match(/[\d,]+/)?.[0] || "0";
        comment.textContent = `댓글 ${value}`;
      }

      articleHeader.dataset.dcuiHeaderDecorated = "true";
    },

    injectStyle() {
      if (document.getElementById("dcui-article-style")) return;

      const fontAwesomeUrl = GM_getResourceURL("dcui-fontawesome");
      const style = document.createElement("style");
      style.id = "dcui-article-style";
      style.textContent = `
        @font-face {
          font-family: "dcui-FontAwesome";
          src: url("${fontAwesomeUrl}") format("woff2");
          font-style: normal;
          font-weight: normal;
          font-display: block;
        }
        #dcui-article-quick-nav {
          display: none;
        }
        html.dcui-enabled #dcui-article-quick-nav {
          position: fixed;
          right: max(12px, calc((100vw - 1050px) / 2 - 40px));
          bottom: 50px;
          z-index: 100;
          display: flex;
          box-sizing: border-box;
          width: 30px;
          flex-direction: column;
          margin: 0;
          padding: 0;
          overflow: visible;
          border: 1px solid var(--dcui-color-border-strong);
          border-radius: 4px;
          background: var(--dcui-color-surface-muted);
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
          font-family: var(--dcui-font);
        }
        html.dcui-enabled #dcui-article-quick-nav > a {
          position: relative;
          display: flex;
          box-sizing: border-box;
          width: 28px;
          height: 28px;
          align-items: center;
          justify-content: center;
          margin: 0;
          padding: 0;
          border-bottom: 1px solid var(--dcui-color-border-soft);
          color: var(--dcui-color-faint);
          text-decoration: none;
        }
        html.dcui-enabled #dcui-article-quick-nav > a:last-child {
          border-bottom: 0;
        }
        html.dcui-enabled #dcui-article-quick-nav > a:hover,
        html.dcui-enabled #dcui-article-quick-nav > a:focus-visible {
          z-index: 1;
          background: var(--dcui-color-surface-muted);
          color: var(--dcui-color-nav-light);
          outline: 0;
        }
        html.dcui-enabled #dcui-article-quick-nav > a > b {
          position: absolute;
          overflow: hidden;
          width: 1px;
          height: 1px;
          clip-path: inset(50%);
          white-space: nowrap;
        }
        html.dcui-enabled #dcui-article-quick-nav .dcui-quick-nav-icon {
          display: inline-block;
          flex: 0 0 auto;
          width: 16px;
          color: currentColor;
          font: normal normal normal 13px/1 "dcui-FontAwesome";
          text-align: center;
          text-rendering: auto;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }
        html.dcui-enabled #top,
        html.dcui-enabled #bottom_listwrap,
        html.dcui-enabled #dcui-article-top,
        html.dcui-enabled #dcui-article-bottom,
        html.dcui-enabled #dcui-comments-anchor {
          scroll-margin-top: 8px;
        }
        html.dcui-enabled .dcui-article {
          box-sizing: border-box;
          width: 100%;
          color: var(--dcui-color-text);
          font-family: var(--dcui-font);
        }
        html.dcui-enabled .dcui-article .dcui-article-header {
          margin: 0;
          padding: 0;
          border-top: 2px solid var(--dcui-color-nav-light);
          border-bottom: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled .dcui-article .dcui-article-header .title {
          min-height: 52px;
          margin: 0;
          padding: 15px 12px 11px;
          color: var(--dcui-color-text-strong);
          font-size: 19px;
          font-weight: 700;
          line-height: 25px;
          letter-spacing: -0.4px;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .gall_writer {
          min-height: 38px;
          padding: 9px 12px;
          border-top: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-subtle);
          color: var(--dcui-color-muted);
          line-height: 19px;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .gall_writer .nickname,
        html.dcui-enabled .dcui-article .dcui-article-header .gall_writer .nickname em {
          color: var(--dcui-color-text-soft);
          font-weight: 700;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .gall_date {
          margin-left: 9px;
          color: var(--dcui-color-faint);
          font-size: 11px;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .fr > span {
          margin-left: 10px;
          color: var(--dcui-color-muted);
          font-size: 11px;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .gall_comment a {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          min-width: 52px;
          height: 22px;
          padding: 0 10px 2px;
          line-height: normal;
          vertical-align: middle;
          color: var(--dcui-color-link);
          text-decoration: none;
        }
        html.dcui-enabled .dcui-article-body {
          border-bottom: 0;
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled .dcui-article-body > .inner {
          box-sizing: border-box;
          width: 100%;
          padding: 32px 12px 22px;
        }
        html.dcui-enabled .dcui-article-body .writing_view_box,
        html.dcui-enabled .dcui-article-body .write_div {
          box-sizing: border-box;
          width: 100% !important;
          max-width: 100%;
          color: var(--dcui-color-text-strong);
          font-size: 14px;
          line-height: 1.7;
        }
        html.dcui-enabled .dcui-article-body .img_area,
        html.dcui-enabled .dcui-article-body .img_comment {
          box-sizing: border-box; max-width: 100%;
        }
        html.dcui-enabled .dcui-article-body .img_comment {
          width: 100%; text-align: left;
        }
        html.dcui-enabled .dcui-article-body .img_comment :is(.cmt_write_box,.cmt_txt_cont) {
          display: flex; min-width: 0; gap: 10px;
        }
        html.dcui-enabled .dcui-article-body .img_comment :is(.cmt_txt_cont,.cmt_write) {
          flex: 1; min-width: 0; margin-left: 0;
        }
        html.dcui-enabled .dcui-article-body .img_comment .cmt_txt_cont textarea {
          width: 100%; box-sizing: border-box;
        }
        html.dcui-enabled .dcui-article-body .img_comment .cmt_txt_cont .cmt_cont_bottm {
          flex: none; margin-left: 0;
        }
        html.dcui-enabled .dcui-article-body .img_comment :is(.cmt_write_box,.cmt_txt_cont)::after {
          display: none;
        }
        html.dcui-enabled .dcui-article-body .img_comment :is(.cmt_info,.reply_info) > .addbox,
        html.dcui-enabled .dcui-article-body .img_comment :is(.cmt_info,.reply_info):not(:has(> .addbox)) {
          display: flex; align-items: flex-start;
        }
        html.dcui-enabled .dcui-article-body .img_comment :is(.cmt_txtbox,.usertxt) {
          flex: 1; width: auto; min-width: 0; overflow-wrap: anywhere;
        }
        html.dcui-enabled .dcui-article-body .writing_view_box img,
        html.dcui-enabled .dcui-article-body .writing_view_box video {
          max-width: 100% !important;
          height: auto !important;
        }
        html.dcui-enabled .dcui-article-body .writing_view_box iframe,
        html.dcui-enabled .dcui-article-body .writing_view_box embed {
          max-width: 100% !important;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box {
          margin-top: 0 !important;
          margin-bottom: 0 !important;
          padding-top: 0 !important;
          padding-bottom: 0 !important;
        }
        html.dcui-enabled .dcui-article-body .recom_bottom_box {
          margin-top: 0 !important;
          margin-bottom: 0 !important;
          padding-top: 0 !important;
          padding-bottom: 0 !important;
        }
        html.dcui-enabled .dcui-article-body .appending_file_box {
          margin-top: 24px;
          padding: 10px 12px;
          border: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-subtle);
          color: var(--dcui-color-muted);
        }
        html.dcui-enabled .view_bottom_btnbox {
          min-height: 44px;
          padding-top: 10px;
          border-top: 1px solid var(--dcui-color-border);
        }
        html.dcui-enabled .view_bottom_btnbox button {
          height: 30px;
          border: 1px solid var(--dcui-color-nav-light);
          border-radius: 0;
          background: var(--dcui-color-nav-light);
          color: var(--dcui-color-on-accent);
          line-height: 28px;
        }
        html.dcui-enabled .dcui-comments {
          margin-top: 28px;
          border-top: 2px solid var(--dcui-color-nav-light);
          color: var(--dcui-color-text);
          font-family: var(--dcui-font);
        }
        html.dcui-enabled .dcui-comments .comment_count {
          box-sizing: border-box;
          min-height: 42px;
          padding: 10px 12px;
          border-bottom: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-subtle);
        }
        html.dcui-enabled .dcui-comments .comment_count .font_red {
          color: var(--dcui-color-link);
        }
        html.dcui-enabled .dcui-comments .comment_box {
          border-bottom: 1px solid var(--dcui-color-border);
        }
        html.dcui-enabled .dcui-comments .cmt_list {
          margin: 0;
          padding: 0;
        }
        html.dcui-enabled .dcui-comments .ub-content.block-disable {
          display: none !important;
        }
        html.dcui-enabled .dcui-comments .cmt_list > li.ub-content.dory {
          display: none !important;
        }
        html.dcui-enabled .dcui-comments .cmt_info {
          position: relative;
        }
        html.dcui-enabled .dcui-comments .cmt_info > .addbox {
          display: flex !important;
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          padding-right: 140px;
        }
        html.dcui-enabled .dcui-comments .cmt_info > .addbox > .cmt_nickbox {
          float: none !important;
          flex: 0 0 152px;
          min-width: 0;
        }
        html.dcui-enabled .dcui-comments .cmt_info > .addbox > .cmt_txtbox {
          float: none !important;
          flex: 1 1 auto;
          width: auto !important;
          max-width: calc(100% - 152px);
          min-width: 0;
        }
        html.dcui-enabled .dcui-comments .cmt_info > .fr {
          position: absolute;
          top: 9px;
          right: 3px;
          float: none !important;
        }
        html.dcui-enabled .dcui-comments .cmt_info > .addbox > .fr {
          position: absolute;
          top: 9px;
          right: 3px;
          float: none !important;
        }
        html.dcui-enabled .dcui-comments .reply_info {
          position: relative;
          min-width: 0;
        }
        html.dcui-enabled .dcui-comments .reply_info:not(:has(> .addbox)) {
          display: flex;
          box-sizing: border-box;
          width: 100%;
          padding-right: 140px;
        }
        html.dcui-enabled .dcui-comments .reply_info > .addbox {
          display: flex !important;
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          padding-right: 140px;
        }
        html.dcui-enabled .dcui-comments .reply_info > .cmt_nickbox,
        html.dcui-enabled .dcui-comments .reply_info > .addbox > .cmt_nickbox {
          float: none !important;
          flex: 0 0 133px;
          min-width: 0;
        }
        html.dcui-enabled .dcui-comments .reply_info > .cmt_txtbox,
        html.dcui-enabled .dcui-comments .reply_info > .usertxt,
        html.dcui-enabled .dcui-comments .reply_info > .addbox > .cmt_txtbox,
        html.dcui-enabled .dcui-comments .reply_info > .addbox > .usertxt {
          float: none !important;
          flex: 1 1 auto;
          width: auto !important;
          max-width: calc(100% - 133px);
          min-width: 0;
        }
        html.dcui-enabled .dcui-comments .cmt_info .cmt_txtbox > .usertxt,
        html.dcui-enabled .dcui-comments .reply_info .cmt_txtbox > .usertxt {
          box-sizing: border-box;
          width: auto !important;
          max-width: 100%;
          min-width: 0;
        }
        html.dcui-enabled .dcui-comments .cmt_txtbox:has(> .comment_dccon) {
          display: inline-flex !important;
          flex: 1 1 auto;
          flex-flow: row nowrap;
          align-items: flex-start;
          width: auto !important;
          max-width: 100%;
        }
        html.dcui-enabled .dcui-comments .cmt_txtbox:has(> .mention) {
          flex-wrap: wrap;
        }
        html.dcui-enabled .dcui-comments .cmt_txtbox:has(> .mention) > .mention {
          flex: 0 0 100%;
        }
        html.dcui-enabled .dcui-comments .cmt_txtbox > .comment_dccon,
        html.dcui-enabled .dcui-comments .reply_info .comment_dccon {
          float: none !important;
          flex: 0 0 auto;
          width: auto !important;
          max-width: none;
        }
        html.dcui-enabled .dcui-comments .coment_dccon_info {
          box-sizing: border-box;
          width: max-content;
        }
        html.dcui-enabled .dcui-comments .coment_dccon_info > .over_alt {
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-comments .reply_info > .fr {
          position: absolute;
          top: 0;
          right: 0;
          float: none !important;
        }
        html.dcui-enabled .dcui-comments .reply_info > .addbox > .fr {
          position: absolute;
          top: 0;
          right: 0;
          float: none !important;
        }
        html.dcui-enabled .dcui-comments .cmt_info {
          color: var(--dcui-color-muted);
          font-size: 11px;
        }
        html.dcui-enabled .dcui-comments .cmt_nickbox .nickname,
        html.dcui-enabled .dcui-comments .cmt_nickbox .nickname em {
          color: var(--dcui-color-text-soft);
          font-weight: 700;
        }
        html.dcui-enabled .dcui-comments .cmt_nickbox:has(> .dcui-user-identifier),
        html.dcui-enabled .dcui-comments .cmt_nickbox .addbox:has(> .dcui-user-identifier) {
          display: flex;
          align-items: center;
          min-width: 0;
        }
        html.dcui-enabled .dcui-comments .cmt_nickbox:has(> .dcui-user-identifier) > .nickname,
        html.dcui-enabled .dcui-comments .cmt_nickbox .addbox:has(> .dcui-user-identifier) > .nickname {
          flex: 0 1 auto;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-comments .cmt_nickbox .dcui-user-identifier {
          flex: 0 1 auto;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-user-identifier {
          margin-left: 3px;
          color: var(--dcui-color-faint);
          font-size: 10px;
          font-weight: 400;
          pointer-events: none;
        }
        html.dcui-enabled table.dcui-list-table .dcui-user-identifier {
          font-size: 9px;
        }
        html.dcui-enabled .dcui-comments .cmt_txtbox {
          padding-top: 0;
          color: var(--dcui-color-text-strong);
          font-size: 13px;
          line-height: 1.6;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box {
          padding-top: 19px !important;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box {
          box-sizing: border-box;
          width: 100%;
          margin-top: 12px;
          padding: 12px;
          border: 1px solid var(--dcui-color-border);
          background: var(--dcui-color-subtle);
        }
        html.dcui-enabled .dcui-comments .cmt_write_box input,
        html.dcui-enabled .dcui-comments .cmt_write_box textarea {
          border: 1px solid var(--dcui-color-border-strong);
          border-radius: 0;
          background: var(--dcui-color-surface);
          color: var(--dcui-color-text);
        }
        html.dcui-enabled .dcui-comments .cmt_write_box textarea {
          box-sizing: border-box;
          width: 100%;
          min-height: 78px;
          padding: 9px;
          resize: vertical;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box button {
          border-radius: 0;
        }
        html.dcui-enabled .dcui-comments .btn_cmt_refresh,
        html.dcui-enabled .dcui-comments .btn_cmt_close,
        html.dcui-enabled .dcui-comments .contgo {
          color: var(--dcui-color-muted);
          font-size: 13px;
        }
        html.dcui-enabled .dcui-comments .comment_box > .bottom_paging_box {
          height: auto !important;
          min-height: 38px !important;
          padding: 6px 0 !important;
        }
        html.dcui-enabled .dcui-comments .comment_box > .bottom_paging_box > .cmt_paging {
          display: flex;
          flex: 0 1 auto;
          height: 26px;
          align-items: center;
          justify-content: center;
          padding: 0 !important;
        }
        html.dcui-enabled .dcui-comments .comment_box > .bottom_paging_box > .cmt_inner {
          top: 50% !important;
          margin-top: 0 !important;
          transform: translateY(-50%);
        }
        html.dcui-enabled .dcui-article .dcui-article-header {
          margin: 0 0 6px;
          border-top: 1px solid var(--dcui-color-border-strong) !important;
          border-bottom: 1px solid var(--dcui-color-border-strong);
        }
        html.dcui-enabled .dcui-article .dcui-article-header .title {
          position: relative;
          box-sizing: border-box;
          min-height: 43px;
          padding: 11px 155px 9px 11px;
          border-bottom: 1px solid var(--dcui-color-border-strong);
          background: var(--dcui-color-surface-muted);
          color: var(--dcui-color-text-strong);
          font-size: 17px;
          line-height: 18px;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .dcui-article-date {
          position: absolute;
          top: 13px;
          right: 11px;
          color: var(--dcui-color-faint);
          font-size: 11px;
          font-weight: 400;
          letter-spacing: 0;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .title:has(> .title_subject) {
          display: flex;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .title_headtext {
          flex: none;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .title_headtext:not(:empty):has(+ .title_subject)::after {
          content: " ";
          white-space: pre;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .title_subject {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .gall_writer {
          display: flex;
          box-sizing: border-box;
          align-items: center;
          justify-content: space-between;
          min-height: 34px;
          padding: 6px 11px;
          border-top: 0;
          background: var(--dcui-color-surface);
          line-height: 19px;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .dcui-original-date,
        html.dcui-enabled .dcui-article .dcui-article-header .gall_scrap {
          display: none !important;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .gall_writer > .fl,
        html.dcui-enabled .dcui-article .dcui-article-header .gall_writer > .fr {
          float: none;
          display: flex;
          align-items: center;
          min-height: 22px;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .gall_writer > .fr {
          flex-shrink: 0;
          padding: 0;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .fr > .gall_count,
        html.dcui-enabled .dcui-article .dcui-article-header .fr > .gall_reply_num {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          height: 22px;
          padding: 0 10px 2px;
          line-height: normal;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .fr > span {
          position: relative;
          margin-left: 0;
          color: var(--dcui-color-muted);
          font-size: 11px;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .fr > .gall_comment {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          height: 22px;
          padding: 0 0 0 10px;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .gall_comment a {
          margin: 0;
        }
        html.dcui-enabled .dcui-article .dcui-article-header .fr > span::before {
          position: absolute;
          top: 50%;
          left: 0;
          margin: 0;
          transform: translateY(-50%);
        }
        html.dcui-enabled .dcui-article-body > .inner {
          margin-bottom: 0 !important;
          padding: 0 15px;
        }
        html.dcui-enabled .dcui-article-body .writing_view_box,
        html.dcui-enabled .dcui-article-body .write_div {
          min-height: 0 !important;
          margin-bottom: 0 !important;
          padding-bottom: 0 !important;
          font-size: 13px;
          line-height: 1.6;
        }
        /* 1.9.37의 분할 추천 UI는 원본 디시 컨트롤을 사용하도록 비활성화한다. */
        @media not all {
        html.dcui-enabled .dcui-article-body .btn_recommend_box {
          width: 100%;
          min-height: 0 !important;
          height: auto !important;
          margin-top: 8px !important;
          margin-bottom: 0 !important;
          padding: 6px 0 2px;
          border: 0;
          border-top: 1px solid var(--dcui-color-border);
          background: transparent;
        }
        html.dcui-enabled .dcui-article-body .positionr {
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box > .inner_box {
          display: flex;
          width: auto;
          height: 34px;
          align-items: stretch;
          justify-content: center;
          gap: 8px;
          margin: 0 auto;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box > .inner_box > .inner {
          display: grid;
          box-sizing: border-box;
          grid-template-columns: 34px 42px;
          width: 76px;
          height: 34px;
          align-items: center;
          margin: 0;
          padding: 0;
          overflow: hidden;
          border: 1px solid var(--dcui-color-border-strong);
          border-radius: 4px;
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box > .inner_box > .inner:has(.btn_recom_up) {
          grid-template-columns: 34px 84px;
          width: 118px;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_up,
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_down {
          grid-column: 1;
          grid-row: 1;
          box-sizing: border-box;
          width: 34px;
          min-width: 34px;
          height: 34px;
          margin: 0;
          border: 0;
          border-right: 1px solid var(--dcui-color-border-soft);
          border-radius: 0;
          padding: 0;
          background: var(--dcui-color-surface-muted);
          box-shadow: none;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_up:hover,
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_down:hover {
          background: var(--dcui-color-surface-selected);
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_up::after,
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_down::after {
          content: none;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_up::before,
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_down::before {
          display: block;
          width: 32px;
          height: 32px;
          color: var(--dcui-color-link-secondary);
          font-family: Arial, sans-serif;
          font-weight: 700;
          line-height: 32px;
          text-align: center;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_up::before {
          content: "☆";
          font-size: 25px;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_up.on::before {
          content: "★";
          color: #e2a900;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_down::before {
          content: "×";
          color: var(--dcui-color-icon);
          font-size: 27px;
          font-weight: 400;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_up em,
        html.dcui-enabled .dcui-article-body .btn_recommend_box .btn_recom_down em {
          display: none !important;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .up_num_box,
        html.dcui-enabled .dcui-article-body .btn_recommend_box .down_num_box {
          grid-column: 2;
          grid-row: 1;
          display: grid;
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          height: 32px;
          align-items: center;
          margin: 0;
          padding: 0;
          border: 0;
          border-radius: 0;
          background: var(--dcui-color-surface);
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .up_num_box {
          grid-template-columns: 42px 42px;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .down_num_box {
          grid-template-columns: 42px;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .up_num_box .up_num,
        html.dcui-enabled .dcui-article-body .btn_recommend_box .down_num_box .down_num,
        html.dcui-enabled .dcui-article-body .btn_recommend_box .up_num_box .sup_num {
          display: flex !important;
          box-sizing: border-box;
          min-width: 0;
          height: 32px;
          align-items: center;
          justify-content: center;
          margin: 0;
          padding: 0 4px;
          font: 700 12px/32px Tahoma, sans-serif;
          text-align: center;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .up_num_box .sup_num {
          gap: 3px;
          border-left: 1px solid var(--dcui-color-border-soft);
          color: var(--dcui-color-text-soft);
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .up_num_box .sup_num .writer_nikcon {
          display: inline-flex;
          align-items: center;
          margin: 0;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .up_num_box .sup_num img {
          display: block;
          width: auto;
          max-width: 13px !important;
          height: auto !important;
          max-height: 13px;
          margin: 0;
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .up_num_box .up_num {
          color: var(--dcui-color-link-bright);
        }
        html.dcui-enabled .dcui-article-body .btn_recommend_box .down_num_box .down_num {
          color: var(--dcui-color-muted);
        }
        html.dcui-enabled .dcui-article-body .recom_bottom_box {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 3px;
          min-height: 22px;
          height: 22px !important;
          margin-top: 5px;
          margin-bottom: 0 !important;
          padding: 0 !important;
        }
        html.dcui-enabled .dcui-article-body .recom_bottom_box button {
          float: none !important;
          min-width: 0;
          height: 22px;
          margin: 0 !important;
          padding: 0 6px;
          line-height: 20px;
          white-space: nowrap;
        }
        }
        html.dcui-enabled .dcui-article-body .positionr {
          margin-top: 30px !important;
          margin-bottom: 0 !important;
          padding-top: 0 !important;
          padding-bottom: 0 !important;
        }
        html.dcui-enabled .dcui-comments {
          margin-top: 10px !important;
        }
        html.dcui-enabled .dcui-article-body > div:not([class])[style*="width:100%"][style*="text-align:center"] {
          display: none !important;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box {
          display: grid !important;
          grid-template-columns: minmax(0, 1fr);
          row-gap: 5px;
          width: 100% !important;
          min-height: 0 !important;
          margin-top: 8px;
          padding: 8px;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box > .fl {
          display: flex;
          float: none !important;
          width: auto !important;
          min-width: 0;
          min-height: 18px;
          align-items: center;
          gap: 5px;
          margin: 0 !important;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box .user_info_input {
          box-sizing: border-box;
          width: auto !important;
          min-width: 96px;
          margin: 0 !important;
          border-right: 1px solid var(--dcui-color-border-strong) !important;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box .user_info_input label {
          display: block;
          box-sizing: border-box;
          overflow: hidden;
          width: 100%;
          margin: 0;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box .user_info_input.id > label {
          width: 100% !important;
          height: 100%;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box .user_info_input input {
          box-sizing: border-box;
          width: 100px !important;
          min-width: 80px;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box > .cmt_txt_cont {
          float: none !important;
          box-sizing: border-box;
          width: auto !important;
          min-width: 0;
          margin: 0 !important;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box .cmt_write {
          float: none !important;
          box-sizing: border-box;
          width: 100% !important;
          min-width: 0;
          margin: 0 !important;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box .cmt_write textarea {
          display: block;
          box-sizing: border-box;
          width: 100% !important;
          min-width: 0;
          min-height: 70px;
          height: 70px;
          margin: 0 !important;
          padding: 7px 8px;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box .cmt_textarea_label {
          box-sizing: border-box;
          width: 100% !important;
          padding: 7px 8px;
          font-size: 11px;
          line-height: 18px;
        }
        html.dcui-enabled .dcui-comments .cmt_write_box .cmt_cont_bottm {
          box-sizing: border-box;
          width: 100% !important;
          min-height: 26px;
          margin-top: 5px;
        }
        html.dcui-enabled .view_bottom_btnbox {
          box-sizing: border-box;
          width: 100%;
          min-height: 27px;
          height: 27px;
          margin: 7px 0 5px !important;
          padding: 0 !important;
          border-top: 0;
        }
        html.dcui-enabled .view_bottom_btnbox > .fl,
        html.dcui-enabled .view_bottom_btnbox > .fr {
          display: flex;
          align-items: center;
          gap: 4px;
          height: 27px;
        }
        html.dcui-enabled .view_bottom_btnbox button {
          box-sizing: border-box;
          min-width: 54px;
          height: 26px;
          padding: 0 10px;
          border: 1px solid var(--dcui-color-border-strong);
          border-radius: 3px;
          background: linear-gradient(to bottom, var(--dcui-color-control-gradient-top) 0, var(--dcui-color-control-gradient-bottom) 100%);
          color: var(--dcui-color-text-soft);
          font-family: var(--dcui-font) !important;
          font-size: 11px !important;
          font-style: normal;
          line-height: 24px !important;
          letter-spacing: normal;
          white-space: nowrap;
          text-shadow: none;
        }
        html.dcui-enabled .view_bottom_btnbox > .fr .write {
          font-weight: 400 !important;
        }
        html.dcui-enabled .view_bottom_btnbox > .fl .concept.btn_lightpurple {
          border-color: var(--dcui-color-nav-light) !important;
          background: var(--dcui-color-nav-light) !important;
          color: var(--dcui-color-on-accent) !important;
          font-weight: 700 !important;
        }
        html.dcui-enabled .view_bottom_btnbox > .fl .concept.btn_whitepurple {
          border-color: var(--dcui-color-border-strong) !important;
          background: linear-gradient(to bottom, var(--dcui-color-control-gradient-top) 0, var(--dcui-color-control-gradient-bottom) 100%) !important;
          color: var(--dcui-color-text-soft) !important;
          font-weight: 400 !important;
        }
        html.dcui-enabled.dcui-page-view #bottom_listwrap #kakao_search {
          display: none !important;
        }
        html.dcui-enabled.dcui-page-view #bottom_listwrap,
        html.dcui-enabled.dcui-page-view #bottom_listwrap > .left_content,
        html.dcui-enabled.dcui-page-view #bottom_listwrap > .left_content > article,
        html.dcui-enabled.dcui-page-view #bottom_listwrap .gall_listwrap {
          margin-top: 0 !important;
          padding-top: 0 !important;
        }
        html.dcui-enabled .dcui-comments {
          border-top: 0;
        }
        html.dcui-enabled .dcui-comments .comment_count {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 4px 12px;
          min-height: 38px;
          height: auto;
          padding: 8px 12px;
          border: 1px solid var(--dcui-color-border) !important;
          border-radius: 4px;
          background: linear-gradient(to bottom, var(--dcui-color-control-gradient-top) 0, var(--dcui-color-control-gradient-soft-bottom) 100%);
          color: var(--dcui-color-text-soft);
          font-size: 13px;
          line-height: 20px;
        }
        html.dcui-enabled .dcui-comments .comment_count::after {
          display: none;
        }
        html.dcui-enabled .dcui-comments .comment_count > .num_box,
        html.dcui-enabled .dcui-comments .comment_count > .fr {
          float: none;
          width: auto;
          line-height: 20px;
        }
        html.dcui-enabled .dcui-comments .comment_count .comment_sort {
          display: inline-flex;
          align-items: center;
          vertical-align: middle;
          line-height: 20px;
        }
        html.dcui-enabled .dcui-comments .comment_sort .radiobox {
          display: inline-flex;
          align-items: center;
          height: 20px;
          line-height: 20px;
        }
        html.dcui-enabled .dcui-comments .comment_sort .checkmark {
          top: 50%;
          transform: translateY(-50%);
        }
        html.dcui-enabled .dcui-comments .comment_box {
          border-top: 0 !important;
        }
        html.dcui-enabled .dcui-comments .nomem_comment_info {
          display: block !important;
          float: none !important;
          clear: both;
          box-sizing: border-box;
          width: 100% !important;
          margin-right: 0 !important;
          margin-left: 0 !important;
          text-align: center !important;
        }
        html.dcui-enabled .dcui-comments .repley_add_vote {
          display: none !important;
        }
      `;
      document.documentElement.appendChild(style);
    },
  });

  const SelectionSearchController = Object.freeze({
    mount(context) {
      if (document.getElementById("dcui-selection-search")) return;
      const menu = document.createElement("div");
      menu.id = "dcui-selection-search";
      menu.setAttribute("role", "group");
      menu.setAttribute("aria-label", "선택한 글자 검색");
      menu.hidden = true;
      const galleryLink = document.createElement("a");
      galleryLink.id = "dcui-selection-gallery-search";
      galleryLink.textContent = "갤러리 검색";
      galleryLink.setAttribute("aria-label", "선택한 글자를 현재 갤러리에서 검색");
      menu.append(galleryLink);
      document.body.appendChild(menu);

      const style = document.createElement("style");
      style.id = "dcui-selection-search-style";
      style.textContent = `
        #dcui-selection-search[hidden] { display: none !important; }
        html:not(.dcui-enabled) #dcui-selection-search { display: none !important; }
        html.dcui-enabled #dcui-selection-search {
          position: fixed;
          z-index: 2147483646;
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
          border: 1px solid var(--dcui-color-border-strong);
          border-radius: 4px;
          background: var(--dcui-color-surface);
          color: var(--dcui-color-text-strong);
          box-shadow: 0 2px 9px rgba(0, 0, 0, .18);
          font: 12px/18px Arial, sans-serif;
          overflow: hidden;
        }
        html.dcui-enabled #dcui-selection-search a {
          display: block;
          padding: 5px 9px;
          color: inherit;
          text-decoration: none;
          white-space: nowrap;
          cursor: pointer;
        }
        html.dcui-enabled #dcui-selection-search a:hover,
        html.dcui-enabled #dcui-selection-search a:focus-visible {
          color: var(--dcui-color-accent);
          background: var(--dcui-color-surface-hover);
        }
      `;
      document.documentElement.appendChild(style);

      const hide = () => { menu.hidden = true; };
      const update = () => {
        hide();
        if (!document.documentElement.classList.contains("dcui-enabled")) return;
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
        const keyword = selection.toString().replace(/\s+/g, " ").trim();
        if (!keyword || keyword.length > 100) return;
        const range = selection.getRangeAt(0);
        const parent = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
        if (!parent?.isConnected || !document.body.contains(parent)
          || parent.closest("input, textarea, select, [contenteditable], #dcui-selection-search")) return;
        const rect = range.getBoundingClientRect();
        if (!rect.width && !rect.height) return;

        const galleryUrl = new URL(context.urls.list);
        galleryUrl.searchParams.set("s_type", "search_subject_memo");
        galleryUrl.searchParams.set("s_keyword", keyword);
        galleryLink.href = galleryUrl.href;
        menu.hidden = false;
        const bounds = menu.getBoundingClientRect();
        menu.style.left = `${Math.max(8, Math.min(rect.right + 6, innerWidth - bounds.width - 8))}px`;
        menu.style.top = `${Math.max(8, Math.min(rect.bottom + 6, innerHeight - bounds.height - 8))}px`;
      };
      document.addEventListener("mouseup", (event) => {
        if (event.button === 0) requestAnimationFrame(update);
      });
      document.addEventListener("keyup", (event) => {
        if (event.key.startsWith("Arrow") || event.key === "Shift") requestAnimationFrame(update);
      });
      document.addEventListener("mousedown", (event) => {
        if (!menu.contains(event.target)) hide();
      });
      document.addEventListener("contextmenu", hide);
      window.addEventListener("scroll", hide, true);
      window.addEventListener("resize", hide);
    },
  });

  const IdentifierSearchController = Object.freeze({
    mount(context) {
      if (document.getElementById("dcui-identifier-search-style")) return;
      const current = {
        path: new URL(context.urls.list).pathname,
        galleryId: context.galleryId,
        galleryName: cleanText(DcAdapter.galleryTitle()?.textContent)
          .replace(/갤러리\s*(미니|마이너)$/, "갤러리 $1") || context.galleryId,
      };
      const galleryKey = ({ path, galleryId }) => path + "?" + galleryId;
      const galleryFromUrl = (raw, name) => {
        let url;
        try { url = new URL(raw, location.origin); } catch { return null; }
        if (url.origin !== location.origin) return null;
        const board = PageContext.fromLocation(new URL(galleryBoardHref(url.href)));
        if (!board || !url.searchParams.has("id") && PAGE_RE.test(url.pathname)
          || !/^[\w-]+$/.test(board.galleryId)) return null;
        return { path: new URL(board.urls.list).pathname, galleryId: board.galleryId, galleryName: name || board.galleryId };
      };
      const historyIndexKey = "dcui:writer-search-index-v1";
      const identityLabel = (name, value) => name && name !== value ? `${name} (${value})` : value;
      const searchKey = (identity, gallery) => `dcui:writer-search-v1:${JSON.stringify([
        gallery.path, gallery.galleryId, identity.kind, identity.value,
      ])}`;
      const readIndex = () => {
        const index = GM_getValue(historyIndexKey, []);
        return Array.isArray(index) ? index.filter(entry => entry && entry.value
          && (entry.kind === "uid" || entry.kind === "ip") && /^[\w-]+$/.test(entry.galleryId)
          && PAGE_RE.test(entry.path) && entry.path.endsWith("/lists/")
          && entry.key === searchKey(entry, entry)) : [];
      };
      const readSearch = (key) => {
        const saved = GM_getValue(key, null);
        return saved && Number.isSafeInteger(saved.nextPage) && saved.nextPage >= 1
          && Array.isArray(saved.posts) ? saved : null;
      };
      let historyButton = null;
      const syncHistoryCard = () => {
        if (!historyButton) return;
        renderHistory();
      };
      const saveSearch = (identity, session, gallery, key) => {
        GM_setValue(key, { nextPage: session.nextPage, exhausted: session.exhausted,
          newestPostNo: session.newestPostNo, refreshState: session.refreshState, posts: session.posts });
        const index = readIndex();
        const entries = [{ key, path: gallery.path, galleryId: gallery.galleryId, galleryName: gallery.galleryName, kind: identity.kind,
          value: identity.value, name: identity.name, count: session.posts.length,
          lastPage: session.nextPage - 1, updatedAt: Date.now() },
          ...index.filter((entry) => entry.key !== key)];
        if (entries.length > 50 && !entries[50].archived) {
          const old = entries[50];
          GM_deleteValue(old.key);
          entries[50] = { ...old, archived: true };
        }
        GM_setValue(historyIndexKey, entries);
        syncHistoryCard();
      };
      const style = document.createElement("style");
      style.id = "dcui-identifier-search-style";
      style.textContent = `
        html:not(.dcui-enabled) #dcui-identifier-search { display: none !important; }
        html.dcui-enabled .dcui-user-identifier[role="button"] { cursor: pointer; pointer-events: auto; }
        html.dcui-enabled .dcui-user-identifier[role="button"]:hover,
        html.dcui-enabled .dcui-user-identifier[role="button"]:focus-visible { text-decoration: underline; }
        html.dcui-enabled .dcui-identifier-menu-item .dcui-user-identifier { display: none !important; }
        #dcui-identifier-search { position: fixed; z-index: 2147483645; inset: 0; display: grid;
          place-items: center; padding: 16px; box-sizing: border-box; background: rgba(0,0,0,.42); }
        #dcui-identifier-search .dcui-identifier-panel { box-sizing: border-box; width: min(560px, 100%);
          height: min(680px, 100%); display: flex; flex-direction: column; overflow: hidden;
          border: 1px solid var(--dcui-color-border-strong); border-radius: 8px;
          background: var(--dcui-color-surface); color: var(--dcui-color-text-strong);
          box-shadow: 0 12px 36px rgba(0,0,0,.25); font: 13px/1.45 Arial, sans-serif; }
        #dcui-identifier-search .dcui-identifier-head { display: flex; align-items: center;
          justify-content: space-between; min-height: 54px; padding: 0 16px 0 20px;
          border-bottom: 1px solid var(--dcui-color-border-soft); }
        #dcui-identifier-search .dcui-identifier-heading { display: flex; align-items: baseline;
          gap: 8px; min-width: 0; }
        #dcui-identifier-search h2 { flex: none; margin: 0; font-size: 16px; font-weight: 700; }
        #dcui-identifier-search .dcui-identifier-target { min-width: 0; overflow: hidden;
          text-overflow: ellipsis; white-space: nowrap; color: var(--dcui-color-muted); font-size: 12px; }
        #dcui-identifier-search .dcui-identifier-close { width: 32px; height: 32px; padding: 0;
          border: 0; border-radius: 4px; background: transparent; color: var(--dcui-color-text-soft);
          font: 22px/32px Arial, sans-serif; cursor: pointer; }
        #dcui-identifier-search .dcui-identifier-close:hover,
        #dcui-identifier-search .dcui-identifier-close:focus-visible { background: var(--dcui-color-surface-hover);
          color: var(--dcui-color-text-strong); }
        #dcui-identifier-search .dcui-identifier-filter { position: relative; z-index: 1;
          display: flex; align-items: center; gap: 8px; flex: none; padding: 10px 20px;
          border-bottom: 1px solid var(--dcui-color-border-soft); }
        #dcui-identifier-search .dcui-identifier-filter input,
        #dcui-identifier-search .dcui-identifier-sort-trigger { box-sizing: border-box; height: 32px;
          padding: 0 10px; border: 1px solid var(--dcui-color-border-strong); border-radius: 4px;
          background: var(--dcui-color-surface); color: var(--dcui-color-text-strong);
          font: 12px var(--dcui-font); }
        #dcui-identifier-search .dcui-identifier-filter input { flex: 1; min-width: 0; }
        #dcui-identifier-search .dcui-identifier-sort { position: relative; flex: none; width: 124px; }
        #dcui-identifier-search .dcui-identifier-sort-trigger { width: 100%; text-align: left; cursor: pointer; }
        #dcui-identifier-search .dcui-identifier-sort-trigger::after { content: ""; float: right;
          margin-top: 3px; border: 4px solid transparent; border-top-color: currentColor;
          transform: translateY(3px); }
        #dcui-identifier-search .dcui-identifier-sort-menu { position: absolute; top: calc(100% + 4px);
          right: 0; width: 100%; box-sizing: border-box; padding: 4px 0;
          border: 1px solid var(--dcui-color-border-strong); border-radius: 4px;
          background: var(--dcui-color-surface); box-shadow: 0 6px 16px rgba(0,0,0,.18); }
        #dcui-identifier-search .dcui-identifier-sort-menu[hidden] { display: none !important; }
        #dcui-identifier-search .dcui-identifier-sort-menu button { display: block; width: 100%;
          padding: 7px 10px; border: 0; background: transparent; color: var(--dcui-color-text-strong);
          font: 12px var(--dcui-font); text-align: left; cursor: pointer; }
        #dcui-identifier-search .dcui-identifier-sort-menu button:hover,
        #dcui-identifier-search .dcui-identifier-sort-menu button:focus-visible,
        #dcui-identifier-search .dcui-identifier-sort-menu button[aria-checked="true"] {
          background: var(--dcui-color-surface-hover); }
        #dcui-identifier-search .dcui-identifier-filter input::placeholder { color: var(--dcui-color-muted); }
        #dcui-identifier-search .dcui-identifier-filter input:focus-visible,
        #dcui-identifier-search .dcui-identifier-sort-trigger:focus-visible {
          outline: 2px solid var(--dcui-color-accent); outline-offset: 1px; }
        #dcui-identifier-search .dcui-identifier-results { flex: 1 1 auto; overflow: auto; min-height: 0;
          margin: 0; padding: 0; list-style: none; }
        #dcui-identifier-search .dcui-identifier-results:not(:has(li:not([hidden]))) { display: none; }
        #dcui-identifier-search .dcui-identifier-results li { display: flex; flex-direction: column;
          gap: 3px; min-height: 48px; padding: 7px 20px; box-sizing: border-box;
          border-bottom: 1px solid var(--dcui-color-border-soft); }
        #dcui-identifier-search .dcui-identifier-results li[hidden] { display: none !important; }
        #dcui-identifier-search .dcui-identifier-results li:hover { background: var(--dcui-color-surface-hover); }
        #dcui-identifier-search .dcui-identifier-main,
        #dcui-identifier-search .dcui-identifier-meta { display: flex; align-items: center;
          width: 100%; min-width: 0; gap: 7px; }
        #dcui-identifier-search .dcui-identifier-main { gap: 3px; }
        #dcui-identifier-search .dcui-identifier-results a { flex: 0 1 auto; min-width: 0; overflow: hidden;
          text-overflow: ellipsis; white-space: nowrap; color: var(--dcui-color-text-strong); text-decoration: none; }
        #dcui-identifier-search .dcui-identifier-results a:hover { color: var(--dcui-color-accent); }
        #dcui-identifier-search .dcui-identifier-results .icon_img { flex: none; vertical-align: -2px; }
        #dcui-identifier-search .dcui-identifier-replies { flex: none; color: var(--dcui-color-accent);
          font-size: 11px; }
        #dcui-identifier-search .dcui-identifier-meta small { min-width: 0; overflow: hidden;
          text-overflow: ellipsis; white-space: nowrap; color: var(--dcui-color-muted); font-size: 11px; }
        #dcui-identifier-search .dcui-identifier-stats { margin-left: auto; flex: none;
          color: var(--dcui-color-muted); font-size: 11px; }
        #dcui-identifier-search .dcui-identifier-empty { display: grid; flex: 1 1 auto; place-items: center;
          min-height: 0; padding: 16px; color: var(--dcui-color-muted); }
        #dcui-identifier-search .dcui-identifier-empty[hidden] { display: none !important; }
        #dcui-identifier-search .dcui-identifier-foot { display: flex; align-items: center;
          justify-content: space-between; gap: 12px; min-height: 40px; padding: 0 20px;
          color: var(--dcui-color-muted); font-size: 11px; }
        #dcui-identifier-search .dcui-identifier-count { color: var(--dcui-color-text-strong); font-size: 12px; }
        #dcui-identifier-search .dcui-identifier-actions { display: flex; gap: 8px; padding: 0 20px 12px; }
        #dcui-identifier-search .dcui-identifier-actions button { padding: 8px 12px;
          border: 1px solid var(--dcui-color-border-strong); border-radius: 4px;
          background: var(--dcui-color-surface); color: var(--dcui-color-text-strong); cursor: pointer; }
        #dcui-identifier-search .dcui-identifier-actions button:hover { background: var(--dcui-color-surface-hover); }
        #dcui-identifier-search .dcui-identifier-actions button[hidden] { display: none !important; }
        #dcui-identifier-search .dcui-identifier-actions button:disabled { cursor: default; opacity: .5; }
        #dcui-identifier-search .dcui-identifier-stop { margin-left: auto; }
        #dcui-identifier-search .dcui-identifier-progress { height: 3px; background: var(--dcui-color-border-soft); }
        #dcui-identifier-search .dcui-identifier-progress > span { display: block; height: 100%; width: 0;
          background: var(--dcui-color-accent); transition: width .2s ease; }
        html.dcui-enabled #dcui-sidebar .dcui-side-card.dcui-gallery-settings:has(+ .dcui-search-history-card) {
          margin-bottom: 0; border-bottom: 0; }
        #dcui-sidebar .dcui-search-history-collapsed > .dcui-side-title { border-bottom: 0; }
        #dcui-sidebar .dcui-search-history-body[hidden] { display: none !important; }
        :is(#dcui-sidebar, #dcui-identifier-search) .dcui-author-search-form {
          display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px; margin: 0;
          padding: 8px; border-bottom: 1px solid var(--dcui-color-border); }
        :is(#dcui-sidebar, #dcui-identifier-search) .dcui-author-search-form :is(input,select,button) {
          box-sizing: border-box; min-width: 0; width: 100%; height: 28px; padding: 0 6px;
          border: 1px solid var(--dcui-color-border-strong); background: var(--dcui-color-surface);
          color: var(--dcui-color-text-strong); font: 11px var(--dcui-font); }
        :is(#dcui-sidebar, #dcui-identifier-search) .dcui-author-search-form :is(select,.dcui-gallery-url) {
          grid-column: 1 / -1; }
        :is(#dcui-sidebar, #dcui-identifier-search) .dcui-author-search-form button {
          cursor: pointer; padding: 0 10px; background: var(--dcui-color-surface-muted); }
        :is(#dcui-sidebar, #dcui-identifier-search) .dcui-author-search-form button:hover { color: var(--dcui-color-link); }
        :is(#dcui-sidebar, #dcui-identifier-search) .dcui-author-search-form [hidden] { display: none !important; }
        #dcui-identifier-search .dcui-author-search-form { flex: none; padding: 10px 20px; }
        #dcui-identifier-search .dcui-author-search-form :is(input,select,button) {
          height: 32px; font-size: 12px; border-radius: 4px; }
        @media (min-width: 540px) {
          #dcui-identifier-search .dcui-author-search-form { grid-template-columns: 40% 1fr auto; }
          #dcui-identifier-search .dcui-author-search-form select { grid-column: auto; }
          #dcui-identifier-search .dcui-author-search-form .dcui-gallery-url { grid-row: 2; }
        }
        .dcui-author-search-form .dcui-gallery-find {
          grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 4px; }
        .dcui-gallery-find [role=status] { grid-column: 1 / -1; max-height: 180px; overflow: auto; }
        :is(#dcui-sidebar, #dcui-identifier-search) .dcui-gallery-find [role=status] button {
          display: block; text-align: left; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        #dcui-sidebar .dcui-history-gallery { color: var(--dcui-color-link); font-size: 11px; }
        #dcui-sidebar .dcui-history-entry > * { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        #dcui-sidebar .dcui-author-search-form:has(+ .dcui-history-list[hidden]) { border-bottom: 0; }
        #dcui-sidebar .dcui-history-list[hidden] { display: none !important; }
        #dcui-sidebar .dcui-history-list { max-height: 360px; overflow-y: auto;
          margin: 0; padding: 0; list-style: none; }
        #dcui-sidebar .dcui-history-list li { display: flex; align-items: center;
          min-height: 48px; padding: 0 5px 0 9px; border-bottom: 1px solid var(--dcui-color-border); }
        #dcui-sidebar .dcui-history-list li:last-child { border-bottom: 0; }
        #dcui-sidebar .dcui-history-entry { display: flex; flex: 1; flex-direction: column;
          min-width: 0; padding: 8px 0; border: 0; background: transparent;
          color: var(--dcui-color-text-soft); font: 11px/1.4 var(--dcui-font);
          text-align: left; cursor: pointer; }
        #dcui-sidebar .dcui-history-entry strong,
        #dcui-sidebar .dcui-history-entry small { display: block; overflow: hidden;
          text-overflow: ellipsis; white-space: nowrap; }
        #dcui-sidebar .dcui-history-entry small { color: var(--dcui-color-muted); font-size: 10px; }
        #dcui-sidebar .dcui-history-delete { flex: none; width: 24px; height: 30px; padding: 0; border: 0;
          background: transparent; color: var(--dcui-color-muted); cursor: pointer; }
        #dcui-sidebar .dcui-history-list li:hover { background: var(--dcui-color-surface-muted); }
        #dcui-sidebar .dcui-history-entry:hover,
        #dcui-sidebar .dcui-history-delete:hover { color: var(--dcui-color-link); }
      `;
      document.documentElement.appendChild(style);

      let active = null;
      const runningSearches = new Map();
      const close = () => {
        if (!active) return;
        if (!active.running) active.controller.abort();
        active.root.remove();
        active = null;
      };
      const searchForm = `<form class="dcui-author-search-form">
        <select aria-label="검색할 갤러리"></select>
        <input type="text" aria-label="식별코드 또는 IP" placeholder="식별코드·IP" autocomplete="off" required>
        <button type="submit">검색</button>
        <input class="dcui-gallery-url" type="url" aria-label="갤러리 주소" placeholder="갤러리 주소 붙여넣기" hidden disabled>
        <div class="dcui-gallery-find" hidden>
          <input type="search" placeholder="갤러리 이름" aria-label="갤러리 이름" autocomplete="off">
          <button type="button">찾기</button>
          <div role="status"></div>
        </div>
        <datalist></datalist></form>`;
      const bindSearch = (form, initial, value = "") => {
        const select = form.querySelector("select");
        const input = form.querySelector("input");
        const url = form.querySelector(".dcui-gallery-url");
        const suggestions = form.querySelector("datalist");
        suggestions.id = form.closest("#dcui-sidebar") ? "dcui-sidebar-authors" : "dcui-dialog-authors";
        input.setAttribute("list", suggestions.id);
        input.value = value;
        const galleries = new Map();
        const finder = form.querySelector(".dcui-gallery-find");
        const term = finder.querySelector("input");
        const find = finder.querySelector("button");
        const matches = finder.querySelector("[role=status]");
        let chosen;
        const update = () => {
          const previous = select.value || galleryKey(initial);
          const entries = readIndex();
          galleries.clear();
          const add = gallery => {
            if (!gallery || galleries.has(galleryKey(gallery))) return;
            galleries.set(galleryKey(gallery), gallery);
          };
          add(current);
          const strip = document.getElementById("dcui-gallery-strip")?.__dcuiGalleryData;
          for (const link of [...(strip?.favoriteLinks || []), ...(strip?.recentLinks || [])])
            add(galleryFromUrl(link.href, link.name));
          for (const entry of entries) add(entry);
          add(initial);
          add(chosen);
          select.replaceChildren();
          for (const [key, gallery] of galleries) {
            const label = gallery.galleryName || gallery.galleryId;
            select.add(new Option(gallery === current ? "현재 · " + label : label, key));
          }
          select.add(new Option("갤러리 검색…", "find"));
          select.add(new Option("갤러리 주소 입력…", "url"));
          if (previous === "url" || previous === "find" || galleries.has(previous)) select.value = previous;
          suggestions.replaceChildren(...[...new Set(entries.map(entry => entry.value))].map(code => new Option(code, code)));
        };
        update();
        select.addEventListener("change", () => {
          url.hidden = url.disabled = select.value !== "url";
          url.required = !url.disabled;
          finder.hidden = select.value !== "find";
          if (!finder.hidden) term.focus();
          if (!url.disabled) url.focus();
        });
        term.addEventListener("keydown", event => {
          if (event.key !== "Enter" || event.isComposing) return;
          event.preventDefault();
          find.click();
        });
        term.addEventListener("input", () => matches.replaceChildren());
        find.onclick = () => {
          const keyword = term.value.trim();
          if (!keyword) return term.focus();
          const endpoint = new URL("https://search.dcinside.com/autocomplete");
          endpoint.searchParams.set("callback", "dcui");
          endpoint.searchParams.set("k", encodeURIComponent(keyword));
          find.disabled = true;
          matches.textContent = "검색 중…";
          const failed = () => {
            find.disabled = false;
            if (term.value.trim() === keyword) matches.textContent = "갤러리를 불러오지 못했습니다.";
          };
          const show = response => {
            find.disabled = false;
            if (term.value.trim() !== keyword) return;
            const data = response.responseText?.trim().match(/^dcui\(([\s\S]*)\);?$/);
            if (response.status !== 200 || !data) return failed();
            try {
              matches.replaceChildren();
              for (const item of Object.values(JSON.parse(data[1]).gallery || {})) {
                if (!item?.ko_name || !URL.canParse(item.link)) continue;
                const link = new URL(item.link);
                if (link.origin !== "https://gall.dcinside.com" || !PAGE_RE.test(link.pathname)
                  || !link.searchParams.has("id")) continue;
                const type = {mini: " 미니", mgallery: " 마이너", person: " 인물"}[link.pathname.split("/")[1]] || "";
                const name = item.ko_name + type;
                const gallery = galleryFromUrl(link.href, name);
                if (!gallery) continue;
                const row = document.createElement("button");
                row.type = "button";
                row.textContent = row.title = name + " (" + gallery.galleryId + ")";
                row.onclick = () => {
                  chosen = gallery;
                  update();
                  select.value = galleryKey(gallery);
                  select.dispatchEvent(new Event("change"));
                  input.focus();
                };
                matches.append(row);
              }
              if (!matches.childElementCount) matches.textContent = "검색 결과가 없습니다.";
            } catch {
              failed();
            }
          };
          try {
            GM_xmlhttpRequest({ method: "GET", url: endpoint.href, anonymous: true, timeout: 10000,
              onload: show, onerror: failed, ontimeout: failed, onabort: failed });
          } catch {
            failed();
          }
        };
        url.addEventListener("input", () => url.setCustomValidity(""));
        form.addEventListener("submit", event => {
          event.preventDefault();
          const value = input.value.trim();
          if (!value) return;
          if (select.value === "find") return find.click();
          const gallery = select.value === "url" ? galleryFromUrl(url.value.trim()) : galleries.get(select.value);
          if (!gallery) {
            url.setCustomValidity("디시인사이드 갤러리 주소를 입력하세요.");
            url.reportValidity();
            return;
          }
          const isIp = /^(?:\d{1,3}\.){1,3}\d{1,3}$/.test(value)
            || (value.includes(":") && /^[\da-f:]+$/i.test(value));
          open({ kind: isIp ? "ip" : "uid", value, name: value }, true, gallery);
        });
        return update;
      };
      let updateSidebar;
      const renderHistory = () => {
        const list = historyButton?.closest(".dcui-search-history-card")?.querySelector(".dcui-history-list");
        if (!list) return;
        list.replaceChildren();
        const entries = readIndex();
        updateSidebar?.();
        list.hidden = !entries.length;
        for (const entry of entries) {
          const item = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "dcui-history-entry";
          const title = document.createElement("strong");
          title.textContent = identityLabel(entry.name, entry.value);
          const detail = document.createElement("small");
          detail.textContent = `${entry.kind === "ip" ? "IP" : "식별코드"} · ${entry.lastPage || 0}페이지 · ${entry.count || 0}건`;
          const gallery = document.createElement("span");
          gallery.className = "dcui-history-gallery";
          gallery.textContent = entry.galleryName || entry.galleryId;
          if (entry.archived) detail.textContent = entry.kind === "ip" ? "IP" : "식별코드";
          button.append(title, gallery, detail);
          button.title = `${title.textContent} · ${gallery.textContent}`;
          button.addEventListener("click", () => {
            const form = list.previousElementSibling;
            form.querySelector("input").value = entry.value;
            {
              const select = form.querySelector("select");
              select.value = galleryKey(entry);
              select.dispatchEvent(new Event("change"));
            }
            if (entry.archived) form.querySelector("input").focus();
            else open({ kind: entry.kind, value: entry.value, name: entry.name || entry.value }, false, entry);
          });
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "dcui-history-delete";
          remove.textContent = "×";
          remove.setAttribute("aria-label", `${entry.name || entry.value} 검색 기록 삭제`);
          remove.addEventListener("click", () => {
            GM_deleteValue(entry.key);
            GM_setValue(historyIndexKey, readIndex().filter((stored) => stored.key !== entry.key));
            syncHistoryCard();
          });
          item.append(button, remove);
          list.appendChild(item);
        }
      };
      const open = (identity, refreshRequested = false, gallery = current) => {
        const { path: galleryPath, galleryId } = gallery;
        const listUrl = new URL(galleryPath, location.origin);
        listUrl.searchParams.set("id", galleryId);
        const key = searchKey(identity, gallery);
        close();
        const running = runningSearches.get(key);
        if (running) {
          active = running;
          document.body.appendChild(running.root);
          running.root.querySelector(".dcui-identifier-close").focus();
          return;
        }
        const saved = readSearch(key);
        const root = document.createElement("div");
        root.id = "dcui-identifier-search";
        root.innerHTML = `<section class="dcui-identifier-panel" role="dialog" aria-modal="true" aria-labelledby="dcui-identifier-title">
          <div class="dcui-identifier-head"><div class="dcui-identifier-heading"><h2 id="dcui-identifier-title">식별코드 검색</h2><span class="dcui-identifier-target"></span></div><button type="button" class="dcui-identifier-close" aria-label="닫기">×</button></div>
          ${searchForm}
          <div class="dcui-identifier-filter"><input type="search" aria-label="찾은 글 제목 검색" placeholder="찾은 글 제목 검색" autocomplete="off">
            <div class="dcui-identifier-sort"><button type="button" class="dcui-identifier-sort-trigger"
              aria-label="검색 결과 정렬: 최신순" aria-haspopup="menu" aria-expanded="false" aria-controls="dcui-identifier-sort-menu">최신순</button>
              <div id="dcui-identifier-sort-menu" class="dcui-identifier-sort-menu" role="menu" aria-label="검색 결과 정렬" hidden>
                <button type="button" role="menuitemradio" aria-checked="true" data-sort="newest">최신순</button>
                <button type="button" role="menuitemradio" aria-checked="false" data-sort="oldest">오래된순</button>
                <button type="button" role="menuitemradio" aria-checked="false" data-sort="views">조회순</button>
                <button type="button" role="menuitemradio" aria-checked="false" data-sort="recommendations">추천순</button>
                <button type="button" role="menuitemradio" aria-checked="false" data-sort="replies">댓글순</button>
              </div></div></div>
          <ol class="dcui-identifier-results"></ol><div class="dcui-identifier-empty">검색 중…</div>
          <div class="dcui-identifier-foot"><span class="dcui-identifier-status" role="status">0 / 200페이지</span>
            <strong class="dcui-identifier-count">0건</strong></div>
          <div class="dcui-identifier-actions"><button type="button" class="dcui-identifier-refresh" hidden>새 글 확인</button>
            <button type="button" class="dcui-identifier-more" hidden>더 검색하기</button>
            <button type="button" class="dcui-identifier-stop" hidden>중단</button></div>
          <div class="dcui-identifier-progress" aria-hidden="true"><span></span></div>
        </section>`;
        root.querySelector("#dcui-identifier-title").textContent = identity.kind === "ip" ? "IP 검색" : "식별코드 검색";
        root.querySelector(".dcui-identifier-target").textContent = identityLabel(identity.name, identity.value);
        bindSearch(root.querySelector(".dcui-author-search-form"), gallery, identity.value);
        const status = root.querySelector(".dcui-identifier-status");
        const results = root.querySelector(".dcui-identifier-results");
        const titleFilter = root.querySelector(".dcui-identifier-filter input");
        const sortControl = root.querySelector(".dcui-identifier-sort");
        const sortTrigger = sortControl.querySelector(".dcui-identifier-sort-trigger");
        const sortMenu = sortControl.querySelector(".dcui-identifier-sort-menu");
        const sortOptions = [...sortMenu.querySelectorAll("[data-sort]")];
        let sortMode = "newest";
        const empty = root.querySelector(".dcui-identifier-empty");
        const count = root.querySelector(".dcui-identifier-count");
        const progress = root.querySelector(".dcui-identifier-progress > span");
        const refreshButton = root.querySelector(".dcui-identifier-refresh");
        const more = root.querySelector(".dcui-identifier-more");
        const stopButton = root.querySelector(".dcui-identifier-stop");
        const session = { root, controller: new AbortController(), nextPage: saved?.nextPage || 1,
          found: new Set(), posts: [], exhausted: saved?.exhausted === true, running: false,
          newestPostNo: Number(saved?.newestPostNo) || 0,
          refreshState: saved?.refreshState?.page >= 1 ? saved.refreshState : null };
        active = session;
        const dateValue = (post) => {
          const match = String(post.date || "").match(/(\d{4})[.-](\d{1,2})[.-](\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
          return match ? Number(match.slice(1, 7).map((part, index) =>
            String(part || 0).padStart(index === 0 ? 4 : 2, "0")).join("")) : 0;
        };
        const countValue = (value) => {
          const match = String(value || "").trim().replace(/,/g, "").match(/^([\d.]+)\s*(억|만|천)?$/);
          return match ? (Number(match[1]) || 0) * ({ 억: 1e8, 만: 1e4, 천: 1e3 }[match[2]] || 1) : 0;
        };
        const sortPosts = () => {
          session.posts.sort((a, b) => Number(b.no) - Number(a.no));
          const byNo = new Map(session.posts.map((post) => [post.no, post]));
          const mode = sortMode;
          const sorted = [...results.children].sort((left, right) => {
            const a = byNo.get(left.dataset.no);
            const b = byNo.get(right.dataset.no);
            if (mode === "newest" || mode === "oldest") {
              const aDate = dateValue(a);
              const bDate = dateValue(b);
              if (aDate && bDate && aDate !== bDate) {
                return mode === "oldest" ? aDate - bDate : bDate - aDate;
              }
              return mode === "oldest" ? Number(a.no) - Number(b.no) : Number(b.no) - Number(a.no);
            }
            const metric = mode === "views" ? "views" : mode === "replies" ? "replies" : "recommendations";
            const value = (post) => metric === "replies"
              ? countValue(post.replies) + countValue(post.voiceReplies) : countValue(post[metric]);
            return value(b) - value(a) || Number(b.no) - Number(a.no);
          });
          const fragment = document.createDocumentFragment();
          for (const item of sorted) fragment.appendChild(item);
          results.replaceChildren(fragment);
        };
        const closeSortMenu = () => {
          sortMenu.hidden = true;
          sortTrigger.setAttribute("aria-expanded", "false");
        };
        const openSortMenu = () => {
          sortMenu.hidden = false;
          sortTrigger.setAttribute("aria-expanded", "true");
        };
        sortTrigger.addEventListener("click", () => {
          if (sortMenu.hidden) openSortMenu();
          else closeSortMenu();
        });
        sortMenu.addEventListener("click", (event) => {
          const option = event.target.closest("[data-sort]");
          if (!option || !sortMenu.contains(option)) return;
          sortMode = option.dataset.sort;
          sortTrigger.textContent = option.textContent;
          sortTrigger.setAttribute("aria-label", `검색 결과 정렬: ${option.textContent}`);
          for (const item of sortOptions) item.setAttribute("aria-checked", String(item === option));
          sortPosts();
          closeSortMenu();
          sortTrigger.focus();
        });
        sortTrigger.addEventListener("keydown", (event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          openSortMenu();
          sortOptions.find((item) => item.dataset.sort === sortMode).focus();
        });
        sortMenu.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            closeSortMenu();
            sortTrigger.focus();
          } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            const index = sortOptions.indexOf(document.activeElement);
            const next = event.key === "Home" ? 0 : event.key === "End" ? sortOptions.length - 1
              : (index + (event.key === "ArrowDown" ? 1 : -1) + sortOptions.length) % sortOptions.length;
            sortOptions[next].focus();
          }
        });
        sortControl.addEventListener("focusout", (event) => {
          if (!sortControl.contains(event.relatedTarget)) closeSortMenu();
        });
        root.addEventListener("pointerdown", (event) => {
          if (!sortControl.contains(event.target)) closeSortMenu();
        });
        const applyTitleFilter = () => {
          const query = titleFilter.value.trim().toLocaleLowerCase();
          let shown = 0;
          for (const item of results.children) {
            const matches = !query || item.querySelector("a")?.textContent.toLocaleLowerCase().includes(query);
            item.hidden = !matches;
            if (matches) shown++;
          }
          count.textContent = query ? `${shown} / ${session.found.size}건` : `${session.found.size}건`;
          if (query) {
            empty.hidden = shown > 0;
            if (!shown) empty.textContent = "제목 검색 결과 없음";
          } else {
            empty.hidden = session.found.size > 0;
            if (!session.found.size) empty.textContent = session.running ? "검색 중…" : "검색 결과 없음";
          }
        };
        titleFilter.addEventListener("input", applyTitleFilter);
        const addPost = (post) => {
          if (!post || typeof post.no !== "string" || !/^\d+$/.test(post.no)
            || typeof post.href !== "string") return;
          if (identity.kind === "uid" && post.name && (!identity.name || identity.name === identity.value)) {
            identity.name = post.name;
            root.querySelector(".dcui-identifier-target").textContent = identityLabel(identity.name, identity.value);
          }
          let href;
          try { href = new URL(post.href, listUrl); } catch { return; }
          if (href.origin !== listUrl.origin || href.searchParams.get("id") !== galleryId
            || !href.pathname.includes("/board/view")) return;
          const icons = Array.isArray(post.icons) ? post.icons.filter((icon) => /^icon_[a-z0-9_]+$/.test(icon)) : [];
          if (post.concept && !icons.some((icon) => icon.startsWith("icon_recom"))) icons.unshift("icon_recomtxt");
          const normalized = { no: post.no, href: href.href, title: post.title || `게시글 ${post.no}`,
            date: post.date || "", name: post.name || "", icons,
            views: post.views || "0", recommendations: post.recommendations || "0",
            replies: Number(post.replies) || 0, voiceReplies: Number(post.voiceReplies) || 0,
            concept: post.concept === true };
          const existingIndex = session.posts.findIndex((entry) => entry.no === post.no);
          if (existingIndex < 0) {
            session.found.add(post.no);
            session.posts.push(normalized);
          } else {
            session.posts[existingIndex] = normalized;
          }
          const item = [...results.children].find((entry) => entry.dataset.no === post.no)
            || document.createElement("li");
          item.dataset.no = post.no;
          item.replaceChildren();
          const main = document.createElement("div");
          main.className = "dcui-identifier-main gall_tit";
          const link = document.createElement("a");
          link.href = href.href;
          for (const icon of icons) {
            const marker = document.createElement("em");
            marker.className = `icon_img ${icon}${icon.startsWith("icon_recom") ? " dcui-identifier-concept" : ""}`;
            if (icon.startsWith("icon_recom")) marker.setAttribute("aria-label", "념글");
            link.appendChild(marker);
          }
          link.appendChild(document.createTextNode(post.title || `게시글 ${post.no}`));
          main.appendChild(link);
          if (normalized.replies > 0 || normalized.voiceReplies > 0) {
            const replies = document.createElement("span");
            replies.className = "dcui-identifier-replies";
            replies.textContent = `[${normalized.replies}${normalized.voiceReplies ? `/${normalized.voiceReplies}` : ""}]`;
            replies.setAttribute("aria-label",
              `댓글 ${normalized.replies}개${normalized.voiceReplies ? `, 보이스리플 ${normalized.voiceReplies}개` : ""}`);
            main.appendChild(replies);
          }
          const meta = document.createElement("div");
          meta.className = "dcui-identifier-meta";
          if (post.name) {
            const name = document.createElement("small");
            name.textContent = post.name;
            meta.appendChild(name);
          }
          const date = document.createElement("small");
          date.textContent = post.date || "";
          meta.appendChild(date);
          const stats = document.createElement("span");
          stats.className = "dcui-identifier-stats";
          stats.textContent = `조회 ${normalized.views} · 추천 ${normalized.recommendations}`;
          meta.appendChild(stats);
          item.append(main, meta);
          if (!item.isConnected) results.appendChild(item);
          applyTitleFilter();
        };
        for (const post of saved?.posts || []) addPost(post);
        sortPosts();
        if (saved) {
          refreshButton.hidden = false;
          const lastPage = session.nextPage - 1;
          const limit = Math.ceil(Math.max(1, lastPage) / 200) * 200;
          status.textContent = session.refreshState
            ? `새 글 확인 ${session.refreshState.page - 1}페이지까지 · 계속 확인 필요`
            : session.exhausted || lastPage === limit
              ? `${lastPage}페이지 확인 완료` : `${lastPage} / ${limit}페이지`;
          progress.style.width = `${lastPage ? ((lastPage - 1) % 200 + 1) / 2 : 0}%`;
          if (!session.found.size && !titleFilter.value.trim()) empty.textContent = "검색 결과 없음";
          more.textContent = lastPage === limit ? "더 검색하기" : "이어서 검색";
          more.hidden = session.exhausted || Boolean(session.refreshState);
          if (session.refreshState) refreshButton.textContent = "계속 확인";
        }
        const fetchBatch = (pages, runSignal) => AutomatedRequestCoordinator.run(async (signal) => {
          if (session.controller.signal.aborted || runSignal.aborted)
            throw new DOMException("검색이 중단되었습니다.", "AbortError");
          const request = new AbortController();
          const abort = () => request.abort();
          signal.addEventListener("abort", abort, { once: true });
          session.controller.signal.addEventListener("abort", abort, { once: true });
          runSignal.addEventListener("abort", abort, { once: true });
          const requests = pages.map(async (page) => {
            const url = new URL(listUrl.pathname, listUrl.origin);
            url.searchParams.set("id", galleryId);
            url.searchParams.set("list_num", "100");
            url.searchParams.set("page", String(page));
            const response = await fetch(url.href, { credentials: "same-origin", signal: request.signal });
            if (!response.ok) throw new Error(`목록 응답 ${response.status}`);
            const html = AutomatedRequestCoordinator.requireNonEmpty(await response.text());
            return { page, url, html };
          });
          try {
            return await Promise.all(requests);
          } catch (error) {
            request.abort();
            await Promise.allSettled(requests);
            throw error;
          } finally {
            signal.removeEventListener("abort", abort);
            session.controller.signal.removeEventListener("abort", abort);
            runSignal.removeEventListener("abort", abort);
          }
        }, { automatedGapMs: 200, navigationGapMs: 0 });
        const parsePost = (row, url) => {
          const writer = row.querySelector(".gall_writer.ub-writer");
          if (identity.kind === "uid"
            ? writer?.dataset.uid?.trim() !== identity.value
            : writer?.dataset.uid?.trim() || writer?.dataset.ip?.trim() !== identity.value) return null;
          const no = row.dataset.no;
          const titleLink = row.querySelector(".gall_tit a[href*='/board/view']");
          if (!no || !titleLink) return null;
          const postUrl = new URL(titleLink.getAttribute("href"), url);
          if (postUrl.origin !== listUrl.origin || postUrl.searchParams.get("id") !== galleryId) return null;
          const replyParts = row.querySelector(".gall_tit .reply_num")?.textContent.match(/\[?(\d+)(?:\/(\d+))?/);
          const replies = Number(replyParts?.[1]) || 0;
          const voiceReplies = Number(replyParts?.[2]) || 0;
          const concept = row.dataset.type?.startsWith("icon_recom")
            || Boolean(row.querySelector(".gall_tit .icon_img[class*='icon_recom']"));
          const icons = [...titleLink.querySelectorAll(".icon_img")]
            .flatMap((icon) => [...icon.classList].filter((name) => /^icon_[a-z0-9_]+$/.test(name) && name !== "icon_img"));
          if (!icons.length && /^icon_[a-z0-9_]+$/.test(row.dataset.type || "")) icons.push(row.dataset.type);
          return { no, href: postUrl.href, title: titleLink.textContent.trim(),
            name: writer?.dataset.nick?.trim() || "",
            date: row.querySelector(".gall_date")?.getAttribute("title") || "", replies, voiceReplies,
            concept, icons,
            views: row.querySelector(".gall_count")?.textContent.trim() || "0",
            recommendations: row.querySelector(".gall_recommend")?.textContent.trim() || "0" };
        };
        const persist = () => {
          try { saveSearch(identity, session, gallery, key); } catch (error) {
            console.warn("[DC UI] 작성자 검색 기록 저장 실패:", error);
          }
        };
        const ordinaryPostNumbers = (rows) => rows
          .filter((row) => !row.dataset.type?.startsWith("icon_notice"))
          .map((row) => Number(row.dataset.no))
          .filter((no) => Number.isSafeInteger(no) && no > 0);
        const refresh = async () => {
          if (session.running || session.controller.signal.aborted) return;
          AutomatedRequestCoordinator.resetLifecycle();
          session.running = true;
          runningSearches.set(key, session);
          const runController = new AbortController();
          session.runController = runController;
          stopButton.hidden = false;
          stopButton.disabled = false;
          refreshButton.disabled = true;
          more.hidden = true;
          const savedPostNo = session.posts.reduce((max, post) => Math.max(max, Number(post.no) || 0), 0);
          const state = session.refreshState || { page: 1,
            boundaryNo: session.newestPostNo || savedPostNo, newestNo: 0 };
          session.refreshState = state;
          const limit = state.boundaryNo ? Infinity : state.page + 199;
          let failed = false;
          let completed = false;
          let checked = state.page - 1;
          try {
            for (let page = state.page; page <= limit; page += 5) {
              if (session.controller.signal.aborted) return;
              if (runController.signal.aborted) throw new DOMException("검색이 중단되었습니다.", "AbortError");
              const pages = Array.from({ length: Math.min(5, limit + 1 - page) }, (_, index) => page + index);
              status.textContent = `새 글 확인 ${pages[0]}–${pages.at(-1)}페이지`;
              const batch = await fetchBatch(pages, runController.signal);
              if (session.controller.signal.aborted) return;
              if (runController.signal.aborted) throw new DOMException("검색이 중단되었습니다.", "AbortError");
              let overlap = false;
              let reachedEnd = false;
              for (const { page: batchPage, url, html } of batch) {
                const doc = new DOMParser().parseFromString(html, "text/html");
                if (!doc.querySelector(".gall_listwrap")) throw new Error("갤러리 목록을 확인할 수 없습니다.");
                const rows = [...doc.querySelectorAll("tr.ub-content[data-no]")];
                if (!rows.length) { reachedEnd = true; break; }
                const postNumbers = ordinaryPostNumbers(rows);
                if (batchPage === 1 && postNumbers.length) state.newestNo = Math.max(...postNumbers);
                if (state.boundaryNo && postNumbers.some((no) => no <= state.boundaryNo)) overlap = true;
                for (const row of rows) {
                  const post = parsePost(row, url);
                  if (!post) continue;
                  addPost(post);
                }
                checked = batchPage;
              }
              state.page = checked + 1;
              sortPosts();
              persist();
              if (overlap || reachedEnd) {
                completed = true;
                session.newestPostNo = state.newestNo || session.newestPostNo;
                session.refreshState = null;
                persist();
                break;
              }
              if (page + 5 <= limit) await AutomatedRequestCoordinator.wait(200, runController.signal);
            }
          } catch (error) {
            if (session.controller.signal.aborted) return;
            failed = true;
            status.textContent = runController.signal.aborted ? `새 글 확인 중단 · ${checked}페이지 확인`
              : error instanceof EmptyAutomatedResponseError ? "빈 응답 · 검색 중단"
                : `검색 중단 · ${error.name === "AbortError" ? "요청 취소" : error.message}`;
          } finally {
            session.running = false;
            if (runningSearches.get(key) === session) runningSearches.delete(key);
            if (session.runController === runController) session.runController = null;
            if (active === session) {
              stopButton.hidden = true;
              refreshButton.disabled = false;
              more.hidden = session.exhausted || Boolean(session.refreshState);
              refreshButton.textContent = session.refreshState ? "계속 확인" : "새 글 확인";
              if (!failed) status.textContent = completed
                ? `새 글 확인 완료 · ${checked}페이지 확인`
                : `새 글 확인 ${checked}페이지까지 · 계속 확인 필요`;
              if (!session.found.size && !titleFilter.value.trim()) empty.textContent = "검색 결과 없음";
            }
          }
        };
        const scan = async () => {
          if (session.running || session.exhausted || session.controller.signal.aborted) return;
          AutomatedRequestCoordinator.resetLifecycle();
          session.running = true;
          runningSearches.set(key, session);
          const runController = new AbortController();
          session.runController = runController;
          stopButton.hidden = false;
          stopButton.disabled = false;
          more.hidden = true;
          const limit = Math.ceil(session.nextPage / 200) * 200;
          let failed = false;
          let reachedEnd = false;
          try {
            while (session.nextPage <= limit) {
              if (session.controller.signal.aborted) return;
              if (runController.signal.aborted) throw new DOMException("검색이 중단되었습니다.", "AbortError");
              const pages = Array.from({ length: Math.min(5, limit + 1 - session.nextPage) },
                (_, index) => session.nextPage + index);
              status.textContent = `${pages[0]}–${pages.at(-1)} / ${limit}페이지`;
              const batch = await fetchBatch(pages, runController.signal);
              if (session.controller.signal.aborted) return;
              if (runController.signal.aborted) throw new DOMException("검색이 중단되었습니다.", "AbortError");
              for (const { page, url, html } of batch) {
                const doc = new DOMParser().parseFromString(html, "text/html");
                const rows = [...doc.querySelectorAll("tr.ub-content[data-no]")];
                if (!doc.querySelector(".gall_listwrap")) throw new Error("갤러리 목록을 확인할 수 없습니다.");
                if (!rows.length) {
                  status.textContent = `${page - 1}페이지 확인 완료`;
                  reachedEnd = true;
                  session.exhausted = true;
                  break;
                }
                if (page === 1) {
                  const postNumbers = ordinaryPostNumbers(rows);
                  if (postNumbers.length) session.newestPostNo = Math.max(...postNumbers);
                }
                for (const row of rows) {
                  const post = parsePost(row, url);
                  if (post && !session.found.has(post.no)) addPost(post);
                }
                session.nextPage = page + 1;
                status.textContent = `${page} / ${limit}페이지`;
                progress.style.width = `${((page - 1) % 200 + 1) / 2}%`;
              }
              sortPosts();
              persist();
              if (reachedEnd) break;
              if (session.nextPage <= limit) await AutomatedRequestCoordinator.wait(200, runController.signal);
            }
          } catch (error) {
            if (session.controller.signal.aborted) return;
            failed = true;
            status.textContent = runController.signal.aborted
              ? `${session.nextPage - 1}페이지에서 중단`
              : error instanceof EmptyAutomatedResponseError ? "빈 응답 · 검색 중단"
                : `검색 중단 · ${error.name === "AbortError" ? "요청 취소" : error.message}`;
            if (!session.found.size && !titleFilter.value.trim())
              empty.textContent = runController.signal.aborted ? "검색 결과 없음" : "검색 중단";
          } finally {
            session.running = false;
            if (runningSearches.get(key) === session) runningSearches.delete(key);
            if (session.runController === runController) session.runController = null;
            if (active === session) {
              stopButton.hidden = true;
              if (runController.signal.aborted) {
                more.hidden = false;
                more.textContent = "이어서 검색";
              } else if (!failed && session.nextPage > limit) {
                status.textContent = `${limit}페이지 확인 완료`;
                more.hidden = false;
                more.textContent = "더 검색하기";
              }
              if (!session.found.size && !titleFilter.value.trim()) empty.textContent = "검색 결과 없음";
            }
          }
        };
        more.addEventListener("click", () => { void scan(); });
        refreshButton.addEventListener("click", () => { void refresh(); });
        stopButton.addEventListener("click", () => {
          if (!session.running || !session.runController) return;
          stopButton.disabled = true;
          session.runController.abort();
        });
        root.querySelector(".dcui-identifier-close").addEventListener("click", close);
        root.addEventListener("click", (event) => { if (event.target === root) close(); });
        document.body.appendChild(root);
        root.querySelector(".dcui-identifier-close").focus();
        if (!saved) void scan();
        else if (refreshRequested) void refresh();
      };
      let selectedIdentity = null;
      const decorateMenu = () => {
        if (!selectedIdentity) return;
        for (const menu of document.querySelectorAll(".user_data_list")) {
          const original = [...menu.children].find((item) =>
            item.querySelector(":scope > a")?.textContent.trim() === "작성글 검색");
          if (!original) continue;
          let item = menu.querySelector(":scope > .dcui-identifier-menu-item");
          if (!item) {
            item = document.createElement("li");
            item.className = "bg_grey dcui-identifier-menu-item";
            const link = document.createElement("a");
            link.href = "javascript:;";
            link.textContent = "식별코드 검색";
            const icon = document.createElement("em");
            icon.className = "sp_img icon_go";
            link.appendChild(icon);
            item.appendChild(link);
            link.addEventListener("click", (event) => {
              event.preventDefault();
              event.stopPropagation();
              const { searchKind: kind, searchValue: value, searchName: name } = item.dataset;
              if (!kind || !value) return;
              const popup = menu.closest(".user_data_lyr, .user_data");
              if (popup) popup.style.display = "none";
              open({ kind, value, name }, true);
            });
          }
          item.dataset.searchKind = selectedIdentity.kind;
          item.dataset.searchValue = selectedIdentity.value;
          item.dataset.searchName = selectedIdentity.name;
          item.querySelector(":scope > a").firstChild.textContent = selectedIdentity.kind === "ip" ? "IP 검색" : "식별코드 검색";
          if (original.nextElementSibling !== item) original.after(item);
        }
      };
      const menuObserver = new MutationObserver(decorateMenu);
      menuObserver.observe(document.body, { childList: true, subtree: true });
      const sidebar = document.getElementById("dcui-sidebar");
      if (sidebar && !sidebar.querySelector(".dcui-search-history-card")) {
        const card = document.createElement("section");
        card.className = "dcui-side-card dcui-search-history-card";
        card.innerHTML = `<div class="dcui-side-title"><strong>작성자 검색</strong>
          <button type="button" class="dcui-gallery-settings-toggle dcui-search-history-toggle" aria-controls="dcui-search-history-body">보이기</button></div>
          <div class="dcui-search-history-body" id="dcui-search-history-body">
            ${searchForm}
            <ul class="dcui-history-list"></ul></div>`;
        (sidebar.querySelector(".dcui-gallery-settings") || sidebar.querySelector(".dcui-hotkeys"))?.after(card);
        historyButton = card.querySelector(".dcui-search-history-toggle");
        const body = card.querySelector(".dcui-search-history-body");
        const syncVisibility = (collapsed) => {
          card.classList.toggle("dcui-search-history-collapsed", collapsed);
          body.hidden = collapsed;
          historyButton.textContent = collapsed ? "보이기" : "숨기기";
          historyButton.setAttribute("aria-expanded", String(!collapsed));
        };
        syncVisibility(true);
        historyButton.addEventListener("click", () => {
          const collapsed = !card.classList.contains("dcui-search-history-collapsed");
          if (!collapsed) syncHistoryCard();
          syncVisibility(collapsed);
        });
        updateSidebar = bindSearch(card.querySelector(".dcui-author-search-form"), current);
        document.addEventListener("dcui:favorites-updated", updateSidebar);
        if (typeof GM_addValueChangeListener === "function")
          GM_addValueChangeListener(historyIndexKey, (_key, _old, _next, remote) => { if (remote) syncHistoryCard(); });
        syncHistoryCard();
      }
      document.addEventListener("click", (event) => {
        const writer = event.target.closest?.(".ub-writer[data-uid], .ub-writer[data-ip]");
        const uid = writer?.dataset.uid?.trim();
        const ip = writer?.dataset.ip?.trim();
        if ((!uid && !ip) || !document.documentElement.classList.contains("dcui-enabled")) return;
        const name = writer.dataset.nick?.trim() || writer.querySelector(".nickname")?.textContent.trim() || "";
        selectedIdentity = uid ? { kind: "uid", value: uid, name } : { kind: "ip", value: ip, name };
        if (event.target.closest(".dcui-user-identifier")) {
          event.preventDefault();
          event.stopPropagation();
          (writer.querySelector(".nickname em") || writer.querySelector(".nickname"))?.click();
        }
        window.setTimeout(decorateMenu, 0);
      }, true);
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && active) close();
        if ((event.key === "Enter" || event.key === " ")
          && event.target.matches?.(".dcui-user-identifier")) {
          event.preventDefault();
          event.target.click();
        }
      });
    },
  });

  function syncAuthorPostFilters() {
    for (const { id, key, value = true } of AUTHOR_POST_FILTERS) {
      document.documentElement.classList.toggle(id, effectiveSetting(key) === value);
    }
  }

  function mountAuthorPostFilters() {
    syncAuthorPostFilters();
    if (document.getElementById('dcui-author-post-filter-style')) return;
    const style = document.createElement('style');
    style.id = 'dcui-author-post-filter-style';
    style.textContent = AUTHOR_POST_FILTERS.map(({ id, selector }) =>
      `html.dcui-enabled.${id} table.gall_list tr.ub-content:has(> ${selector}) { display:none !important; }`
    ).join("\n");
    document.head.append(style);
  }

  function recapBackground(accountId) {
    if (!accountId || !/^[\w-]+$/.test(accountId) || window !== window.top ||
        typeof GM_openInTab !== 'function' || typeof GM_addValueChangeListener !== 'function') return null;
    const home = 'https://gallog.dcinside.com/' + accountId;
    const key = 'dcui:gallog-recap:job:' + accountId + ':2026';
    const stopKey = key + ':stop';
    const current = () => GM_getValue(key,null);
    const active = job => job && ['starting','calendar','collecting'].includes(job.phase);
    const live = job => active(job) && Date.now()-job.at < 120000;
    const worker = location.origin === 'https://gallog.dcinside.com' && location.hash.match(/^#dcui-worker-([a-f0-9-]+)$/)?.[1];
    const listeners = new Set();
    let expiry;
    function receive(job) {
      clearTimeout(expiry);
      if (active(job) && !live(job)) job = {...job,phase:'paused'};
      if (live(job) || job?.phase === 'done' && Date.now()-job.at < 60000) {
        const ttl = job.phase === 'done' ? 60000 : 120000;
        expiry = setTimeout(()=>receive(current()),Math.max(50,job.at+ttl-Date.now()+10));
      }
      for (const listener of listeners) listener(job);
    }
    function write(job) {
      GM_setValue(key,job);
      receive(job);
    }
    function watch(listener) {
      listeners.add(listener);
      receive(current());
      return ()=>listeners.delete(listener);
    }
    function start(retry,refreshCalendar=false) {
      const old = current();
      if (live(old)) return receive(old);
      if (!retry && (active(old) || old?.phase === 'paused' || GM_getValue('dcui:gallog-recap:empty',false))) return;
      if (retry && old?.phase !== 'done' && old?.refreshCalendar && !old.kind) refreshCalendar = true;
      const id = crypto.randomUUID();
      const job = {id,phase:'starting',at:Date.now(),retry,refreshCalendar,percent:retry && !refreshCalendar ? old?.percent ?? 0 : 0};
      write(job);
      try {
        const tab = GM_openInTab(home+'#dcui-worker-'+id,{active:false,insert:true,setParent:false});
        if (!tab) throw Error('리캡 탭을 열 수 없습니다.');
        tab.onclose = ()=>setTimeout(()=>{
          const value = current();
          if (value?.id===id && active(value)) write({...value,phase:'paused',at:Date.now()});
        },300);
      } catch (error) {
        write({...job,phase:'paused'});
        console.warn('DC UI 리캡',error);
      }
    }
    function stop() {
      const job = current();
      if (!live(job)) return;
      GM_setValue(stopKey,job.id);
      if (job.phase==='starting') write({...job,phase:'paused',at:Date.now()});
    }
    if (!worker) {
      GM_addValueChangeListener(key,(_key,_before,job,remote)=>{if(remote) receive(job)});
      window.addEventListener('pageshow',event=>{if(event.persisted) receive(current())});
    }
    async function run(collect) {
      const job = current();
      if (!worker) return;
      if (GM_getValue(stopKey,'')===worker) {
        window.close();
        return;
      }
      if (job?.id!==worker || job.phase!=='starting' || !live(job)) return;
      history.replaceState(history.state,'',location.pathname);
      let finished = false;
      let leaving = false;
      const cancel = new AbortController();
      const finish = complete=>{
        if (finished) return;
        finished = true;
        const value = current();
        if (value?.id===worker) write({...value,phase:complete?'done':'paused',percent:complete?100:value.percent,at:Date.now()});
      };
      const publish = update=>{
        if (finished || cancel.signal.aborted) return;
        const value = current();
        if (value?.id!==worker || GM_getValue(stopKey,'')===worker) return cancel.abort();
        write({...value,...update,at:Date.now()});
      };
      GM_addValueChangeListener(stopKey,(_key,_old,id)=>{if(id===worker) cancel.abort()});
      GM_addValueChangeListener(key,(_key,_old,next)=>{if(next?.id!==worker) cancel.abort()});
      window.addEventListener('pagehide',()=>{leaving=true;cancel.abort();finish(false)},{once:true});
      try {
        await navigator.locks.request('dcui-recap-worker:'+accountId,{ifAvailable:true},async lock=>{
          if (!lock || current()?.id!==worker || current()?.phase!=='starting') return;
          publish({phase:'starting'});
          if (cancel.signal.aborted) return;
          const ok = await collect(job.retry,publish,cancel.signal,job.refreshCalendar);
          finish(ok && !cancel.signal.aborted);
        });
      } finally {
        finish(false);
        await new Promise(resolve=>setTimeout(resolve,200));
        if (!leaving) window.close();
      }
    }
    return {home,worker,watch,start,stop,live,run,dismissedKey:key+':dismissed'};
  }

  function mountRecapProgress(background, openResult) {
    if (!background || background.worker || document.getElementById('dcui-recap-progress')) return;
    let host, panel, visibleId, hiddenId, time;
    function hide() {
      host?.remove();
      host = null;
      visibleId = null;
    }
    GM_addValueChangeListener(background.dismissedKey,(_key,_old,id)=>{
      if (id && id === visibleId) hide();
    });
    const minimizedKey = 'dcui:gallog-recap:minimized';
    function create() {
      time = new Intl.DateTimeFormat('ko-KR',{hour:'numeric',minute:'2-digit'});
      host = document.createElement('div');
      host.id = 'dcui-recap-progress';
      panel = host.attachShadow({mode:'closed'});
      panel.innerHTML = `<style>
        :host{all:initial;position:fixed;right:18px;bottom:18px;z-index:11001;color-scheme:light dark}
        *{box-sizing:border-box} [hidden]{display:none!important}
        section{width:min(274px,calc(100vw - 36px));padding:12px 14px;background:#fff;color:#202b50;border:1px solid #3b4890;border-radius:6px;box-shadow:0 3px 14px #1113;font:13px/1.5 "Malgun Gothic",sans-serif}
        header,footer{display:flex;align-items:center;gap:8px}
        strong,small{flex:1} b{font-variant-numeric:tabular-nums;color:#354aba}small{font-size:12px;color:#505972}
        progress{display:block;width:100%;height:9px;margin:8px 0;accent-color:#3b4890}
        button{cursor:pointer;font:inherit;color:inherit;background:none;border:0;padding:0 3px}
        footer button{background:#3b4890;color:white;border-radius:3px;padding:3px 9px}
        footer{margin-top:7px}section.compact{width:auto;padding:7px 11px}section.compact footer,section.compact progress{display:none}
        section.dark{background:#202020;border-color:#606577;color:#eee}section.dark b{color:#aabfff}section.dark small{color:#ccc}
      </style><section aria-label="디시 리캡"><header><strong></strong><b></b><button type="button" class="fold"></button><button type="button" class="dismiss" aria-label="닫기">×</button></header>
      <progress max="100" aria-label="집계 진행률"></progress><footer><small></small><button type="button" class="action"></button></footer></section>`;
      document.body.append(host);
    }
    background.watch(function render(job){
      const running = background.live(job);
      const done = job?.phase==='done';
      if (!job || (done && Date.now()-job.at>=60000) ||
          (!running && (hiddenId===job.id || GM_getValue(background.dismissedKey,null)===job.id))) return hide();
      visibleId = job.id;
      if (!host) create();
      const q = selector=>panel.querySelector(selector);
      const box=q('section'),fold=q('.fold'),action=q('.action'),dismiss=q('.dismiss');
      box.classList.toggle('dark',!!document.getElementById('css-darkmode'));
      const compact = running && GM_getValue(minimizedKey,false);
      box.classList.toggle('compact',!!compact);
      host.toggleAttribute('data-compact',!!compact);
      fold.hidden=!running;
      fold.textContent=compact?'＋':'−';
      fold.setAttribute('aria-label',compact?'펼치기':'최소화');
      fold.onclick=()=>{GM_setValue(minimizedKey,!compact);render(job)};
      dismiss.hidden=!!running;
      dismiss.onclick=()=>{
        hiddenId = job.id;
        hide();
        GM_setValue(background.dismissedKey,job.id);
      };
      q('strong').textContent=running?'디시 리캡 집계 중':done?'디시 리캡 완료':'디시 리캡 중단';
      const calendar=job.phase==='calendar'||job.phase==='starting';
      q('b').textContent=calendar?'':job.percent+'%';
      const bar=q('progress');
      bar.hidden=!running;
      if(calendar)bar.removeAttribute('value');else bar.value=job.percent;
      q('small').textContent=calendar?(job.month?job.month+'월 달력 갱신 중':'리캡 준비 중'):
        done?'갤러리별 집계 완료':!job.kind?'활동 달력':(job.kind==='comments'?'댓글':'게시글')+(job.page?' '+job.page+'페이지':'')+
        (running && job.eta?' · '+time.format(job.eta)+' 예정':'');
      action.textContent=running?'중단':done?'리캡 열기':'다시 시작';
      action.onclick=()=>{
        if (running) background.stop();
        else if (!done) background.start(true);
        else {
          dismiss.click();
          if (openResult) openResult();
          else GM_openInTab(background.home+'#dcui-result',{active:true,insert:true});
        }
      };
    });
  }

  function mountGallogRecap() {
    const match = location.pathname.match(/^\/([a-zA-Z0-9_-]+)\/?$/);
    if (window !== window.top || GM_getValue(THEME_ENABLED_KEY, true) === false) return;
    if (!match || new URLSearchParams(location.search).has('date')) {
      if (document.getElementById('btn_gallog_conf')) {
        mountRecapProgress(recapBackground(location.pathname.split('/')[1]));
      }
      return;
    }
    const accountId = match[1];

    const grassStyle = `
    :host{display:block;min-width:0;color:#252852;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","맑은 고딕",Arial,굴림,Gulim,sans-serif;font-size:13px;line-height:1.35}
    *{box-sizing:border-box}[hidden]{display:none!important}
    section{min-width:0;margin:0 0 12px;padding:6px 8px;border:1px solid #d9dceb;border-radius:5px;background:#fff}
    header{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px}
    .summary{margin-inline-end:auto;font-variant-numeric:tabular-nums}button{padding:3px 8px;background:#3b4890;color:#fff;border:1px solid #3b4890;border-radius:4px;font:inherit;cursor:pointer}
    .recap-actions{display:flex;gap:4px}.image-save{padding-inline:5px;background:#fff;color:#3b4890}
    button:disabled{opacity:.6;cursor:default}
    .chart{min-width:0;margin-top:3px}
    table{table-layout:fixed;width:100%;border-collapse:separate;border-spacing:1px;font:inherit}
    .weekday{width:20px}
    th{overflow:hidden;font-weight:400;text-align:left;white-space:nowrap;padding:0}td{padding:0;line-height:0}
    th[scope="row"]{overflow:visible;line-height:1.25}
    th[scope="colgroup"]{position:relative;height:var(--recap-month-height,1.3em);overflow:visible;line-height:1.25}
    .month-label{position:absolute;top:0;left:0;width:max-content}
    .day,.legend i{display:block;border-radius:2px;aspect-ratio:1;background:#edf0f6}
    .day{width:100%;max-width:10px}
    .day:hover,.day:focus-visible{outline:1px solid #3b4890;outline-offset:1px}
    [data-level="1"]{background:#c2cbf1!important}[data-level="2"]{background:#8b9dda!important}
    [data-level="3"]{background:#5468b5!important}[data-level="4"]{background:#303d7f!important}
    .legend{display:flex;align-items:center;gap:3px}
    .legend i{width:9px}.message{margin:4px 0 0}
    .recap-dialog{width:min(700px,calc(100vw - 16px));max-width:none;max-height:92vh;margin:auto;padding:0;border:0;border-radius:6px;background:#fcfaf4;color:#142347;font:inherit;box-shadow:0 14px 60px #151b4240;overflow:auto;overscroll-behavior:contain}
    .recap-dialog::backdrop{background:#161a36a8}
    .recap-tools{position:sticky;top:0;z-index:2;display:flex;justify-content:end;align-items:center;gap:6px;padding:3px 6px;background:#142347}
    .poster-save{height:26px;border-color:#a6c4ff;background:#2547d8;color:white}
    .save-error{margin-right:auto;color:white}
    .recap-close{width:26px;height:26px;padding:0;line-height:1;background:#2547d8;color:white;border:1px solid #a6c4ff;border-radius:50%;font:700 18px Arial,sans-serif}
    .recap-dialog[aria-busy=true] .recap-tools::before{content:'';align-self:center;width:12px;height:12px;margin-right:9px;border:2px solid #94a9ed;border-top-color:white;border-radius:50%;animation:recap-spin .8s linear infinite}
    @keyframes recap-spin{to{transform:rotate(360deg)}}
    .recap-empty{padding:22px;min-height:125px}.recap-empty p{margin:0}
    .recap-poster{width:100%;position:relative;aspect-ratio:1080/1675;container-type:inline-size;isolation:isolate;background:#fcfaf4;color:#142347;font-family:"Noto Sans CJK KR","Malgun Gothic",sans-serif;font-weight:700}
    .recap-poster .print{position:absolute;display:block;line-height:1;white-space:pre;margin:0}
    .recap-art{position:absolute;display:block}
    .recap-poster .latin{font-family:Lato,Arial,sans-serif;font-weight:900}
    .recap-counts{position:absolute;display:flex;flex-direction:column;align-items:start;gap:.8cqw;width:59%}
    .recap-poster .recap-counts .print{position:static;line-height:1.1}
    .recap-owner{position:absolute;display:flex;align-items:center;gap:1.1cqw;width:58%;white-space:nowrap;line-height:1}
    .recap-avatar{display:grid;place-items:center;overflow:hidden;border-radius:50%;flex:0 0 5.2cqw;height:5.2cqw;background:#dbe6ff;color:#2547d8;font-size:2.6cqw}
    .recap-avatar canvas{display:block;width:100%;height:100%}
    .recap-nick,.recap-code{overflow:hidden;text-overflow:ellipsis}
    .recap-nick{min-width:0;font-size:3cqw;color:white}.recap-code{flex:0 0 auto;max-width:55%;font-size:2.35cqw;color:#dbe6ff}
    .recap-poster a.print{color:inherit;text-decoration:none}.recap-poster a.print:hover,.recap-poster a.print:focus-visible{text-decoration:underline}
    .recap-hit{position:absolute;padding:0;background:transparent;border:0;border-radius:2px}
    .recap-hit:hover,.recap-hit:focus-visible,.recap-hit[aria-pressed=true]{outline:2px solid #435ab6;outline-offset:-2px}
    .recap-detail{position:absolute;z-index:1;left:50%;transform:translate(-50%,-100%);padding:4px 8px;max-width:98%;width:max-content;background:white;color:#142347;border:1px solid #435ab6;border-radius:4px;font-size:13px;text-align:center;pointer-events:none}

    .recap-galleries{margin:0;padding:12px clamp(12px,4.8cqi,32px) 24px;border:0;border-radius:0;background:#fcfaf4;color:#142347}
    .recap-galleries header{gap:6px 10px;margin-bottom:12px}
    .recap-galleries h3{font-size:clamp(16px,3.4cqi,24px);margin:0}
    .recap-galleries h3{margin-inline-end:auto}
    .gallery-axis{display:flex;justify-content:space-between;margin:0 0 8px calc(2ch + 8px);padding-bottom:3px;border-bottom:1px solid #ccd4e9;color:#485371;font-variant-numeric:tabular-nums}
    .gallery-axis span{position:relative;text-align:center;width:0;display:flex;justify-content:center;white-space:nowrap;font-size:clamp(10px,2cqi,13px)}
    .gallery-axis span:first-child{justify-content:start}
    .gallery-axis span:last-child{justify-content:end}
    .gallery-axis span::after{content:'';position:absolute;bottom:-6px;width:1px;height:5px;background:#ccd4e9}
    .gallery-ranks{display:grid;gap:10px;list-style:none;padding:0;margin:0}
    .gallery-ranks li{display:grid;grid-template-columns:2ch minmax(0,1fr) max-content;gap:3px 8px;align-items:baseline;font-variant-numeric:tabular-nums}
    .gallery-ranks a{color:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
    .gallery-bar{grid-column:2/-1;height:5px;background:#e2e7f5;border-radius:4px;overflow:hidden}
    .gallery-bar i{display:block;height:100%;background:#a4b9f4}
    .gallery-ranks li:first-child i{background:#2547d8}
    .gallery-more,.gallery-stop,.gallery-modes button[aria-pressed="false"]{background:transparent;color:#3b4890}
    .gallery-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;margin-bottom:12px}
    .gallery-modes{display:flex;flex-wrap:wrap;gap:4px}
    .gallery-meter{display:flex;flex:1 1 154px;align-items:center;gap:8px;color:#2547d8;font-weight:700;font-variant-numeric:tabular-nums}
    .gallery-meter progress{flex:1;min-width:0;height:8px;border:0;border-radius:4px;overflow:hidden;accent-color:#2547d8}
    .gallery-meter progress::-webkit-progress-bar{background:#e2e7f5}
    .gallery-meter progress::-webkit-progress-value{background:#2547d8;border-radius:4px}
    .gallery-meter span{min-width:4ch;text-align:right}
    .gallery-more{margin-top:12px}
    .gallery-message,.gallery-progress{margin:8px 0 0}
    .gallery-progress,.gallery-calendar-status{color:#485371}
    `;

    const DAY_MS = 86_400_000;
    const koreaDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    });
    const number = new Intl.NumberFormat('ko-KR');
    const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
    const monthLabelObservers = new WeakMap();

    function recapRange(annual = false) {
      const parts = Object.fromEntries(koreaDate.formatToParts(new Date()).map(({type, value}) => [type, value]));
      const today = `${parts.year}-${parts.month}-${parts.day}`;
      const end = annual ? Math.min(Date.parse(today),Date.UTC(2026,11,31)) : Date.parse(today);
      const start = annual ? Date.UTC(2026,0,1) : end - 364 * DAY_MS;
      const months = new Map();
      for (let time = start; time <= end; time += DAY_MS) {
        const day = isoDay(time);
        months.set(day.slice(0, 7), day);
      }
      return { today:isoDay(end), start, end, months };
    }

    const makeGrassNode = (tag, text = '') => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };

    function positionMonthLabels(table) {
      const labels = [...table.querySelectorAll('.month-label')];
      const right = table.getBoundingClientRect().right;
      const rows = [];
      for (const label of labels) {
        const tile = table.querySelector(`.day[data-date="${label.dataset.monthDate}"]`);
        const day = tile.getBoundingClientRect();
        const {width, height} = label.getBoundingClientRect();
        const left = day.left + width <= right ? day.left : day.right - width;
        const end = left + width;
        let row = rows.findIndex(boxes => boxes.every(box => end + 2 <= box.left || box.right + 2 <= left));
        if (row < 0) {
          row = rows.length;
          rows.push([]);
        }
        rows[row].push({left, right:end});
        label.style.left = `${left - label.parentElement.getBoundingClientRect().left}px`;
        label.style.top = `${row * height}px`;
      }
      table.style.setProperty('--recap-month-height', `${rows.length * 1.3}em`);
    }

    function periodData(range, stored) {
      const dates = new Map();
      const firstDay = isoDay(range.start);
      for (const entry of stored.values()) {
        for (const day of entry.daily) {
          if (day.date >= firstDay && day.date <= range.today) dates.set(day.date, day);
        }
      }
      let posts = 0;
      let comments = 0;
      const totals = new Set();
      for (const day of dates.values()) {
        posts += day.posts;
        comments += day.comments;
        if (day.total > 0) totals.add(day.total);
      }
      const complete = [...range.months].every(([month, through]) => stored.get(month)?.through >= through);
      return {dates, posts, comments, complete, totals};
    }

    function grassLevels(totals) {
      const counts = [...totals].sort((a, b) => a - b);
      return new Map(counts.map((count, index) => [
        count, counts.length === 1 ? 4 : 1 + Math.round(3 * index / (counts.length - 1)),
      ]));
    }

    function renderGrass(target, summary, range, stored) {
      const firstDay = isoDay(range.start);
      const {dates, posts, comments, complete, totals} = periodData(range, stored);
      const levels = grassLevels(totals);
      summary.textContent = complete ? `최근 1년간 글 ${number.format(posts)} / 댓글 ${number.format(comments)}` : '최근 1년';

      const firstSunday = range.start - new Date(range.start).getUTCDay() * DAY_MS;
      const weeks = Math.floor((range.end - firstSunday) / DAY_MS / 7) + 1;
      const table = makeGrassNode('table');
      table.setAttribute('aria-label', '일별 활동 잔디');
      const columns = makeGrassNode('colgroup');
      const weekdayColumn = makeGrassNode('col');
      weekdayColumn.className = 'weekday';
      const weekColumns = makeGrassNode('col');
      weekColumns.span = weeks;
      columns.append(weekdayColumn, weekColumns);
      table.append(columns);
      const header = table.createTHead().insertRow();
      header.insertCell();
      const monthStarts = new Map([[0, [firstDay]]]);
      for (let time = range.start + DAY_MS; time <= range.end; time += DAY_MS) {
        const day = new Date(time);
        if (day.getUTCDate() !== 1) continue;
        const week = Math.floor((time - firstSunday) / DAY_MS / 7);
        const months = monthStarts.get(week) ?? [];
        months.push(isoDay(time));
        monthStarts.set(week, months);
      }
      const labels = [...monthStarts];
      for (const [index, [week, months]] of labels.entries()) {
        const cell = makeGrassNode('th');
        cell.scope = 'colgroup';
        cell.colSpan = (labels[index + 1]?.[0] ?? weeks) - week;
        for (const date of months) {
          const label = makeGrassNode('span', `${Number(date.slice(5, 7))}월`);
          label.className = 'month-label';
          label.dataset.monthDate = date;
          cell.append(label);
        }
        header.append(cell);
      }
      const body = table.createTBody();
      for (const [weekday, name] of ['일', '월', '화', '수', '목', '금', '토'].entries()) {
        const row = body.insertRow();
        const heading = makeGrassNode('th', weekday % 2 ? name : '');
        heading.scope = 'row';
        heading.setAttribute('aria-label', `${name}요일`);
        row.append(heading);
        for (let week = 0; week < weeks; week++) {
          const cell = row.insertCell();
          const time = firstSunday + (week * 7 + weekday) * DAY_MS;
          if (time < range.start || time > range.end) continue;
          const date = isoDay(time);
          const day = dates.get(date);
          const known = stored.get(date.slice(0, 7))?.through >= date;
          const [, month, dayOfMonth] = date.split('-').map(Number);
          const dayLabel = `${month}월 ${dayOfMonth}일`;
          const tile = makeGrassNode('a');
          tile.className = 'day';
          tile.dataset.date = date;
          tile.dataset.level = levels.get(day?.total) ?? 0;
          tile.href = `/${accountId}?date=${date.replaceAll('-', '')}`;
          if (known) {
            tile.title = `${dayLabel} 글 ${number.format(day?.posts ?? 0)} / 댓글 ${number.format(day?.comments ?? 0)}`;
          }
          tile.setAttribute('aria-label', tile.title || dayLabel);
          cell.append(tile);
        }
      }
      target.replaceChildren(table);
      monthLabelObservers.get(target)?.disconnect();
      positionMonthLabels(table);
      const observer = new ResizeObserver(() => positionMonthLabels(table));
      observer.observe(table);
      monthLabelObservers.set(target, observer);
    }

    const background = recapBackground(accountId);
    const recapLock = 'dc-recap-network';
    const recapClock = () => performance.timeOrigin + performance.now();
    const recapEmptyKey = 'dcui:gallog-recap:empty';
    const galleryResultKey = `dcui:gallog-recap:galleries:v1:${accountId}:2026`;
    const galleryCommentResultKey = galleryResultKey.replace(':galleries:',':gallery-comments:');
    const recapPendingKey = galleryResultKey + ':pending';
    const galleryModes = {total:'합계',posts:'글',comments:'댓글'};
    const galleryFamilies = {G:'main', E:'mgallery', N:'mini', P:'person'};
    class EmptyRecapResponse extends Error {}

    function galleryPageUrl(id) {
      if (typeof id !== 'string') return null;
      const [family, code] = id.split(':');
      if (!Object.values(galleryFamilies).includes(family) || !/^[\w-]+$/.test(code)) return null;
      return `https://gall.dcinside.com${family === 'main' ? '' : '/' + family}/board/lists/?id=${encodeURIComponent(code)}`;
    }

    function parseGalleryActivity(html, url, listUrl, kind) {
      const doc = new DOMParser().parseFromString(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
        .replace(/<\/?(?:img|iframe|link|video|audio|source|embed|object)\b[^>]*>/gi, ''), 'text/html');
      const scope = doc.querySelector(kind === 'posts' ? '.gallog_cont.postings' : '.gallog_cont.comments');
      const owner = doc.querySelector(`.gallog_menu .${kind === 'posts' ? 'posting' : 'comment'} a[href]`);
      const totalText = scope?.querySelector('.choice_sect button.on .num')?.textContent.trim() ?? '';
      if (!scope || !owner || new URL(owner.getAttribute('href'), url).href.replace(/\/$/,'') !== listUrl.href || !/^\([\d,]+\)$/.test(totalText)) {
        throw Error('활동 목록을 확인할 수 없습니다.');
      }
      const total = Number(totalText.replace(/\D/g,''));
      const page = Number(url.searchParams.get('p') || 1);
      const paging = scope.querySelector('.bottom_paging_box');
      if (!paging || Number(paging.querySelector('em')?.textContent.trim() || page) !== page || !Number.isSafeInteger(total)) {
        throw Error('활동 페이지를 확인할 수 없습니다.');
      }
      const links = new Map();
      let last;
      for (const link of paging.querySelectorAll('a[href]')) {
        if (link.getAttribute('href') === '#') continue;
        const target = new URL(link.getAttribute('href'), url);
        const number = Number(target.searchParams.getAll('p').at(-1));
        if (target.origin !== listUrl.origin || target.pathname.replace(/\/$/,'') !== listUrl.pathname
          || [...target.searchParams.keys()].some(key => key !== 'p') || !Number.isSafeInteger(number) || number < 1) {
          throw Error('활동 페이지 주소가 올바르지 않습니다.');
        }
        target.searchParams.set('p',number);
        links.set(number,target);
        if (link.classList.contains('page_end')) last = target;
      }
      const records = [...scope.querySelectorAll('.cont_listbox > li[data-no]')].map(row => {
        const anchor = row.querySelector('.gall_linkbox a.link[href]');
        const href = anchor && new URL(anchor.getAttribute('href'),url);
        const family = href?.pathname.match(/^\/(mgallery|mini|person)\/board\/view\/?$/)?.[1]
          ?? (href?.pathname.match(/^\/board\/view\/?$/) ? 'main' : '');
        const id = `${family}:${href?.searchParams.get('id') ?? ''}`;
        const date = row.querySelector('.date')?.textContent.trim().match(/^\d{4}\.\d{2}\.\d{2}(?:\s|$)/)?.[0].trim().replaceAll('.','-');
        const time = Date.parse(date);
        if (href?.origin !== 'https://gall.dcinside.com' || !galleryPageUrl(id) || !/^\d+$/.test(href.searchParams.get('no') ?? '')
          || !row.dataset.no || !Number.isFinite(time) || isoDay(time) !== date) throw Error('활동 정보를 확인할 수 없습니다.');
        return {key:row.dataset.no,id,date,name:row.querySelector('.gall_name')?.textContent.trim() || id.split(':')[1]};
      });
      if (total && !records.length) throw Error('활동 목록을 확인할 수 없습니다.');
      const next = links.get(page+1);
      if (!next && (paging.querySelector('.page_next,.page_end') || [...links.keys()].some(number => number > page))) {
        throw Error('다음 활동 페이지를 확인할 수 없습니다.');
      }
      return {total,page,records,next,previous:links.get(page-1),last};
    }

    function parseGalleryTotals(html, total) {
      const data = JSON.parse(html);
      if (data.result !== 'success' || !Array.isArray(data.use_galls)) throw Error('갤러리 합계를 확인할 수 없습니다.');
      const galleries = new Map();
      for (const item of data.use_galls) {
        const rawCode = String(item.name ?? '');
        const code = item.type === 'N' ? rawCode.replace(/^mi\$/,'') : rawCode;
        const id = `${galleryFamilies[item.type]}:${code}`;
        const posts = Number(item.count);
        if (!/^\d+$/.test(String(item.count)) || !Number.isSafeInteger(posts) || !galleryPageUrl(id) || galleries.has(id)) {
          throw Error('갤러리별 게시글 수를 확인할 수 없습니다.');
        }
        galleries.set(id,{id,name:String(item.ko_name || code),posts});
      }
      if ([...galleries.values()].reduce((sum,row)=>sum+row.posts,0) !== total) return null;
      return galleries;
    }

    function recapDates(activity,kind) {
      return [...activity.dates].filter(([,day])=>day[kind]).sort().map(([date,day])=>[date,day[kind]]);
    }

    function validGalleryRows(stored,kind) {
      return Array.isArray(stored?.rows) && stored.rows.every(row=>galleryPageUrl(row.id) && typeof row.name === 'string'
        && Number.isSafeInteger(row[kind]) && row[kind]>0)
        && stored.rows.reduce((sum,row)=>sum+row[kind],0) === stored[kind];
    }

    function recapSnapshot(raw) {
      try {
        const [start,,dates,reverse,first,last,totals] = JSON.parse(raw);
        const [,total,records] = JSON.parse(first);
        return {start,dates:dates.filter(([,n])=>n).sort(),reverse:Boolean(reverse),first,last,totals,total,head:records[0]};
      } catch { return null; }
    }

    async function collectRecapGalleries(period, activity, kind, signal, progress, report) {
      if (!activity.complete) throw Error('연간 달력을 먼저 갱신해 주세요.');
      const count = activity[kind];
      if (!count) return {rows:[]};
      const isPosts = kind === 'posts';
      const listUrl = new URL(`/${accountId}/${isPosts ? 'posting' : 'comment'}`,location.origin);
      const key = isPosts ? galleryResultKey : galleryCommentResultKey;
      const checkpointKey = key + ':checkpoint';
      const checkpoint = GM_getValue(checkpointKey,null);
      const prior = recapSnapshot(checkpoint?.snapshot);
      const byDate = recapDates(activity,kind);
      const start = isoDay(period.start), end = activity.period.today;
      const readPage = async url => {
        progress.page = Number(url.searchParams.get('p') || 1);
        return parseGalleryActivity(await fetchRecapText(url,signal),url,listUrl,kind);
      };
      const first = await readPage(listUrl);
      const outside = first.total - count;
      if (outside < 0) {
        Object.assign(progress,{calendarCount:count,listCount:first.total});
        throw Error('달력과 목록의 활동 수가 다릅니다.');
      }
      const beginsInYear = first.records.every(({date})=>date >= start && date <= end);
      const latestInYear = first.records[0]?.date <= end;
      const identity = row=>[row.key,row.id,row.date];
      const head = latestInYear ? identity(first.records[0]) : null;
      let baseline;
      const finish = galleries=>{
        const rows = [...galleries.values()].filter(row=>row[kind]>0).sort((a,b)=>b[kind]-a[kind] || a.id.localeCompare(b.id));
        if (rows.reduce((sum,row)=>sum+row[kind],0) !== count) throw Error('연간 갤러리 합계가 달력과 다릅니다.');
        return {rows,head:baseline?.head ?? head,total:baseline?.total ?? first.total};
      };
      async function additions(old,frozen=false) {
        const latest = old.dates.at(-1)?.[0];
        if ((!head && !frozen) || !latest || latest < start || latest > end) return;
        const delta = new Map(byDate);
        let extra = count;
        for (const [date,n] of old.dates) {
          const difference = (delta.get(date) ?? 0)-n;
          if (difference < 0 || (difference && (date !== latest || !old.head))) return;
          delta.set(date,difference);
          extra -= n;
        }
        if (frozen) extra = first.total-old.total;
        if (extra <= 0 || (old.total != null && old.total+extra !== first.total)
            || [...delta].some(([date,n])=>n && date < latest)) return;
        const added = new Map();
        let page = first, previous = frozen ? isoDay(period.end) : end;
        while (page.total === first.total) {
          for (const row of page.records) {
            if (added.size === extra) {
              if ((!frozen && row.date !== latest) || added.has(row.key) ||
                  (old.head && JSON.stringify(identity(row)) !== JSON.stringify(old.head))) return;
              return added;
            }
            if (added.has(row.key) || row.date > previous || (frozen ? row.date < latest : !delta.get(row.date))) return;
            previous = row.date;
            if (!frozen) delta.set(row.date,delta.get(row.date)-1);
            added.set(row.key,row);
          }
          if (!page.next) return;
          const left = (frozen ? 0 : extra-added.size)+(old===prior ? checkpoint.remaining : 0);
          report(kind,Math.min(count-1,count-left),{page:page.page,remainingPages:Math.ceil((left+1)/20)});
          page = await readPage(page.next);
        }
      }
      function merge(rows,added) {
        const map = new Map(rows.map(row=>[row.id,{...row}]));
        for (const row of added.values()) {
          const gallery = map.get(row.id) ?? {id:row.id,name:row.name,[kind]:0};
          gallery[kind]++;
          map.set(row.id,gallery);
        }
        return map;
      }
      const stored = GM_getValue(key,null);
      if (!checkpoint && validGalleryRows(stored,kind) && stored[kind]>0 && stored[kind]<count) {
        let dates;
        try { dates = JSON.parse(stored.byDate); } catch {}
        if (Array.isArray(dates) && dates.every(pair=>Array.isArray(pair) && Number.isSafeInteger(pair[1]) && pair[1]>0)
            && dates.reduce((sum,[,n])=>sum+n,0)===stored[kind]) {
          const added = await additions({...stored,dates});
          if (added) return finish(merge(stored.rows,added));
        }
      }
      const forwardCost = Math.ceil(count/20)-1;
      const keepForward = prior && !prior.reverse && JSON.stringify(prior.dates) === JSON.stringify(byDate);
      const preferReverse = !keepForward && isPosts && latestInYear && outside > 0 && first.last && 2+Math.ceil(outside/20) < forwardCost;
      const preferTotals = !keepForward && isPosts && !outside && beginsInYear && forwardCost > 0;
      const totals = preferReverse || preferTotals ? parseGalleryTotals(await fetchRecapText(
        new URL(`/${accountId}/ajax/config_ajax/load_config`,location.origin),signal,
        {method:'POST',headers:{'X-Requested-With':'XMLHttpRequest'},body:new URLSearchParams({ci_t:recapCsrf()})}),first.total) : null;
      const reverse = Boolean(preferReverse && totals);
      let galleries = totals ?? new Map();
      if (!preferTotals || !totals) {
        const pageSignature = page => JSON.stringify([page.page,page.total,page.records.map(identity)]);
        const snapshot = JSON.stringify([start,end,byDate,reverse,pageSignature(first),
          first.last?.href,[...galleries].map(([id,row])=>[id,row.posts]).sort()]);
        let expected = new Map(byDate);
        let seen = new Set();
        const target = reverse ? outside : count;
        let remaining = target;
        const notify = () => report(kind,Math.min(count-1,count*(target-remaining)/target),{
          page:progress.page, remainingPages:Math.ceil(remaining/20)
        });
        let priorDate;
        let requests = 1;
        let href = reverse ? first.last : listUrl;
        let current, skip = 0;
        const same = prior?.start === start && prior.reverse === reverse &&
          prior.first === pageSignature(first) && prior.last === (first.last?.href ?? null) &&
          JSON.stringify(prior.dates) === JSON.stringify(byDate) &&
          JSON.stringify(prior.totals) === JSON.stringify([...galleries].map(([id,row])=>[id,row.posts]).sort());
        if (same) {
          const previousHref = new URL(checkpoint.href);
          const previous = previousHref.href === listUrl.href ? first : await readPage(previousHref);
          const next = reverse ? previous.previous : previous.next;
          if (next && pageSignature(previous) === checkpoint.page) {
            baseline = checkpoint.baseline;
            expected = new Map(checkpoint.expected);
            seen = new Set(checkpoint.seen);
            galleries = new Map(checkpoint.galleries);
            ({remaining,priorDate,requests} = checkpoint);
            href = next;
            notify();
            current = await readPage(href);
            if (current.page !== previous.page + (reverse ? -1 : 1)) throw Error('활동 페이지 순서가 달라졌습니다.');
            requests++;
          }
        }
        if (!same && !reverse && prior?.start === start && !prior.reverse && prior.total < first.total) {
          const frozen = JSON.stringify(prior.dates) === JSON.stringify(byDate);
          const added = await additions(prior,frozen);
          if (added && !checkpoint.seen.some(key=>added.has(key))) {
            const [number,,tail] = JSON.parse(checkpoint.page);
            let url = new URL(checkpoint.href);
            let offset = -added.size;
            while (url) {
              const page = url.href === listUrl.href ? first : await readPage(url);
              if (page.total !== first.total || page.page < number) break;
              const index = Math.max(0,-offset);
              const slice = page.records.slice(index,index+tail.length-Math.max(0,offset));
              if (slice.some((row,i)=>JSON.stringify(identity(row))!==JSON.stringify(tail[Math.max(0,offset)+i]))) break;
              offset += page.records.length;
              if (offset >= tail.length) {
                expected = new Map(checkpoint.expected);
                seen = new Set([...added.keys(),...checkpoint.seen]);
                galleries = frozen ? new Map(checkpoint.galleries) : merge(checkpoint.galleries.map(([,row])=>row),added);
                if (frozen) baseline = checkpoint.baseline ?? {head:prior.head,total:prior.total};
                ({remaining,priorDate} = checkpoint);
                requests = page.page;
                current = page;
                skip = page.records.length-(offset-tail.length);
                href = url;
                notify();
                break;
              }
              url = page.next;
              if (url) report(kind,count-checkpoint.remaining,{page:page.page,remainingPages:Math.ceil((tail.length-offset+checkpoint.remaining)/20)});
            }
          }
        }
        if (!current) {
          current = reverse ? await readPage(href) : first;
          if (reverse && current.next) throw Error('마지막 활동 페이지를 확인할 수 없습니다.');
        }
        let boundary = false;
        while (true) {
          if (current.total !== first.total) throw Error('전체 활동 수가 달라졌습니다.');
          const records = reverse ? [...current.records].reverse() : current.records.slice(skip);
          skip = 0;
          for (const row of records) {
            if (seen.has(row.key) || (priorDate && (reverse ? row.date < priorDate : row.date > priorDate))) throw Error('활동 순서가 달라졌습니다.');
            seen.add(row.key);
            priorDate = row.date;
            if (reverse ? row.date >= start : row.date < start) { boundary = true; break; }
            if (!reverse && row.date > end) continue;
            const gallery = galleries.get(row.id);
            if (!remaining || (reverse ? !gallery?.[kind] : !expected.get(row.date))) {
              const calendarCount = activity.dates.get(row.date)?.[kind] ?? 0;
              if (reverse) Object.assign(progress,{date:row.date,outsideCount:outside,listCount:outside-remaining+1});
              else Object.assign(progress,{date:row.date,calendarCount,listCount:calendarCount-(expected.get(row.date) ?? 0)+1});
              throw Error('달력과 목록의 활동 수가 다릅니다.');
            }
            if (reverse) {
              gallery[kind]--;
            } else {
              expected.set(row.date,expected.get(row.date)-1);
              galleries.set(row.id,{id:row.id,name:gallery?.name ?? row.name,[kind]:(gallery?.[kind] ?? 0)+1});
            }
            remaining--;
          }
          const next = reverse ? current.previous : current.next;
          if (boundary || !next) break;
          if (seen.size >= first.total) throw Error('전체 활동 수와 페이지가 일치하지 않습니다.');
          signal.throwIfAborted();
          if ((isPosts && requests <= 5) || requests === 1 || requests % 5 === 0) {
            GM_setValue(checkpointKey,{snapshot,baseline,href:href.href,page:pageSignature(current),expected:[...expected],
              seen:[...seen],galleries:[...galleries],remaining,priorDate,requests});
          }
          notify();
          const nextPage = await readPage(next);
          if (nextPage.page !== current.page + (reverse ? -1 : 1)) throw Error('활동 페이지 순서가 달라졌습니다.');
          current = nextPage;
          href = next;
          requests++;
        }
        if (remaining || (reverse && !boundary)) {
          if (!reverse) {
            const [date,missing] = [...expected].find(([,n])=>n>0) ?? [];
            if (date) {
              const calendarCount = activity.dates.get(date)[kind];
              Object.assign(progress,{date,calendarCount,listCount:calendarCount-missing});
            }
          }
          throw Error('연간 활동 수를 확인할 수 없습니다.');
        }
      }
      return finish(galleries);
    }

    function galleryLabels(rows) {
      const types = {main:'일반',mgallery:'마이너',mini:'미니',person:'인물'};
      const suffixes = {
        main:/\s*갤러리$/, mgallery:/\s*(?:ⓜ|(?:마이너\s*)?갤러리)$/,
        mini:/\s*(?:미니\s*)?갤러리$/, person:/\s*(?:인물\s*)?갤러리$/,
      };
      const counts = new Map();
      const labels = rows.map(row=>{
        const type = row.id.split(':')[0];
        const label = row.name.trim().replace(suffixes[type],'') || row.name;
        counts.set(label,(counts.get(label) ?? 0)+1);
        return {...row,label};
      });
      for (const row of labels) {
        if (counts.get(row.label)>1) row.label += ' · ' + types[row.id.split(':')[0]];
      }
      return labels;
    }

    function galleryCountText(count, total) {
      const share = Math.round(100*count/total);
      const percent = share===0 ? '<1' : share===100 && count<total ? '>99' : share;
      return `${number.format(count)}개 · ${percent}%`;
    }

    function galleryScale(max) {
      const step = max <= 500 ? 100 : max <= 2500 ? 500 : Math.max(1000,Math.ceil(max/5000)*1000);
      const intervals = Math.ceil(max/step);
      return {end:intervals*step,ticks:Array.from({length:intervals+1},(_,index)=>index*step)};
    }

    function createGalleryCard(dialog, period, initialActivity, publish) {
      const card = makeGrassNode('section');
      card.className = 'recap-galleries';
      card.innerHTML = '<header><h3>많이 쓴 갤러리</h3><button type="button" class="gallery-stop" hidden>중단</button><button type="button" class="gallery-restart" hidden>다시 시작</button></header><div class="gallery-toolbar"><div class="gallery-modes" role="group" aria-label="갤러리 순위 기준"></div><div class="gallery-meter" hidden><progress max="100" value="0" aria-label="갤러리 집계 진행률"></progress><span aria-hidden="true">0%</span></div></div><p class="gallery-progress" role="status" hidden>갤러리 집계 중입니다. 완료될 때까지 새로고침하지 마세요.</p><div class="gallery-axis" aria-hidden="true" hidden></div><ol class="gallery-ranks"></ol><button type="button" class="gallery-more" aria-expanded="false" hidden>전체 보기</button><p class="gallery-message" role="status" hidden></p>';
      const stop = card.querySelector('.gallery-stop');
      const list = card.querySelector('.gallery-ranks');
      const more = card.querySelector('.gallery-more');
      const status = card.querySelector('.gallery-message');
      const progress = card.querySelector('.gallery-progress');
      const meter = card.querySelector('.gallery-meter');
      const bar = meter.querySelector('progress');
      const percent = meter.querySelector('span');
      const counted = {posts:0,comments:0};
      let remoteJob;
      let lastTick;
      function report(kind, amount, detail) {
        counted[kind] = amount;
        const total = activity.posts + activity.comments;
        const value = total ? Math.floor(100*(counted.posts+counted.comments)/total) : 0;
        if (publish && detail) {
          const now = performance.now();
          const gap = lastTick ? Math.max(1300,Math.min(10000,now-lastTick)) : 1300;
          lastTick = now;
          const pages = detail.remainingPages + (kind==='posts' && !results.comments ? Math.ceil(activity.comments/20) : 0);
          publish({phase:'collecting',kind,page:detail.page,percent:value,eta:Date.now()+gap*pages});
        }
        if (bar.value === value) return;
        bar.value = value;
        percent.textContent = value + '%';
      }
      const axis = card.querySelector('.gallery-axis');
      const modeButtons = new Map();
      const resultKeys = {posts:galleryResultKey,comments:galleryCommentResultKey};
      let activity = initialActivity;
      let results = {};
      let mode = 'total';
      let ranks = null;
      const failed = new Set();
      let expanded = false;
      let controller;

      function dateCounts(kind) {
        return JSON.stringify(recapDates(activity,kind));
      }

      function readResult(kind) {
        if (!activity.complete) return null;
        const stored = GM_getValue(resultKeys[kind],null);
        if (validGalleryRows(stored,kind) && stored[kind] === activity[kind] && stored.byDate === dateCounts(kind)) return stored.rows;
        return activity[kind] === 0 ? [] : null;
      }

      function draw() {
        meter.hidden = progress.hidden = !controller && remoteJob?.phase!=='collecting';
        stop.hidden = !controller && !background?.live(remoteJob);
        for (const [kind,button] of modeButtons) button.setAttribute('aria-pressed',String(mode===kind));
        const sources = mode === 'total' ? ['posts','comments'] : [mode];
        ranks = null;
        if (sources.every(kind=>results[kind])) {
          const combined = new Map();
          for (const kind of sources) {
            for (const row of results[kind]) {
              const previous = combined.get(row.id);
              combined.set(row.id,{id:row.id,name:previous?.name ?? row.name,count:(previous?.count ?? 0)+row[kind]});
            }
          }
          ranks = galleryLabels([...combined.values()].sort((a,b)=>b.count-a.count || a.id.localeCompare(b.id)));
        }
        const scale = ranks?.length ? galleryScale(ranks[0].count) : null;
        const total = ranks?.reduce((sum,row)=>sum+row.count,0) ?? 0;
        axis.hidden = !scale;
        axis.replaceChildren(...(scale?.ticks ?? []).map(tick=>makeGrassNode('span',number.format(tick))));
        more.hidden = !ranks || ranks.length<=5;
        more.setAttribute('aria-expanded',String(expanded));
        more.textContent = expanded ? '접기' : '전체 보기';
        const unavailable = sources.some(kind=>failed.has(kind));
        status.hidden = !unavailable && ranks?.length !== 0;
        status.textContent = unavailable ? '갤러리 집계를 불러오지 못했습니다.' : '활동 기록이 없습니다.';
        list.replaceChildren();
        for (const [index,row] of (ranks ?? []).slice(0,expanded ? undefined : 5).entries()) {
          const item = makeGrassNode('li');
          const link = makeGrassNode('a',row.label);
          link.href = galleryPageUrl(row.id);
          link.title = row.label;
          link.target = '_blank';
          link.rel = 'noopener';
          const count = makeGrassNode('span',galleryCountText(row.count,total));
          const bar = makeGrassNode('span');
          bar.className = 'gallery-bar';
          bar.setAttribute('aria-hidden','true');
          const fill = makeGrassNode('i');
          fill.style.width = `${100*row.count/scale.end}%`;
          bar.append(fill);
          item.append(makeGrassNode('span',String(index+1)),link,count,bar);
          list.append(item);
        }
      }

      for (const [kind,label] of Object.entries(galleryModes)) {
        const button = makeGrassNode('button',label);
        button.type = 'button';
        button.addEventListener('click',()=>{
          mode = kind;
          expanded = false;
          draw();
        });
        modeButtons.set(kind,button);
        card.querySelector('.gallery-modes').append(button);
      }
      more.addEventListener('click',()=>{
        expanded = !expanded;
        draw();
      });
      async function runGalleryCollection() {
        if (controller || !document.getElementById('btn_gallog_conf')) return false;
        controller = new AbortController();
        const {signal} = controller;
        for (const [kind,key] of Object.entries(resultKeys)) {
          const checkpoint = GM_getValue(key+':checkpoint',null);
          const prior = recapSnapshot(checkpoint?.snapshot);
          const target = prior?.reverse ? prior.total-activity[kind] : activity[kind];
          const fraction = target && prior && JSON.stringify(prior.dates) === dateCounts(kind)
            ? Math.max(0,(target-checkpoint.remaining)/target) : 0;
          report(kind,results[kind] && !checkpoint ? activity[kind] : activity[kind]*fraction);
        }
        draw();
        try {
          return await navigator.locks.request(recapLock,{signal},async ()=>{
            for (const [kind,key] of Object.entries(resultKeys)) {
              signal.throwIfAborted();
              if (GM_getValue(recapEmptyKey,false)) return;
              const checkpoint = key + ':checkpoint';
              const saved = readResult(kind);
              if (saved && !GM_getValue(checkpoint,null)) {
                results[kind] = saved;
                report(kind,activity[kind]);
                continue;
              }
              const progress = {kind, page:1};
              try {
                const {rows,head,total} = await collectRecapGalleries(period,activity,kind,signal,progress,report);
                signal.throwIfAborted();
                GM_setValue(key,{head,total,through:activity.period.today,byDate:dateCounts(kind),[kind]:activity[kind],rows});
                GM_deleteValue(checkpoint);
                results[kind] = rows;
                report(kind,activity[kind]);
                publish?.({phase:'collecting',kind,percent:bar.value,ready:kind});
                draw();
              } catch (error) {
                if (signal.aborted) throw error;
                failed.add(kind);
                console.warn('DC UI 갤러리 집계',progress,error);
                return false;
              }
            }
            return !signal.aborted;
          });
        } catch (error) {
          if (!signal.aborted) console.warn('DC UI 갤러리 집계',error);
        } finally {
          controller = null;
          draw();
        }
      }
      stop.addEventListener('click',()=>{
        if (controller) controller.abort();
        else background?.stop();
      });
      const lifecycle = new AbortController();
      dialog.addEventListener('close',()=>{
        controller?.abort();
        lifecycle.abort();
      },{once:true});
      window.addEventListener('pagehide',()=>controller?.abort(),{signal:lifecycle.signal});
      for (const kind of Object.keys(resultKeys)) results[kind] = readResult(kind);
      draw();
      dialog.append(card);
      return {
        cancel(){controller?.abort()},
        reflect(job,updated){
          const phaseChanged = remoteJob?.phase !== job.phase;
          remoteJob = job;
          if (updated) {
            activity = updated;
            for (const kind of Object.keys(resultKeys)) results[kind] = readResult(kind);
          }
          bar.value = job.percent;
          percent.textContent = job.percent+'%';
          if (phaseChanged || updated) draw();
        },
        reset(){
          failed.clear();
          counted.posts = counted.comments = 0;
          draw();
        },
        ready:updated=>{
          activity = updated;
          for (const kind of Object.keys(resultKeys)) results[kind] = readResult(kind);
          if (activity.complete && !GM_getValue(recapEmptyKey,false)
              && Object.entries(resultKeys).some(([kind,key])=>!results[kind] || GM_getValue(key+':checkpoint',null))) {
            return runGalleryCollection();
          }
          draw();
          return activity.complete && !GM_getValue(recapEmptyKey,false);
        },
        cached:()=>activity.complete && Object.values(results).every(Boolean),
        top:()=>ranks?.slice(0,5) ?? [],
        total:()=>ranks?.reduce((sum,row)=>sum+row.count,0) ?? 0,
        label:()=>galleryModes[mode],
      };
    }

    function savedRecap(year) {
      const entries = readStored(year.months);
      const through = [...entries.values()].at(-1)?.through;
      const savedYear = GM_getValue(galleryResultKey+':calendar','') === through ||
        [galleryResultKey,galleryCommentResultKey].some(key=>GM_getValue(key,null)?.through === through ||
          GM_getValue(key+':checkpoint',null));
      if (!through || through >= year.today || (!savedYear && through.slice(0,7) !== year.today.slice(0,7))) {
        return {...periodData(year,entries),period:year};
      }
      const months = new Map([...year.months].filter(([month])=>month <= through.slice(0,7)));
      months.set(through.slice(0,7),through);
      const period = {...year,months,end:Date.parse(through),today:through};
      return {...periodData(period,entries),period};
    }

    async function showRecap({retry=false,publish,signal,resultOnly=false,refreshCalendar=false} = {}) {
      const dialog = makeGrassNode('dialog');
      dialog.className = 'recap-dialog';
      dialog.setAttribute('aria-label', '2026년 디시 리캡');
      dialog.innerHTML = `<div class="recap-tools"><span class="save-error" role="status"></span><button type="button" class="recap-refresh">갱신</button><button type="button" class="poster-save" disabled>이미지 저장</button><button type="button" class="recap-close" aria-label="닫기" autofocus>×</button></div><div class="recap-body"></div>`;
      const body = dialog.querySelector('.recap-body');
      const year = recapRange(true);
      let data = savedRecap(year);
      const renew = dialog.querySelector('.recap-refresh');
      renew.hidden = !year.months.size;
      const save = dialog.querySelector('.poster-save');
      const errorMessage = dialog.querySelector('.save-error');
      save.disabled = !year.months.size || !data.complete;
      save.addEventListener('click', async () => {
        save.disabled = true;
        save.setAttribute('aria-busy','true');
        errorMessage.textContent = '';
        try {
          await downloadRecapPoster(body.querySelector('.recap-poster'), year.today.slice(0,4), galleries?.top(),galleries?.total(),galleries?.label());
        } catch (error) {
          errorMessage.textContent = '이미지를 저장하지 못했습니다.';
          console.warn('DC UI 리캡 이미지', error);
        } finally {
          save.disabled = false;
          save.removeAttribute('aria-busy');
        }
      });
      if (!year.months.size) {
        body.className = 'recap-empty';
        body.textContent = '2026년 1월 1일부터 볼 수 있습니다.';
      } else if (data.complete) {
        fillRecap(body, data.period, data);
      } else {
        body.className = 'recap-empty';
      }
      dialog.querySelector('.recap-close').addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) dialog.close();
      });
      dialog.addEventListener('close', () => {
        if (dialog.getAttribute('aria-busy') === 'true') controller?.abort();
        dialog.remove();
        if (!openRecap.disabled) openRecap.focus();
      }, {once:true});
      const galleries = year.months.size ? createGalleryCard(dialog,year,data,publish) : null;
      root.append(dialog);
      dialog.showModal();
      if (!year.months.size) return;
      const restart = dialog.querySelector('.gallery-restart');
      const calendarStatus = makeGrassNode('p');
      calendarStatus.className = 'gallery-calendar-status';
      calendarStatus.setAttribute('role','status');
      calendarStatus.hidden = true;
      dialog.querySelector('.gallery-toolbar').after(calendarStatus);

      function updatePoster(updated) {
        if (updated.complete && (!data.complete || updated.period.today !== data.period.today || updated.dates.size !== data.dates.size ||
            [...updated.dates].some(([date,day])=>{
              const previous = data.dates.get(date);
              return day.posts !== previous?.posts || day.comments !== previous?.comments;
            }))) {
          body.className = 'recap-body';
          body.replaceChildren();
          fillRecap(body,updated.period,updated);
          if (!save.hasAttribute('aria-busy')) save.disabled = false;
        }
        data = updated;
      }
      async function refreshAndCollect(retry,force=false) {
        if (renew.disabled) return;
        renew.disabled = true;
        restart.hidden = true;
        const needsCalendar = force || !data.complete || GM_getValue(recapPendingKey,false)==='calendar';
        GM_setValue(recapPendingKey,needsCalendar ? 'calendar' : true);
        galleries.reset();
        try {
          let updated = data;
          if (needsCalendar) {
            dialog.setAttribute('aria-busy','true');
            calendarStatus.hidden = false;
            calendarStatus.textContent = '활동 달력 갱신 중';
            const refreshed = await refreshActivity(year,retry,month=>{
              publish?.({phase:'calendar',month:Number(month.slice(5))});
              calendarStatus.textContent = Number(month.slice(5)) + '월 활동 달력 갱신 중';
            });
            if (!dialog.open) return;
            if (!refreshed) {
              calendarStatus.textContent = message.hidden ? '활동 달력 갱신이 중단됐습니다.' : message.textContent;
              return;
            }
            updated = savedRecap(year);
            GM_setValue(recapPendingKey,true);
            publish?.({phase:'starting',refreshCalendar:false,calendarReady:true,month:null});
          } else if (retry) GM_setValue(recapEmptyKey,false);
          dialog.setAttribute('aria-busy','false');
          calendarStatus.hidden = true;
          updatePoster(updated);
          if (signal?.aborted) return false;
          const complete = await galleries.ready(updated);
          if (complete) GM_deleteValue(recapPendingKey);
          return complete;
        } finally {
          dialog.setAttribute('aria-busy','false');
          renew.disabled = false;
          restart.hidden = !GM_getValue(recapPendingKey,false);
        }
      }

      const interrupted = GM_getValue(recapPendingKey,false) || GM_getValue(recapEmptyKey,false)
        || [galleryResultKey,galleryCommentResultKey].some(key=>GM_getValue(key+':checkpoint',null));
      renew.addEventListener('click',()=>{
        if (background) background.start(true,true);
        else void refreshAndCollect(true,true);
      });
      if (publish) {
        signal.addEventListener('abort',()=>{controller?.abort();galleries.cancel()},{once:true});
        return refreshAndCollect(retry,refreshCalendar);
      }
      if (background) {
        let lastPhase, lastReady;
        const unwatch = background.watch(job=>{
          if (!job || !dialog.open) return;
          renew.disabled = background.live(job);
          const calendar = job.phase==='calendar';
          calendarStatus.hidden = !calendar;
          calendarStatus.textContent = job.month ? job.month+'월 활동 달력 갱신 중' : '활동 달력 갱신 중';
          dialog.setAttribute('aria-busy',String(calendar));
          restart.hidden = job.phase!=='paused';
          let updated;
          if (!calendar && (job.phase!==lastPhase || job.ready!==lastReady)) {
            updated = savedRecap(year);
            if (updated.complete) updatePoster(updated);
          }
          lastPhase = job.phase;
          lastReady = job.ready;
          galleries.reflect(job,updated);
        });
        dialog.addEventListener('close',unwatch,{once:true});
        restart.addEventListener('click',()=>background.start(true));
        if (lastPhase==='paused' || (!['starting','calendar','collecting'].includes(lastPhase) && interrupted)) {
          restart.hidden = false;
        } else if (!resultOnly && !galleries.cached()) background.start(false);
        return;
      }
      restart.addEventListener('click',()=>{
        if (!restart.hidden) void refreshAndCollect(true);
      });
      if (!interrupted && galleries.cached()) {
        dialog.setAttribute('aria-busy','false');
        return;
      }
      if (interrupted) {
        dialog.setAttribute('aria-busy','false');
        restart.hidden = false;
      } else await refreshAndCollect(false);
    }

    function fillRecap(body, period, {dates, posts, comments, totals}) {
      const months = new Map();
      const weekdays = Array.from('월화수목금토일', name => ({name, posts:0, comments:0}));
      let peak = null, streak = 0, longest = 0, streakEnd = 0;
      for (let time = period.start; time <= period.end; time += DAY_MS) {
        const date = isoDay(time);
        const day = dates.get(date);
        const month = Number(date.slice(5, 7));
        if (!months.has(month)) months.set(month, {name:month, posts:0, comments:0});
        const weekday = weekdays[(new Date(time).getUTCDay() + 6) % 7];
        if (day) {
          for (const group of [months.get(month), weekday]) {
            group.posts += day.posts;
            group.comments += day.comments;
          }
          if (day.total > (peak?.total ?? 0)) peak = day;
        }
        streak = day?.total > 0 ? streak + 1 : 0;
        if (streak > longest) { longest = streak; streakEnd = time; }
      }

      const blue = '#2547d8', orange = '#ff9773', ink = '#142347', light = '#dbe6ff', grid = '#d8d9d7';
      const sum = row => row.posts + row.comments;
      const fmt = value => number.format(value);
      const dotDate = date => date.replaceAll('-', '.');
      const total = posts + comments;
      const poster = makeGrassNode('div');
      poster.className = 'recap-poster';
      body.append(poster);

      function position(node, x, y) {
        node.style.left = (100*x/1080) + '%';
        node.style.top = (100*y/1675) + '%';
        poster.append(node);
        return node;
      }
      function box(x, y, w, h, color, tag = 'span') {
        const node = makeGrassNode(tag);
        node.className = tag === 'span' ? 'print' : 'recap-hit';
        node.style.width = (100*w/1080) + '%';
        node.style.height = (100*h/1675) + '%';
        node.style.backgroundColor = color;
        return position(node, x, y);
      }
      function label(x, y, text, size, color = ink, align = 'left', classes = '', tag = 'span') {
        const node = makeGrassNode(tag, text);
        node.className = 'print ' + classes;
        node.style.fontSize = (size/10.8) + 'cqw';
        node.style.color = color;
        if (align !== 'left') node.style.transform = align === 'right' ? 'translateX(-100%)' : 'translateX(-50%)';
        return position(node, x, y);
      }
      function balloon(x,y,unit,color,dots) {
        // One run per pixel row keeps each speech balloon seamless at fractional zoom.
        const rows = [[2,9],[1,11],[0,13],[0,13],[0,13],[1,11],[2,9],[3,4],[3,3],[3,2]];
        rows.forEach(([left,width],i) => box(x+left*unit,y+i*unit,width*unit,unit+0.5,color));
        for (const col of [3,6,9]) box(x+col*unit,y+3*unit,unit,unit,dots);
      }
      const detail = makeGrassNode('output');
      detail.className = 'recap-detail';
      detail.setAttribute('aria-live','polite');
      detail.hidden = true;
      let selected;
      function weekdayControl(x,y,w,h,description) {
        const button = box(x,y,w,h,'transparent','button');
        button.type = 'button';
        button.dataset.chart = 'weekday';
        button.title = description;
        button.setAttribute('aria-label',description);
        button.setAttribute('aria-pressed','false');
        button.addEventListener('click', () => {
          selected?.setAttribute('aria-pressed','false');
          if (selected === button) { selected = null; detail.hidden = true; return; }
          selected = button;
          button.setAttribute('aria-pressed','true');
          detail.textContent = description;
          detail.style.top = (100*y/1675) + '%';
          detail.hidden = false;
        });
      }

      box(0,0,1080,340,blue);
      label(52,36,'디시 리캡',38,'white','left','','h2');
      label(1028,42,`${dotDate(isoDay(period.start))} — ${dotDate(period.today)}`,23,light,'right','latin recap-period');
      box(52,88,976,2,'#7390f2');
      const nickname = document.querySelector('#top_bg .galler_info .nick_name')?.textContent.trim() || '';
      const owner = makeGrassNode('div');
      owner.className = 'recap-owner';
      const avatar = makeGrassNode('span', Array.from(nickname || accountId)[0]);
      avatar.className = 'recap-avatar';
      avatar.dataset.initial = avatar.textContent;
      avatar.setAttribute('aria-hidden','true');
      owner.append(avatar);
      if (nickname) {
        const nick = makeGrassNode('strong',nickname);
        nick.className = 'recap-nick';
        nick.title = nickname;
        owner.append(nick);
      }
      const code = makeGrassNode('span',accountId);
      code.className = 'recap-code latin';
      code.title = accountId;
      owner.append(code);
      position(owner,54,107);
      const photo = document.querySelector('#top_bg .photo img#profile_img');
      if (photo) {
        const showPhoto = () => {
          const side = Math.min(photo.naturalWidth, photo.naturalHeight);
          if (!side) return;
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 112;
          canvas.dataset.source = photo.currentSrc || photo.src;
          canvas.getContext('2d').drawImage(photo, (photo.naturalWidth-side)/2,
            (photo.naturalHeight-side)/2, side, side, 0, 0, 112, 112);
          avatar.replaceChildren(canvas);
        };
        if (photo.complete) showPhoto();
        else photo.addEventListener('load', showPhoto, {once:true});
      }
      const counts = makeGrassNode('div');
      counts.className = 'recap-counts';
      position(counts,52,174);
      const totalText = fmt(total);
      const breakdown = `글 ${fmt(posts)}   ·   댓글 ${fmt(comments)}`;
      const totalLabel = label(47,174,totalText,122,'white','left','latin recap-total');
      const breakdownLabel = label(52,288,breakdown,29,'white','left','recap-breakdown');
      counts.append(totalLabel, breakdownLabel);
      for (const [node, maxSize, charWidth] of [[totalLabel,103,.68],[breakdownLabel,29,1]]) {
        node.style.setProperty('--recap-export-font',node.style.fontSize);
        node.style.fontSize = (Math.min(maxSize,620/(node.textContent.length*charWidth))/10.8) + 'cqw';
      }
      balloon(700,147,16,'#132a94','#7593ff');
      balloon(785,86,18,'#a6c4ff',blue);

      const levels = grassLevels(totals);
      const firstSunday = period.start - new Date(period.start).getUTCDay()*DAY_MS;
      const grass = makeGrassNode('div');
      grass.className = 'recap-grass';
      grass.setAttribute('role','group');
      grass.setAttribute('aria-label','일별 활동 잔디');
      poster.append(grass);
      const shades = ['#e5eaf7','#c2cbf1','#8b9dda','#5468b5','#303d7f'];
      for (const month of [1,4,7,10]) {
        const start = Date.UTC(new Date(period.start).getUTCFullYear(),month-1,1);
        if (start > period.end) break;
        const week = Math.floor((start-firstSunday)/(7*DAY_MS));
        label(82+18*week,369,month+'월',23,'#4e5d73');
      }
      for (const [row,name] of [[1,'월'],[3,'수'],[5,'금']]) label(52,399+18*row,name,19,'#4e5d73');
      for (let time = period.start; time <= period.end; time += DAY_MS) {
        const index = (time-firstSunday)/DAY_MS;
        const date = isoDay(time);
        const day = dates.get(date);
        const tile = box(82+18*Math.floor(index/7),399+18*(index%7),15,15,shades[levels.get(day?.total) ?? 0]);
        tile.dataset.date = date;
        tile.title = `${date} · 글 ${fmt(day?.posts ?? 0)} / 댓글 ${fmt(day?.comments ?? 0)}`;
        grass.append(tile);
      }

      box(0,545,1080,238,ink);
      box(540,579,1,165,'#586780');
      label(52,581,'가장 많이 활동한 날',26,light);
      const peakDay = peak ? new Date(peak.date) : null;
      const peakLabel = peak ? `${peakDay.getUTCMonth()+1}월 ${peakDay.getUTCDate()}일` : '—';
      const link = label(49,627,peakLabel,60,'white','left','peak',peak ? 'a' : 'span');
      if (peak) link.href = `/${accountId}?date=${peak.date.replaceAll('-','')}`;
      label(52,722,`글 ${fmt(peak?.posts ?? 0)}  ·  댓글 ${fmt(peak?.comments ?? 0)}  ·  총 ${fmt(peak?.total ?? 0)}건`,22,'white');
      label(578,581,'최장 연속 활동',26,light);
      label(576,627,longest+'일',60,'white','left','streak');
      if (longest) label(578,722,`${dotDate(isoDay(streakEnd-(longest-1)*DAY_MS))} — ${dotDate(isoDay(streakEnd))}`,24,'white','left','latin');

      label(52,828,'월별 활동량',40,ink,'left','','h3');
      for (const [x,title,color] of [[858,'글',blue],[943,'댓글',orange]]) {
        box(x,841,16,16,color);
        label(x+23,837,title,21);
      }
      const monthly = [...months.values()];
      const max = Math.max(...monthly.map(sum));
      const unit = 10**Math.max(0,Math.floor(Math.log10(Math.max(1,max)))-1);
      const tick = Math.max(unit, Math.ceil(max/2/unit)*unit);
      for (let i=0;i<3;i++) {
        const y = 1128-i*106;
        box(145,y,883,1,grid);
        label(131,y-8,fmt(tick*i),18,'#4e5d73','right','latin');
      }
      monthly.forEach((row,i) => {
        const x = 145+(i+.5)*883/12;
        const h = Math.round(sum(row)*106/tick), p = Math.round(row.posts*106/tick);
        box(x-20,1128-h,40,h-p,orange);
        box(x-20,1128-p,40,p,blue);
        label(x,1143,row.name+'월',20,ink,'center');
        const link = box(x-33,913,66,260,'transparent','a');
        link.href = `/${accountId}/posting?date=${period.today.slice(0,4)}${String(row.name).padStart(2,'0')}01`;
        link.dataset.chart = 'month';
        link.title = `${row.name}월 · 글 ${fmt(row.posts)} / 댓글 ${fmt(row.comments)} · 1일 게시글 보기`;
        link.setAttribute('aria-label',link.title);
      });
      const monthlyRecords = [
        ['총 활동량 최다', ink, sum, '건'],
        ['글 최다', blue, row => row.posts, '개'],
        ['댓글 최다', orange, row => row.comments, '개'],
      ];
      monthlyRecords.forEach(([title,color,count,unit], index) => {
        const best = monthly.reduce((a,b) => count(b) > count(a) ? b : a);
        const x = 52 + index*329;
        box(x,1180,6,58,color);
        label(x+18,1180,title,23,ink,'left','monthly-record-title');
        label(x+18,1211,count(best) ? `${best.name}월 · ${fmt(count(best))}${unit}` : '—',27,ink,'left','monthly-record-value');
      });

      label(52,1305,'요일별 비중',34,ink,'left','','h3');
      label(633,1305,'글과 댓글의 비중',34,ink,'left','','h3');
      box(592,1307,1,234,grid);
      if (total) {
        const chart = makeGrassNode('canvas');
        chart.className = 'recap-art weekday-pie';
        chart.width = 520;
        chart.height = 215;
        chart.style.width = (100*chart.width/1080) + '%';
        chart.style.height = (100*chart.height/1675) + '%';
        chart.setAttribute('aria-hidden','true');
        position(chart,52,1345);

        const ctx = chart.getContext('2d');
        const cx = 248, cy = 105, radius = 94;
        const palette = ['#a4b9f4','#c6d2fa','#899fea','#bacafb','#dce5fa',blue,'#303d7f'];
        const sides = {left:[],right:[]};
        let angle = -Math.PI/2;
        weekdays.forEach((row,index) => {
          const count = sum(row);
          if (!count) return;
          const end = angle + 2*Math.PI*count/total;
          ctx.beginPath();
          ctx.moveTo(cx,cy);
          ctx.arc(cx,cy,radius,angle,end);
          ctx.closePath();
          ctx.fillStyle = palette[index];
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#fcfaf4';
          ctx.stroke();
          const middle = (angle+end)/2;
          const dx = Math.cos(middle), dy = Math.sin(middle);
          sides[dx >= 0 ? 'right' : 'left'].push({row,count,dx,dy});
          angle = end;
        });
        for (const [side, labels] of Object.entries(sides)) {
          labels.sort((a,b) => a.dy-b.dy);
          const sign = side === 'right' ? 1 : -1;
          const align = sign > 0 ? 'left' : 'right';
          const lineEnd = cx+sign*142;
          let previous = -14;
          labels.forEach(({row,count,dx,dy},index) => {
            const y = Math.max(previous+30, Math.min(207-(labels.length-index-1)*30, cy+(radius+14)*dy));
            previous = y;
            ctx.beginPath();
            ctx.moveTo(cx+(radius+1)*dx,cy+(radius+1)*dy);
            ctx.lineTo(cx+(radius+12)*dx,cy+(radius+12)*dy);
            ctx.lineTo(cx+sign*124,y);
            ctx.lineTo(lineEnd,y);
            ctx.strokeStyle = '#576986';
            ctx.lineWidth = 3;
            ctx.stroke();
            const text = `${row.name} ${Math.floor(100*count/total)}%`;
            const x = 52+lineEnd+sign*10;
            label(x,1345+y-12,text,24,ink,align,'weekday-share');
            weekdayControl(sign > 0 ? x-2 : x-79,1345+y-15,81,29,`${row.name}요일 ${fmt(count)}건 · ${Math.floor(100*count/total)}%`);
          });
        }
      } else {
        label(52,1410,'활동 없음',23);
      }
      const split = total ? Math.round(390*posts/total) : 0;
      box(633,1401,split,43,blue);
      box(633+split,1401,390-split,43,total ? orange : grid);
      label(633,1466,`글   ${(total ? 100*posts/total : 0).toFixed(1)}%`,25,blue,'left','post-share');
      label(1025,1466,`댓글   ${(total ? 100*comments/total : 0).toFixed(1)}%`,25,ink,'right','comment-share');
      const ratio = posts ? `1 : ${new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2}).format(comments/posts)}` : comments ? '0 : 1' : '—';
      label(633,1516,`글댓비  ${ratio}`,26,ink,'left','recap-ratio');
      box(52,1606,976,2,ink);
      poster.append(detail);
    }

    async function exportableAvatar(photo) {
      try {
        photo.getContext('2d').getImageData(0, 0, 1, 1);
        return photo;
      } catch (error) {
        if (error.name !== 'SecurityError') throw error;
      }
      const url = new URL(photo.dataset.source);
      if (url.origin !== 'https://dcimg2.dcinside.co.kr' || url.pathname !== '/gallog_upimg.php' ||
          url.searchParams.get('mode') !== 'profile' || url.searchParams.get('gid') !== accountId) {
        throw Error('프로필 사진 주소를 확인할 수 없습니다.');
      }
      const bytes = await navigator.locks.request(recapLock, async () => {
        if (GM_getValue(recapEmptyKey,false)) throw new EmptyRecapResponse('갤로그 응답이 비어 있습니다.');
        await waitForRecapRequest();
        return new Promise((resolve, reject) => {
          const failed = () => reject(Error('프로필 사진을 불러오지 못했습니다.'));
          GM_xmlhttpRequest({
            method:'GET', url:url.href, responseType:'arraybuffer', anonymous:true, timeout:15000,
            onload:response => {
              if (response.status === 200 && response.response?.byteLength) resolve(response.response);
              else {
                if (!response.response?.byteLength) GM_setValue(recapEmptyKey,true);
                failed();
              }
            },
            onerror:failed, ontimeout:failed, onabort:failed,
          });
          GM_setValue('dcui:gallog-recap:last-request-at', recapClock());
        });
      });
      const image = await createImageBitmap(new Blob([bytes]));
      try {
        const clean = document.createElement('canvas');
        clean.width = clean.height = photo.width;
        const side = Math.min(image.width, image.height);
        clean.getContext('2d').drawImage(image, (image.width-side)/2, (image.height-side)/2, side, side,
          0, 0, clean.width, clean.height);
        photo.replaceWith(clean);
        return clean;
      } finally {
        image.close();
      }
    }

    async function downloadRecapPoster(poster, year, galleryRows = [], galleryTotal = 0, galleryMode) {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1675 + (galleryRows.length ? 130+galleryRows.length*68 : 0);
      const ctx = canvas.getContext('2d');
      const bounds = poster.getBoundingClientRect();
      const scale = canvas.width / bounds.width;
      ctx.scale(scale, scale);
      ctx.fillStyle = getComputedStyle(poster).backgroundColor;
      ctx.fillRect(0, 0, bounds.width, bounds.height);

      function drawText(node, text, center = false) {
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        const exportSize = parseFloat(style.getPropertyValue('--recap-export-font'))*10.8;
        const hasExportLayout = Number.isFinite(exportSize);
        ctx.fillStyle = style.color;
        ctx.font = `${style.fontWeight} ${hasExportLayout ? exportSize/scale + 'px' : style.fontSize} ${style.fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = center ? 'center' : 'left';
        if (hasExportLayout) {
          ctx.fillText(text, parseFloat(node.style.left)*canvas.width/100/scale,
            (parseFloat(node.style.top)*1675/100 + exportSize/2)/scale);
          return;
        }
        if (style.textOverflow === 'ellipsis' && ctx.measureText(text).width > rect.width) {
          const chars = Array.from(text);
          while (chars.length && ctx.measureText(chars.join('') + '…').width > rect.width) chars.pop();
          text = chars.join('') + '…';
        }
        ctx.fillText(text, rect.left - bounds.left + (center ? rect.width/2 : 0),
          rect.top - bounds.top + rect.height/2);
      }
      for (const node of poster.querySelectorAll('.print,.recap-art,.recap-nick,.recap-code')) {
        if (node.textContent) {
          drawText(node, node.textContent);
        } else {
          const rect = node.getBoundingClientRect();
          if (node instanceof HTMLCanvasElement) {
            ctx.drawImage(node, rect.left-bounds.left, rect.top-bounds.top, rect.width, rect.height);
          } else {
            ctx.fillStyle = getComputedStyle(node).backgroundColor;
            ctx.fillRect(rect.left-bounds.left, rect.top-bounds.top, rect.width, rect.height);
          }
        }
      }
      const avatar = poster.querySelector('.recap-avatar');
      const rect = avatar.getBoundingClientRect();
      const x = rect.left - bounds.left, y = rect.top - bounds.top;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x+rect.width/2, y+rect.height/2, rect.width/2, 0, 2*Math.PI);
      ctx.clip();
      ctx.fillStyle = getComputedStyle(avatar).backgroundColor;
      ctx.fillRect(x, y, rect.width, rect.height);
      const photo = avatar.querySelector('canvas');
      const portrait = photo && await exportableAvatar(photo).catch(() => null);
      if (portrait) ctx.drawImage(portrait, x, y, rect.width, rect.height);
      else drawText(avatar, avatar.dataset.initial, true);
      ctx.restore();

      if (galleryRows.length) {
        ctx.setTransform(1,0,0,1,0,0);
        ctx.fillStyle = '#fcfaf4';
        ctx.fillRect(0,1675,canvas.width,canvas.height-1675);
        ctx.fillStyle = '#142347';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = '700 34px "Malgun Gothic", sans-serif';
        ctx.fillText(`많이 쓴 갤러리 · ${galleryMode}`,52,1700);
        const scale = galleryScale(galleryRows[0].count);
        ctx.font = '500 21px "Malgun Gothic", sans-serif';
        ctx.fillStyle = '#485371';
        for (const [index,tick] of scale.ticks.entries()) {
          const x = 98+930*tick/scale.end;
          ctx.textAlign = index===0 ? 'left' : tick===scale.end ? 'right' : 'center';
          ctx.fillText(number.format(tick),x,1741);
        }
        ctx.fillStyle = '#ccd4e9';
        ctx.fillRect(98,1757,930,1);
        ctx.textAlign = 'left';
        for (const [index,row] of galleryRows.entries()) {
          const y = 1780+index*68;
          ctx.font = '700 25px "Malgun Gothic", sans-serif';
          ctx.fillStyle = '#142347';
          const count = galleryCountText(row.count,galleryTotal);
          const maxLabel = 914-ctx.measureText(count).width;
          const chars = Array.from(row.label);
          while (chars.length && ctx.measureText(chars.join('')+'…').width>maxLabel) chars.pop();
          ctx.fillText(String(index+1),52,y);
          ctx.fillText(chars.length===Array.from(row.label).length ? row.label : chars.join('')+'…',98,y);
          ctx.textAlign = 'right';
          ctx.fillText(count,1028,y);
          ctx.textAlign = 'left';
          ctx.fillStyle = '#e2e7f5';
          ctx.fillRect(98,y+20,930,8);
          ctx.fillStyle = index ? '#a4b9f4' : '#2547d8';
          ctx.fillRect(98,y+20,930*row.count/scale.end,8);
        }
      }

      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw Error('PNG 생성 실패');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `dc-recap-${year}-${accountId}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }

    function downloadGrassImage(section, date) {
      const panel = section.getBoundingClientRect();
      const chart = section.querySelector('.chart').getBoundingClientRect();
      const panelStyle = getComputedStyle(section);
      const width = Math.ceil(panel.width);
      const height = Math.ceil(chart.bottom - panel.top + parseFloat(panelStyle.paddingBottom) + parseFloat(panelStyle.borderBottomWidth));
      const canvas = document.createElement('canvas');
      const scale = 2;
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);

      ctx.fillStyle = panelStyle.backgroundColor;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = panelStyle.borderTopColor;
      ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

      for (const node of section.querySelectorAll('.summary, .legend span, .month-label, th[scope="row"]')) {
        if (!node.textContent) continue;
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        ctx.fillStyle = style.color;
        ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.fillText(node.textContent, box.left - panel.left, box.top - panel.top + box.height / 2);
      }
      for (const node of section.querySelectorAll('.day, .legend i')) {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        ctx.fillStyle = style.backgroundColor;
        ctx.beginPath();
        ctx.roundRect(box.left - panel.left, box.top - panel.top, box.width, box.height, parseFloat(style.borderTopLeftRadius));
        ctx.fill();
      }

      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `dc-recap-${date}.png`;
      link.click();
    }

    class RecapMonthError extends Error {}

    function recapCsrf() {
      const csrf = decodeURIComponent(document.cookie.split('; ').find(cookie => cookie.startsWith('ci_c='))?.slice(5) || '');
      if (!csrf) throw Error('갤로그를 새로고침해 주세요.');
      return csrf;
    }

    async function waitForRecapRequest() {
      const lastAt = Number(GM_getValue('dcui:gallog-recap:last-request-at', 0)) || 0;
      const earliest = Math.min(lastAt,recapClock()) + 1300;
      for (let wait = earliest-recapClock(); wait > 0; wait = earliest-recapClock()) {
        await new Promise(resolve => window.setTimeout(resolve,Math.ceil(wait)));
      }
    }

    async function fetchRecapText(url, signal, options = {}) {
      if (GM_getValue(recapEmptyKey,false)) throw new EmptyRecapResponse('갤로그 응답이 비어 있습니다.');
      await waitForRecapRequest();
      signal.throwIfAborted();
      const pending = fetch(url, {
        ...options, credentials:'same-origin',cache:'no-store',redirect:'error',
        signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
      });
      GM_setValue('dcui:gallog-recap:last-request-at', recapClock());
      const response = await pending;
      const html = await response.text();
      if (!html.trim()) {
        GM_setValue(recapEmptyKey,true);
        throw new EmptyRecapResponse('갤로그 응답이 비어 있습니다.');
      }
      if (!response.ok) throw Error('갤로그 응답을 읽지 못했습니다.');
      const responseUrl = new URL(response.url);
      if (responseUrl.origin !== url.origin || responseUrl.pathname.replace(/\/$/,'') !== url.pathname.replace(/\/$/,'')
          || responseUrl.searchParams.get('p') !== url.searchParams.get('p')) throw Error('예상한 갤로그 응답이 아닙니다.');
      return html;
    }

    async function fetchRecapMonth(url, accountId, month, signal) {
      return parseRecapMonth(await fetchRecapText(url,signal,{headers:{'X-Requested-With':'XMLHttpRequest'}}), accountId, month);
    }

    function parseRecapMonth(html, accountId, month) {
      const sanitized = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
        .replace(/<\/?(?:img|iframe|link|object|embed|source|video|audio)\b[^>]*>/gi, '');
      const doc = new DOMParser().parseFromString(sanitized, 'text/html');
      const table = doc.querySelector('table.calendar_box');
      const heading = doc.querySelector('.tit_box strong');
      if (!table && !heading) throw Error('갤로그 달력 응답을 확인하지 못했습니다.');
      const [year, number] = month.split('-').map(Number);
      const cells = [...(table?.querySelectorAll('.day') ?? [])];
      if (heading?.textContent.trim().replace('.', '-') !== month
        || cells.length !== new Date(Date.UTC(year, number, 0)).getUTCDate()
        || cells.some((cell, index) => Number(cell.querySelector('button')?.textContent || cell.textContent) !== index + 1)) {
        throw new RecapMonthError('갤로그 달력 날짜가 맞지 않습니다.');
      }
      const calls = [...html.matchAll(/<script\b[^>]*>\s*set_day_popup\(\s*(\d+)\s*,\s*(\{[^<]*?\})\s*\);?\s*<\/script\s*>/gi)];
      const active = cells.flatMap((cell, index) => cell.querySelector('button') || cell.classList.contains('writing_day') ? [index + 1] : []);
      if (calls.length !== active.length) throw new RecapMonthError('갤로그 달력 활동이 완전하지 않습니다.');
      return calls.map((match, index) => {
        const day = active[index];
        const date = month + '-' + String(day).padStart(2,'0');
        const compact = date.replaceAll('-','');
        let item;
        try {
          item = JSON.parse(match[2]);
        } catch {
          throw new RecapMonthError('갤로그 달력 활동 형식이 맞지 않습니다.');
        }
        if (Number(match[1]) !== day || (item.show_album !== undefined && item.show_album !== true)) {
          throw new RecapMonthError('갤로그 달력의 공개 범위 또는 날짜가 맞지 않습니다.');
        }
        const count = (kind, href, value) => {
          const url = typeof href === 'string' && URL.canParse(href, location.origin) ? new URL(href, location.origin) : null;
          const result = Number(value);
          if (url?.origin !== location.origin || url.pathname !== '/' + accountId + '/' + kind
            || url.searchParams.get('date') !== compact || !/^\d+$/.test(String(value)) || !Number.isSafeInteger(result)) {
            throw new RecapMonthError('날짜별 갤로그 활동 수를 확인하지 못했습니다.');
          }
          return result;
        };
        const posts = count('posting', item.write_link, item.write_cnt);
        const comments = count('comment', item.comment_link, item.comment_cnt);
        const total = posts + comments;
        if (!Number.isSafeInteger(total)) throw new RecapMonthError('날짜별 갤로그 활동 수가 맞지 않습니다.');
        return {date, posts, comments, total};
      });
    }

    const menu = document.querySelector('.gallog_menu');
    const content = menu?.closest('.conent_wrap')?.querySelector(':scope > .wrap_right');
    if (!content || !document.getElementById('btn_gallog_conf') || document.getElementById('dc-recap-app')) return;

    const host = document.createElement('div');
    host.id = 'dc-recap-app';
    host.dataset.dcuiGallogRecap = '';
    const postTitle = content.querySelector('.gallog_cont:not(.comments, .scraps, .gstbook) .gall_linkbox .link .galltit strong');
    if (postTitle) {
      const {fontFamily, fontSize} = getComputedStyle(postTitle);
      host.style.fontFamily = fontFamily;
      host.style.fontSize = fontSize;
    }
    document.documentElement.dataset.dcuiVersion = SCRIPT_VERSION;
    content.prepend(host);
    const root = host.attachShadow({mode:'open'});
    const style = document.createElement('style');
    style.textContent = grassStyle;
    const section = document.createElement('section');
    section.setAttribute('aria-label', '내 활동 리캡');
    section.innerHTML = `
      <header>
        <strong class="summary"></strong>
        <div class="legend"><span>적음</span><i data-level="0"></i><i data-level="1"></i><i data-level="2"></i><i data-level="3"></i><i data-level="4"></i><span>많음</span></div>
        <div class="recap-actions">
          <button type="button" class="recap-open" aria-haspopup="dialog">리캡</button>
          <button type="button" class="refresh">갱신</button>
          <button type="button" class="image-save" title="이미지 저장" aria-label="이미지 저장"><span aria-hidden="true">🖼️</span></button>
        </div>
      </header>
      <div class="chart"></div>
      <p class="message" role="status" hidden></p>`;
    root.append(style, section);
    const refresh = section.querySelector('.refresh');
    const chart = section.querySelector('.chart');
    const summary = section.querySelector('.summary');
    const message = section.querySelector('.message');
    let stored;
    const storageKey = (month) => `dcui:gallog-recap:v1:${accountId}:${month}`;
    let range = recapRange();
    let controller = null;
    section.querySelector('.image-save').addEventListener('click', () => downloadGrassImage(section, range.today));

    const openRecap = section.querySelector('.recap-open');
    openRecap.addEventListener('click', ()=>showRecap());

    function readStored(months) {
      const entries = new Map();
      for (const month of months.keys()) {
        const value = GM_getValue(storageKey(month), null);
        if (value?.month === month && Array.isArray(value.daily)) entries.set(month, value);
      }
      return entries;
    }
    function update() {
      refresh.disabled = controller !== null;
      refresh.setAttribute('aria-busy', String(refresh.disabled));
      refresh.textContent = controller ? '갱신 중' : '갱신';
      openRecap.disabled = refresh.disabled;
      renderGrass(chart, summary, range, stored);
    }
    refresh.addEventListener('click', () => refreshActivity(false, true));
    async function refreshActivity(annualRange, retry = false, onMonth) {
      if (controller || !document.getElementById('btn_gallog_conf')) return;
      controller = new AbortController();
      message.hidden = true;
      range = recapRange();
      stored = readStored(range.months);
      update();
      try {
        const csrf = recapCsrf();
        const signal = controller.signal;
        if (!navigator.locks?.request) throw Error('갤로그 갱신을 사용할 수 없는 브라우저입니다.');
        return await navigator.locks.request(recapLock, {signal}, async () => {
          if (retry) GM_setValue(recapEmptyKey,false);
          stored = readStored(range.months);
          let incomplete = false;
          const currentMonth = range.today.slice(0, 7);
          const requested = annualRange || range;
          const entries = readStored(requested.months);
          for (const [month, through] of [...requested.months].reverse()) {
            const saved = entries.get(month);
            if (!annualRange && month !== currentMonth && saved?.through >= through && saved.checkedOn > through) continue;
            onMonth?.(month);
            const [y, m] = month.split('-').map(Number);
            const url = new URL('/' + accountId + '/ajax/calendar_ajax/get_history', location.origin);
            url.search = new URLSearchParams({ci_t:csrf,y,m,o:0});
            let daily;
            try {
              daily = await fetchRecapMonth(url, accountId, month, signal);
            } catch (error) {
              if (annualRange || !(error instanceof RecapMonthError)) throw error;
              incomplete = true;
              console.warn('DC UI 갤로그', month, error);
              continue;
            }
            signal.throwIfAborted();
            const value = {month, through, checkedOn:range.today, daily:daily.filter(day => day.date <= through)};
            if (!annualRange) GM_setValue(storageKey(month), value);
            entries.set(month,value);
            if (!annualRange && range.months.has(month)) stored.set(month, value);
            if (!annualRange) update();
          }
          if (incomplete) {
            message.textContent = '일부 활동을 불러오지 못했습니다.';
            message.hidden = false;
            return;
          }
          if (annualRange) {
            for (const [month,value] of entries) GM_setValue(storageKey(month),value);
            GM_setValue(galleryResultKey+':calendar',annualRange.today);
            stored = readStored(range.months);
          }
          return entries;
        });
      } catch (error) {
        if (!controller.signal.aborted) {
          message.textContent = '활동을 불러오지 못했습니다.';
          message.hidden = false;
          console.warn('DC UI 갤로그', error);
        }
      } finally {
        controller = null;
        update();
      }
    }
    window.addEventListener('pagehide', () => controller?.abort());
    function reloadGrass() {
      range = recapRange();
      stored = readStored(range.months);
      update();
    }
    if (background && !background.worker) {
      let lastCalendarJob;
      background.watch(job=>{
        if (!job?.calendarReady || job.id===lastCalendarJob) return;
        lastCalendarJob = job.id;
        if (stored) reloadGrass();
      });
    }
    reloadGrass();
    if (background?.worker) {
      void background.run((retry,publish,signal,refreshCalendar)=>showRecap({retry,publish,signal,refreshCalendar}));
      return;
    }
    const openResult = ()=>{
      if (!root.querySelector('.recap-dialog')) void showRecap({resultOnly:true});
    };
    mountRecapProgress(background,openResult);
    if (location.hash==='#dcui-result') {
      history.replaceState(history.state,'',location.pathname+location.search);
      openResult();
    }
  }

  function releaseEarlyShield() {
    requestAnimationFrame(() => {
      earlyShieldObserver?.disconnect();
      document.documentElement.classList.remove("dcui-booting");
      earlyShield?.remove();
    });
  }

  function boot() {
    try {
      ThemeController.init(pageContext);

      const themeEnabled = ThemeController.isEnabled();
      if (themeEnabled) {
        CustomSettingsController.init();
        AutomatedRequestCoordinator.noteNavigation();
        syncConfiguredListLinks();
        ShellView.mount(pageContext);
        SelectionSearchController.mount(pageContext);
        IdentifierSearchController.mount(pageContext);
        void NativeAlarmInstall.apply();
        ListView.mount();
        ArticleView.mount(pageContext);
        ConceptAlarmController.mount(pageContext);
      }
    } finally {
      releaseEarlyShield();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }

})();
