// ── 穿搭管理器 v3 · 主界面 ──────────────────────────────────
// 三栏布局：衣柜侧栏 | 分类树 | 内容区；穿搭/单品用顶部标签切换；
// 编辑用右侧抽屉；设置为独立分页页面。

import { loadMeta, saveMeta, loadPartition } from '../db.js';
import { esc, toast } from '../utils.js';
import { state, fn } from '../bridge.js';
import { OM_VERSION } from '../version.js';
import { injectStyles } from '../styles.js';
import { preResolveActiveImages } from '../ui-outfits.js';
import { batchClassifyOutfits } from '../api.js';
import { injectStyles3 } from './styles3.js';
import { askText, askConfirm, askChoice, popMenu, closeMenu } from './dialog.js';
import * as S from './store.js';
import { openEditor, closeEditor, isEditorOpen, currentEditorId } from './editor.js';
import { openSettings, closeSettings, isSettingsOpen } from './settings.js';

var SCRIPT_NAME = '穿搭管理';
var PREF_KEY = 'om3_prefs';
var ACCENTS = ['#7c6daf', '#e0678a', '#e07a3f', '#3fa7a0', '#4b8bf5', '#6b9e4a', '#c9a227', '#8a8a96'];

// ══════════════════════════════════════════════════════════
//  界面状态
// ══════════════════════════════════════════════════════════
var ui = {
    tab: 'outfit',                         // 'outfit' | 'acc'
    sel: { outfit: { cat: '__all__', sub: '' }, acc: { cat: '__all__', sub: '' } },
    expanded: { outfit: {}, acc: {} },     // 分类树展开状态
    search: '',
    filtersOpen: false,
    flt: { noCat: false, noTag: false, noDesc: false, noImg: false, onlyActive: false, onlyFav: false, tag: '' },
    sort: 'default',
    batch: false,
    charQuery: '',
    collapsed: {},                         // 侧栏分组折叠
    statusOpen: false,
    dragIds: null,
    dragCat: null,
    prefs: loadPrefs()
};

function loadPrefs() {
    var d = { dark: true, accent: ACCENTS[0], card: 158 };
    try {
        var raw = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
        if (raw && typeof raw === 'object') { for (var k in raw) d[k] = raw[k]; }
    } catch (e) {}
    return d;
}
export function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(ui.prefs)); } catch (e) {}
}
export function getPrefs() { return ui.prefs; }

var root = null;

function $(sel) { return root ? root.querySelector(sel) : null; }

// ── 旧模块兼容：保持 bridge.state 同步（旧弹窗会读取这些字段）──
function syncLegacy() {
    state.accMode = ui.tab === 'acc';
    state.batchMode = ui.batch;
    var o = ui.sel.outfit, a = ui.sel.acc;
    function mapSel(s) {
        var real = s.cat !== '__all__' && s.cat !== '__none__';
        return { cat: s.cat, drill: real ? s.cat : null, sub: real && s.sub ? s.sub : null };
    }
    var mo = mapSel(o), ma = mapSel(a);
    state.curCat = mo.cat; state.catDrillParent = mo.drill; state.curSubCat = mo.sub;
    state.accCat = ma.cat; state.accDrillParent = ma.drill; state.accSubCat = ma.sub;
    state.darkMode = !!ui.prefs.dark;
    state.searchQuery = ui.search;
}

function applyTheme() {
    if (!root) return;
    root.classList.toggle('om-dark', !!ui.prefs.dark);
    root.classList.toggle('om-light', !ui.prefs.dark);
    root.style.setProperty('--om3-accent', ui.prefs.accent || ACCENTS[0]);
    root.style.setProperty('--om3-card', (ui.prefs.card || 158) + 'px');
    state.darkMode = !!ui.prefs.dark;
}

export function applyPrefs() { applyTheme(); }

// ══════════════════════════════════════════════════════════
//  打开 / 关闭
// ══════════════════════════════════════════════════════════
export function openApp() {
    if (document.querySelector('.om-overlay')) return;
    injectStyles();
    injectStyles3();

    // 短暂遮挡，防止触屏点击穿透到下层
    var shield = document.createElement('div');
    shield.setAttribute('style', 'position:fixed;inset:0;z-index:2147483646;');
    shield.addEventListener('touchstart', function (e) { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    shield.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    document.body.appendChild(shield);
    setTimeout(function () { if (shield.parentNode) shield.parentNode.removeChild(shield); }, 400);

    ui.search = ''; ui.batch = false; state.batchSelected = []; ui.statusOpen = false;
    ui.tab = 'outfit'; ui.filtersOpen = false;
    ui.flt = { noCat: false, noTag: false, noDesc: false, noImg: false, onlyActive: false, onlyFav: false, tag: '' };
    ui.sel = { outfit: { cat: '__all__', sub: '' }, acc: { cat: '__all__', sub: '' } };

    root = document.createElement('div');
    root.className = 'om-overlay om3';
    root.setAttribute('style', 'position:fixed !important;inset:0 !important;z-index:2147483647 !important;');
    root.innerHTML =
        '<div class="om3-app">' +
        '<div class="om3-top" id="om3-top"></div>' +
        '<div class="om3-body">' +
        '<div class="om3-side" id="om3-side"></div>' +
        '<div class="om3-cats" id="om3-cats"></div>' +
        '<div class="om3-main" id="om3-main">' +
        '<div id="om3-tools"></div><div id="om3-filters"></div>' +
        '<div class="om3-grid-area om3-scroll" id="om3-grid"></div>' +
        '</div></div>' +
        '<div class="om3-status" id="om3-status"></div>' +
        '</div>' +
        '<div id="om-popup-slot" style="position:absolute;inset:0;z-index:999;pointer-events:none;"></div>';
    document.body.appendChild(root);
    applyTheme();
    bindEvents();
    refreshAll();
    preResolveActiveImages();
}

export function closeApp() {
    closeMenu();
    closeEditor(true);
    document.removeEventListener('keydown', onKey, true);
    if (observer) { observer.disconnect(); observer = null; }
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
}

// ══════════════════════════════════════════════════════════
//  整体刷新
// ══════════════════════════════════════════════════════════
export function refreshAll() {
    if (!root) return;
    syncLegacy();
    renderTop(); renderSide(); renderCats(); renderTools(); renderFilters(); renderGrid(); renderStatus();
}
export function refreshMain() {
    if (!root) return;
    syncLegacy();
    renderTop(); renderSide(); renderCats(); renderTools(); renderFilters(); renderGrid(); renderStatus();
}
function refreshContent() {
    syncLegacy();
    renderCats(); renderTools(); renderFilters(); renderGrid(); renderTop();
}

// ══════════════════════════════════════════════════════════
//  顶栏
// ══════════════════════════════════════════════════════════
function renderTop() {
    var el = $('#om3-top'); if (!el) return;
    var cur = S.getCurrent();
    var part = cur.part;
    var presetBtn = '';
    if (cur.kind === 'user') {
        presetBtn = '<button class="om3-preset-btn" data-act="preset-menu" title="切换 User 预设"><i class="fa-solid fa-bookmark"></i>' +
            esc(S.currentPresetName()) + '<i class="fa-solid fa-chevron-down" style="font-size:9px;opacity:.6"></i></button>';
    }
    el.innerHTML =
        '<button class="om3-ibtn om3-menu-btn" data-act="toggle-side" title="衣柜列表"><i class="fa-solid fa-bars"></i></button>' +
        '<div class="om3-brand"><i class="fa-solid fa-shirt"></i>' + SCRIPT_NAME + '<small>v' + esc(OM_VERSION) + '</small></div>' +
        '<div class="om3-crumb"><i class="fa-solid fa-angle-right" style="font-size:10px"></i><b>' + esc(cur.label) + '</b>' + presetBtn + '</div>' +
        '<div class="om3-tabs">' +
        '<button class="om3-tab' + (ui.tab === 'outfit' ? ' on' : '') + '" data-act="tab" data-v="outfit"><i class="fa-solid fa-shirt"></i>穿搭<em>' + (part.outfits || []).length + '</em></button>' +
        '<button class="om3-tab' + (ui.tab === 'acc' ? ' on' : '') + '" data-act="tab" data-v="acc"><i class="fa-solid fa-gem"></i>单品<em>' + (part.accessories || []).length + '</em></button>' +
        '</div>' +
        '<div class="om3-spacer"></div>' +
        '<div class="om3-search"><i class="fa-solid fa-magnifying-glass"></i><input class="om3-input" id="om3-search" type="text" placeholder="搜索' + (ui.tab === 'acc' ? '单品' : '穿搭') + '…  按 / 聚焦" value="' + esc(ui.search) + '" autocomplete="off" /></div>' +
        '<button class="om3-ibtn om3-menu-btn" data-act="toggle-cats" title="分类"><i class="fa-solid fa-folder-tree"></i></button>' +
        '<button class="om3-ibtn" data-act="settings" title="设置"><i class="fa-solid fa-gear"></i></button>' +
        '<button class="om3-ibtn" data-act="theme" title="切换明暗主题"><i class="fa-solid ' + (ui.prefs.dark ? 'fa-sun' : 'fa-moon') + '"></i></button>' +
        '<button class="om3-ibtn" data-act="close" title="关闭"><i class="fa-solid fa-xmark"></i></button>';
    var inp = el.querySelector('#om3-search');
    inp.addEventListener('input', function () {
        ui.search = inp.value; syncLegacy();
        renderGrid(); renderTools();
    });
}

// ══════════════════════════════════════════════════════════
//  衣柜侧栏
// ══════════════════════════════════════════════════════════
function renderSide() {
    var el = $('#om3-side'); if (!el) return;
    var meta = loadMeta();
    var cur = S.getCurrent();
    var chars = S.listChars();
    var q = ui.charQuery.trim().toLowerCase();
    var favs = meta.charFavorites || [];
    var groups = meta.charGroups || {};
    var inGroup = {};
    Object.keys(groups).forEach(function (g) { (groups[g] || []).forEach(function (id) { inGroup[id] = g; }); });

    function stat(partKey) {
        var p = loadPartition(partKey);
        return { n: (p.outfits || []).length, a: (p.activeIds || []).length };
    }
    function row(c) {
        var st = stat(c.partKey);
        var isFav = favs.indexOf(c.id) !== -1;
        var on = cur.kind === 'char' && cur.charId === c.id;
        return '<div class="om3-w' + (on ? ' on' : '') + '" data-act="side-char" data-id="' + esc(c.id) + '" data-drop-w="1">' +
            '<span class="ico"><i class="fa-' + (isFav ? 'solid' : 'regular') + ' fa-user"></i></span>' +
            '<span class="nm">' + esc(c.name) + '</span>' +
            (st.a ? '<span class="dot" title="有 ' + st.a + ' 套已选"></span>' : '') +
            '<span class="ct">' + st.n + '</span>' +
            '<button class="more" data-act="side-more" data-id="' + esc(c.id) + '" title="更多"><i class="fa-solid fa-ellipsis"></i></button></div>';
    }
    function visible(c) { return !q || c.name.toLowerCase().indexOf(q) !== -1 || (inGroup[c.id] || '').toLowerCase().indexOf(q) !== -1; }
    function section(title, icon, list, key, groupName) {
        var vis = list.filter(visible);
        if (!vis.length && !(groupName && !q)) return '';
        var col = !!ui.collapsed[key];
        var h = '<div class="om3-gh' + (col ? ' col' : '') + '" data-act="group-toggle" data-key="' + esc(key) + '">' +
            '<i class="fa-solid fa-chevron-down ar"></i><i class="fa-solid ' + icon + '" style="font-size:11px"></i>' +
            '<span>' + esc(title) + '</span><span style="opacity:.6">' + vis.length + '</span>' +
            (groupName ? '<button class="om3-ibtn more" style="width:22px;height:22px;font-size:11px" data-act="group-more" data-group="' + esc(groupName) + '"><i class="fa-solid fa-ellipsis"></i></button>' : '') +
            '</div>';
        if (!col) h += vis.map(row).join('');
        return h;
    }

    var userAct = S.collectActive().filter(function (a) { return a.owner === 'User'; });
    var shared = stat('char:__shared__');

    var html =
        '<div class="om3-side-hd"><span>衣柜</span></div>' +
        '<div style="padding:0 8px">' +
        '<div class="om3-w' + (cur.kind === 'user' ? ' on' : '') + '" data-act="side-user">' +
        '<span class="ico"><i class="fa-solid fa-user-large"></i></span><span class="nm">User（你）</span>' +
        (userAct.length ? '<span class="dot" title="有已选穿搭"></span>' : '') + '</div>' +
        '<div class="om3-w' + (cur.kind === 'shared' ? ' on' : '') + '" data-act="side-shared" title="通用衣柜：自动用于当前聊天的角色，与单人衣柜互斥">' +
        '<span class="ico"><i class="fa-solid fa-globe"></i></span><span class="nm">通用衣柜</span>' +
        (shared.a ? '<span class="dot"></span>' : '') + '<span class="ct">' + shared.n + '</span></div>' +
        '</div><div class="om3-sep"></div>' +
        '<div class="om3-side-hd"><span>角色</span>' +
        '<button class="om3-ibtn" style="width:24px;height:24px;font-size:12px" data-act="char-add" title="添加角色"><i class="fa-solid fa-plus"></i></button></div>' +
        (chars.length > 4 ? '<div class="om3-side-search"><i class="fa-solid fa-magnifying-glass"></i><input class="om3-input" id="om3-charq" placeholder="搜索角色或分组" value="' + esc(ui.charQuery) + '" /></div>' : '') +
        '<div class="om3-side-list om3-scroll" id="om3-side-list">';

    if (!chars.length) {
        html += '<div class="om3-cat-empty">还没有角色衣柜。<br>点右上角 + 添加，名称需与角色卡名一致。</div>';
    } else {
        var favList = chars.filter(function (c) { return favs.indexOf(c.id) !== -1; });
        html += section('收藏', 'fa-star', favList, '__fav__');
        Object.keys(groups).forEach(function (g) {
            var list = chars.filter(function (c) { return (groups[g] || []).indexOf(c.id) !== -1; });
            html += section(g, 'fa-folder', list, 'g_' + g, g);
        });
        var rest = chars.filter(function (c) { return !inGroup[c.id] && favs.indexOf(c.id) === -1; });
        var hasOthers = favList.length || Object.keys(groups).length;
        html += section(hasOthers ? '未分组' : '全部角色', 'fa-folder-open', rest, '__rest__');
    }
    html += '</div>';
    el.innerHTML = html;

    var cq = el.querySelector('#om3-charq');
    if (cq) cq.addEventListener('input', function () {
        ui.charQuery = cq.value;
        var pos = cq.selectionStart;
        renderSide();
        var n = $('#om3-charq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    });
}

// ══════════════════════════════════════════════════════════
//  分类树
// ══════════════════════════════════════════════════════════
function renderCats() {
    var el = $('#om3-cats'); if (!el) return;
    var cur = S.getCurrent();
    var kind = ui.tab;
    var cats = S.catsOf(cur.part, kind);
    var cnt = S.catCounts(cur.part, kind);
    var sel = ui.sel[kind];
    var exp = ui.expanded[kind];

    var h = '<div class="om3-cats-hd"><span>' + S.KINDS[kind].label + '分类</span>' +
        '<button class="om3-ibtn" style="width:24px;height:24px;font-size:12px" data-act="cat-add" title="新建分类"><i class="fa-solid fa-plus"></i></button></div>' +
        '<div class="om3-cat-list om3-scroll">';
    h += '<div class="om3-c' + (sel.cat === '__all__' ? ' on' : '') + '" data-act="cat-select" data-cat="__all__"><span class="tw"></span><span class="nm">全部</span><span class="ct">' + cnt.all + '</span></div>';
    if (cats.length) {
        h += '<div class="om3-c' + (sel.cat === '__none__' ? ' on' : '') + '" data-act="cat-select" data-cat="__none__" data-drop-cat="" data-drop-sub=""><span class="tw"></span><span class="nm">未分类</span><span class="ct">' + cnt.none + '</span></div>';
    }
    cats.forEach(function (c) {
        var subs = c.children || [];
        var open = !!exp[c.name] || (sel.cat === c.name && !!sel.sub);
        var on = sel.cat === c.name && !sel.sub;
        h += '<div class="om3-c' + (on ? ' on' : '') + (open && subs.length ? ' open' : '') + '" draggable="true" data-act="cat-select" data-cat="' + esc(c.name) + '" data-drop-cat="' + esc(c.name) + '" data-drop-sub="" data-cat-drag="' + esc(c.name) + '">' +
            '<span class="tw" data-act="cat-toggle" data-cat="' + esc(c.name) + '">' + (subs.length ? '<i class="fa-solid fa-chevron-right"></i>' : '') + '</span>' +
            '<span class="nm">' + esc(c.name) + '</span><span class="ct">' + (cnt.byCat[c.name] || 0) + '</span>' +
            '<button class="more" data-act="cat-more" data-cat="' + esc(c.name) + '"><i class="fa-solid fa-ellipsis"></i></button></div>';
        if (open) {
            subs.forEach(function (sn) {
                var son = sel.cat === c.name && sel.sub === sn;
                h += '<div class="om3-c sub' + (son ? ' on' : '') + '" data-act="cat-select" data-cat="' + esc(c.name) + '" data-sub="' + esc(sn) + '" data-drop-cat="' + esc(c.name) + '" data-drop-sub="' + esc(sn) + '">' +
                    '<span class="nm">' + esc(sn) + '</span><span class="ct">' + (cnt.bySub[S.subKey(c.name, sn)] || 0) + '</span>' +
                    '<button class="more" data-act="cat-more" data-cat="' + esc(c.name) + '" data-sub="' + esc(sn) + '"><i class="fa-solid fa-ellipsis"></i></button></div>';
            });
        }
    });
    if (!cats.length) {
        h += '<div class="om3-cat-empty">还没有分类。<br>点右上角 + 新建；之后可把卡片<b>直接拖到分类上</b>归类。</div>';
    } else {
        h += '<div class="om3-cat-empty" style="padding-top:10px">提示：拖动卡片到分类即可归类；拖动分类可调整顺序。</div>';
    }
    h += '</div>';
    el.innerHTML = h;
}

// ══════════════════════════════════════════════════════════
//  条目筛选
// ══════════════════════════════════════════════════════════
function getVisibleItems() {
    var cur = S.getCurrent();
    var kind = ui.tab;
    var all = S.itemsOf(cur.part, kind);
    var sel = ui.sel[kind];
    var q = ui.search.trim().toLowerCase();
    var f = ui.flt;
    var activeSet = {};
    (cur.part.activeIds || []).forEach(function (id) { activeSet[id] = true; });

    var list = all.filter(function (o) {
        if (sel.cat === '__none__') { if (o.category) return false; }
        else if (sel.cat !== '__all__') {
            if (o.category !== sel.cat) return false;
            if (sel.sub && o.subCategory !== sel.sub) return false;
        }
        if (q) {
            var hay = ((o.name || '') + '\n' + (o.description || '') + '\n' + (o.category || '') + '\n' + (o.subCategory || '') + '\n' + (o.sceneTag || '')).toLowerCase();
            if (hay.indexOf(q) === -1) return false;
        }
        if (f.noCat && o.category) return false;
        if (f.noDesc && (o.description || '').trim()) return false;
        if (f.noImg && o.imageData) return false;
        if (kind === 'outfit') {
            if (f.noTag && (o.sceneTag || '').trim()) return false;
            if (f.onlyActive && !activeSet[o.id]) return false;
            if (f.onlyFav && !o.favorite) return false;
            if (f.tag && (o.sceneTag || '').trim() !== f.tag) return false;
        }
        return true;
    });

    var order = {};
    all.forEach(function (o, i) { order[o.id] = i; });
    list.sort(function (a, b) {
        if (ui.sort === 'name') return (a.name || '').localeCompare(b.name || '', 'zh-Hans-CN');
        if (ui.sort === 'new') return (b.createdAt || 0) - (a.createdAt || 0) || order[a.id] - order[b.id];
        if (ui.sort === 'old') return (a.createdAt || 0) - (b.createdAt || 0) || order[b.id] - order[a.id];
        var af = a.favorite ? 1 : 0, bf = b.favorite ? 1 : 0;
        if (af !== bf) return bf - af;
        return order[a.id] - order[b.id];
    });
    return list;
}

// ══════════════════════════════════════════════════════════
//  工具条 / 筛选条
// ══════════════════════════════════════════════════════════
function pathTitle() {
    var s = ui.sel[ui.tab];
    if (s.cat === '__all__') return '全部' + S.KINDS[ui.tab].label;
    if (s.cat === '__none__') return '未分类';
    return s.cat + (s.sub ? ' › ' + s.sub : '');
}

function activeFilterCount() {
    var f = ui.flt, n = 0;
    ['noCat', 'noTag', 'noDesc', 'noImg', 'onlyActive', 'onlyFav'].forEach(function (k) { if (f[k]) n++; });
    if (f.tag) n++;
    return n;
}

function renderTools() {
    var el = $('#om3-tools'); if (!el) return;
    var list = getVisibleItems();
    var kind = ui.tab;
    var unit = S.KINDS[kind].unit;
    if (ui.batch) {
        var n = state.batchSelected.length;
        el.innerHTML = '<div class="om3-tools om3-batchbar">' +
            '<div class="title">已选 ' + n + ' ' + unit + '<small>当前列表共 ' + list.length + '</small></div>' +
            '<button class="om3-btn sm" data-act="b-all">全选</button>' +
            '<button class="om3-btn sm" data-act="b-none">清除</button>' +
            '<div class="om3-spacer"></div>' +
            '<button class="om3-btn sm" data-act="b-cat"><i class="fa-solid fa-folder"></i>分类到…</button>' +
            '<button class="om3-btn sm" data-act="b-move"><i class="fa-solid fa-arrow-right-arrow-left"></i>移动/复制</button>' +
            (kind === 'outfit' ? '<button class="om3-btn sm" data-act="b-tag"><i class="fa-solid fa-tag"></i>标签</button>' : '') +
            '<button class="om3-btn sm" data-act="b-ai"><i class="fa-solid fa-wand-magic-sparkles"></i>AI</button>' +
            '<button class="om3-btn sm danger" data-act="b-del"><i class="fa-solid fa-trash"></i>删除</button>' +
            '<button class="om3-btn sm ghost" data-act="batch-toggle">完成</button></div>';
        return;
    }
    var fc = activeFilterCount();
    el.innerHTML = '<div class="om3-tools">' +
        '<div class="title">' + esc(pathTitle()) + '<small>' + list.length + ' ' + unit + (ui.search ? ' · 搜索中' : '') + '</small></div>' +
        '<div class="om3-spacer"></div>' +
        '<button class="om3-btn sm' + (ui.filtersOpen || fc ? ' on' : '') + '" data-act="filters"><i class="fa-solid fa-filter"></i>筛选' + (fc ? ' · ' + fc : '') + '</button>' +
        '<button class="om3-btn sm" data-act="sort"><i class="fa-solid fa-arrow-down-wide-short"></i>' + ({ default: '默认', new: '最新', old: '最早', name: '名称' }[ui.sort]) + '</button>' +
        '<button class="om3-btn sm" data-act="batch-toggle"><i class="fa-solid fa-list-check"></i>批量</button>' +
        '<button class="om3-btn sm" data-act="import-imgs" title="选择多张图片批量导入"><i class="fa-solid fa-images"></i>批量导入图片</button>' +
        '<button class="om3-btn primary" data-act="add"><i class="fa-solid fa-plus"></i>添加' + S.KINDS[kind].label + '</button></div>';
}

function renderFilters() {
    var el = $('#om3-filters'); if (!el) return;
    if (!ui.filtersOpen) { el.innerHTML = ''; return; }
    var f = ui.flt, kind = ui.tab;
    function chip(k, label) { return '<button class="om3-chip' + (f[k] ? ' on' : '') + '" data-act="flt" data-k="' + k + '">' + label + '</button>'; }
    var h = '<div class="om3-filterbar"><span class="lbl">显示：</span>' +
        chip('noCat', '未分类') + chip('noDesc', '无描述') + chip('noImg', '无图片') +
        (kind === 'outfit' ? chip('noTag', '无标签') + chip('onlyActive', '已选中') + chip('onlyFav', '已收藏') : '');
    if (kind === 'outfit') {
        var cur = S.getCurrent();
        var tags = [];
        (cur.part.outfits || []).forEach(function (o) { var t = (o.sceneTag || '').trim(); if (t && tags.indexOf(t) === -1) tags.push(t); });
        if (tags.length) {
            h += '<span class="lbl" style="margin-left:10px">场景标签：</span>' + tags.map(function (t) {
                return '<button class="om3-chip' + (f.tag === t ? ' on' : '') + '" data-act="flt-tag" data-tag="' + esc(t) + '">' + esc(t) + '</button>';
            }).join('');
        }
    }
    if (activeFilterCount()) h += '<button class="om3-btn sm ghost" data-act="flt-clear" style="margin-left:auto">清除筛选</button>';
    h += '</div>';
    el.innerHTML = h;
}

// ══════════════════════════════════════════════════════════
//  内容网格
// ══════════════════════════════════════════════════════════
var observer = null;

function renderGrid() {
    var area = $('#om3-grid'); if (!area) return;
    var cur = S.getCurrent();
    var kind = ui.tab;
    var list = getVisibleItems();
    var activeSet = {};
    (cur.part.activeIds || []).forEach(function (id) { activeSet[id] = true; });
    var selSet = {};
    state.batchSelected.forEach(function (id) { selSet[id] = true; });
    var scrollTop = area.scrollTop;

    var h = '<div class="om3-dropzone"><i class="fa-solid fa-cloud-arrow-up" style="margin-right:10px"></i>松开鼠标，批量导入图片</div>';
    h += '<div class="om3-grid">';
    if (!ui.batch) {
        h += '<div class="om3-add" data-act="add"><i class="fa-solid fa-plus"></i><span>添加' + S.KINDS[kind].label + '</span></div>';
    }
    list.forEach(function (o) {
        var on = kind === 'outfit' && !!activeSet[o.id];
        var sel = !!selSet[o.id];
        var kitN = 0;
        if (kind === 'outfit' && o.activeKitId) {
            S.ensureOutfitKits(o);
            var k = (o.kits || []).filter(function (x) { return x.id === o.activeKitId; })[0];
            if (k) kitN = (k.accIds || []).length;
        }
        var tagText = kind === 'outfit' ? (o.sceneTag || '').trim() : (o.category ? o.category + (o.subCategory ? ' › ' + o.subCategory : '') : '');
        h += '<div class="om3-card' + (on ? ' on' : '') + (sel ? ' sel' : '') + '" data-act="card" data-id="' + esc(o.id) + '" draggable="true">' +
            '<div class="om3-img">' +
            (o.imageData
                ? '<img data-lazy="' + esc(o.id) + '" alt="" decoding="async" />'
                : '<div class="om3-noimg"><b>' + esc(o.name) + '</b>' + ((o.description || '').trim() ? '<p>' + esc(o.description.trim()) + '</p>' : '<p>（无图片，点编辑添加）</p>') + '</div>') +
            (ui.batch ? '<div class="om3-chk"><i class="fa-solid fa-check"></i></div>' : (on ? '<div class="om3-badge"><i class="fa-solid fa-check"></i></div>' : '')) +
            (!ui.batch && o.favorite ? '<div class="om3-fav"><i class="fa-solid fa-star"></i></div>' : '') +
            (!ui.batch && kitN ? '<div class="om3-kitb"><i class="fa-solid fa-layer-group"></i> ' + kitN + ' 件</div>' : '') +
            (ui.batch ? '' : '<div class="om3-hover"><button data-act="card-edit" data-id="' + esc(o.id) + '" title="编辑"><i class="fa-solid fa-pen"></i></button>' +
                '<button data-act="card-more" data-id="' + esc(o.id) + '" title="更多"><i class="fa-solid fa-ellipsis"></i></button></div>') +
            '<div class="om3-grad"><div class="n">' + esc(o.name) + '</div>' + (tagText ? '<div class="t">' + esc(tagText) + '</div>' : '') + '</div>' +
            '</div></div>';
    });
    h += '</div>';
    if (!list.length) {
        var msg = ui.search ? '没有匹配「' + esc(ui.search) + '」的内容'
            : activeFilterCount() ? '没有符合筛选条件的内容'
            : ui.sel[kind].cat !== '__all__' ? '这个分类下还没有内容，把卡片拖进来或点「添加」'
            : '还没有' + S.KINDS[kind].label + '，点「添加」或把图片拖进来批量导入';
        h += '<div class="om3-empty"><i class="fa-solid ' + (kind === 'outfit' ? 'fa-shirt' : 'fa-gem') + '"></i><span>' + msg + '</span></div>';
    }
    area.innerHTML = h;
    area.scrollTop = scrollTop;
    lazyImages(area, cur, kind);
}

var loadedImgs = {};   // 已加载过的图片：重绘时直接同步显示，避免闪烁

function lazyImages(area, cur, kind) {
    if (observer) { observer.disconnect(); observer = null; }
    var imgs = area.querySelectorAll('img[data-lazy]');
    if (!imgs.length) return;
    function keyOf(o) { return cur.partKey + '|' + kind + '|' + o.id + '|' + o.imageData.length; }
    function load(img) {
        var id = img.getAttribute('data-lazy');
        var o = S.getItem(cur.part, kind, id);
        img.removeAttribute('data-lazy');
        if (!o || !o.imageData) return;
        var k = keyOf(o);
        if (loadedImgs[k]) img.classList.add('ld');
        img.onload = img.onerror = function () { loadedImgs[k] = true; img.classList.add('ld'); };
        img.src = o.imageData;
        if (img.complete && img.naturalWidth) { loadedImgs[k] = true; img.classList.add('ld'); }
    }
    var pending = [];
    imgs.forEach(function (img) {
        var o = S.getItem(cur.part, kind, img.getAttribute('data-lazy'));
        if (o && o.imageData && loadedImgs[keyOf(o)]) load(img); else pending.push(img);
    });
    if (!pending.length) return;
    if (!('IntersectionObserver' in window)) { pending.forEach(load); return; }
    observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
            if (e.isIntersecting) { load(e.target); observer.unobserve(e.target); }
        });
    }, { root: area, rootMargin: '500px 0px' });
    pending.forEach(function (i) { observer.observe(i); });
}

// ══════════════════════════════════════════════════════════
//  状态栏 + 已选详情
// ══════════════════════════════════════════════════════════
function injectInfo() {
    var m = loadMeta();
    var mode = { text: '文字', image: '图片', both: '文字+图片' }[m.mode] || '文字';
    var pos = { system: '系统提示末尾', context: '上下文末尾', user: '用户消息末尾' }[m.injectPosition] || '用户消息末尾';
    return mode + ' · ' + pos;
}

function renderStatus() {
    var el = $('#om3-status'); if (!el) return;
    var act = S.collectActive();
    var parts = {};
    act.forEach(function (a) { parts[a.owner] = (parts[a.owner] || 0) + 1; });
    var text = act.length
        ? Object.keys(parts).map(function (k) { return k + ' ' + parts[k] + ' 套'; }).join(' · ')
        : '当前没有选择任何穿搭（不会向 AI 注入）';
    el.innerHTML = '<span class="dot' + (act.length ? ' g' : '') + '"></span>' +
        '<span class="txt" data-act="status-toggle" title="查看 / 调整已选穿搭">' + (act.length ? '已选：' : '') + esc(text) + '</span>' +
        '<span class="inj" data-act="open-inject" title="点击修改注入设置"><i class="fa-solid fa-syringe" style="margin-right:5px"></i>' + esc(injectInfo()) + '</span>' +
        (act.length ? '<button class="om3-btn sm" data-act="clear-all">全部取消</button>' : '') +
        (ui.statusOpen ? statusPopHtml(act) : '');
}

function statusPopHtml(act) {
    var byOwner = {};
    act.forEach(function (a) { (byOwner[a.owner] = byOwner[a.owner] || []).push(a); });
    var h = '<div class="om3-pop"><div class="om3-pop-hd"><span>当前会注入给 AI 的穿搭</span>' +
        '<button class="om3-ibtn" data-act="status-toggle" style="width:26px;height:26px"><i class="fa-solid fa-xmark"></i></button></div>' +
        '<div class="om3-pop-body om3-scroll">';
    if (!act.length) h += '<div class="om3-hint" style="padding:14px 4px">还没有选择。在任意衣柜里点击穿搭卡片即可选中，再点一次取消。</div>';
    Object.keys(byOwner).forEach(function (owner) {
        h += '<div class="om3-own"><h4>' + esc(owner) + (byOwner[owner].length > 1 ? '（衣柜模式：AI 按场景标签选择）' : '') + '</h4>';
        byOwner[owner].forEach(function (a) {
            var o = a.outfit;
            S.ensureOutfitKits(o);
            var kitSel = '';
            if ((o.kits || []).length) {
                kitSel = '<select class="om3-select" data-act-change="kit" data-pk="' + esc(a.partKey) + '" data-id="' + esc(o.id) + '"><option value="">不用套装</option>' +
                    o.kits.map(function (k) { return '<option value="' + esc(k.id) + '"' + (o.activeKitId === k.id ? ' selected' : '') + '>' + esc(k.name) + '</option>'; }).join('') + '</select>';
            }
            h += '<div class="om3-act">' + (o.imageData ? '<img class="th" src="' + esc(o.imageData) + '" alt="" />' : '<span class="th"></span>') +
                '<div class="nm">' + esc(o.name) + '<small>' + esc(o.sceneTag || '无场景标签') + '</small></div>' + kitSel +
                '<button class="om3-ibtn" style="width:26px;height:26px" data-act="deact" data-pk="' + esc(a.partKey) + '" data-id="' + esc(o.id) + '" title="取消选择"><i class="fa-solid fa-xmark"></i></button></div>';
        });
        h += '</div>';
    });
    return h + '</div></div>';
}

// ══════════════════════════════════════════════════════════
//  事件
// ══════════════════════════════════════════════════════════
function afterActiveChange() {
    if (fn.updateBtn) fn.updateBtn();
    preResolveActiveImages();
}

function bindEvents() {
    root.addEventListener('click', onClick);
    root.addEventListener('contextmenu', onContext);
    root.addEventListener('change', onChange);
    root.addEventListener('dragstart', onDragStart);
    root.addEventListener('dragend', onDragEnd);
    root.addEventListener('dragover', onDragOver);
    root.addEventListener('dragleave', onDragLeave);
    root.addEventListener('drop', onDrop);
    document.addEventListener('keydown', onKey, true);
}

function onKey(e) {
    if (!root) return;
    var t = e.target;
    var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (e.key === 'Escape') {
        if (root.querySelector('.om3-dlg-overlay') || root.querySelector('.om-sheet-overlay') || root.querySelector('.om-modal')) return;
        if (document.querySelector('.om3-menu')) { closeMenu(); e.stopPropagation(); return; }
        if (isSettingsOpen()) { closeSettings(); e.stopPropagation(); return; }
        if (isEditorOpen()) { closeEditor(); e.stopPropagation(); return; }
        if (ui.statusOpen) { ui.statusOpen = false; renderStatus(); e.stopPropagation(); return; }
        if (ui.batch) { toggleBatch(false); e.stopPropagation(); return; }
        if (typing) { t.blur(); e.stopPropagation(); }
        return;
    }
    if (!typing && e.key === '/' && !isSettingsOpen()) {
        var s = $('#om3-search'); if (s) { e.preventDefault(); s.focus(); }
    }
}

var A = {};

function onClick(e) {
    var el = e.target.closest('[data-act]');
    if (!el || !root.contains(el)) {
        if (ui.statusOpen && !e.target.closest('.om3-pop')) { ui.statusOpen = false; renderStatus(); }
        return;
    }
    var h = A[el.dataset.act];
    if (h) h(el, e);
}

function onChange(e) {
    var el = e.target.closest('[data-act-change]');
    if (!el) return;
    if (el.dataset.actChange === 'kit') {
        var pk = el.dataset.pk, id = el.dataset.id;
        var part = loadPartition(pk);
        var o = S.getItem(part, 'outfit', id);
        if (!o) return;
        o.activeKitId = el.value || null;
        S.save({ partKey: pk, part: part });
        afterActiveChange();
        refreshContent();
    }
}

function onContext(e) {
    var card = e.target.closest('.om3-card');
    if (!card) return;
    e.preventDefault();
    openItemMenu(card.dataset.id, { x: e.clientX, y: e.clientY });
}

// ── 视图切换 ──
function resetSelection() {
    ui.sel = { outfit: { cat: '__all__', sub: '' }, acc: { cat: '__all__', sub: '' } };
    ui.flt = { noCat: false, noTag: false, noDesc: false, noImg: false, onlyActive: false, onlyFav: false, tag: '' };
    ui.search = ''; ui.batch = false; state.batchSelected = [];
    closeEditor(true);
}

function switchWardrobe(kind, id) {
    if (kind === 'user') S.selectUser(); else S.selectChar(id);
    resetSelection();
    root.classList.remove('show-side');
    refreshAll();
}

A['side-user'] = function () { switchWardrobe('user'); };
A['side-shared'] = function () { switchWardrobe('shared', S.SHARED_CHAR_KEY); };
A['side-char'] = function (el) { switchWardrobe('char', el.dataset.id); };
A['toggle-side'] = function () { root.classList.toggle('show-side'); root.classList.remove('show-cats'); };
A['toggle-cats'] = function () { root.classList.toggle('show-cats'); root.classList.remove('show-side'); };
A['tab'] = function (el) {
    if (ui.tab === el.dataset.v) return;
    ui.tab = el.dataset.v; ui.batch = false; state.batchSelected = [];
    closeEditor(true);
    refreshAll();
};
A['close'] = function () { closeApp(); };
A['theme'] = function () { ui.prefs.dark = !ui.prefs.dark; savePrefs(); applyTheme(); renderTop(); };
A['settings'] = function () { openSettings(host(), 'inject'); };
A['open-inject'] = function () { openSettings(host(), 'inject'); };

A['group-toggle'] = function (el, e) {
    if (e.target.closest('[data-act="group-more"]')) return;
    var k = el.dataset.key; ui.collapsed[k] = !ui.collapsed[k]; renderSide();
};

// ── 角色 ──
A['char-add'] = function () {
    askText({ title: '添加角色衣柜', message: '名称建议与角色卡名一致，方便识别。', placeholder: '角色名' }).then(function (name) {
        if (!name) return;
        var r = S.addChar(name);
        if (!r.ok) { toast(r.msg, true); return; }
        resetSelection(); refreshAll(); toast('✅ 已添加角色「' + name + '」');
    });
};

A['side-more'] = function (el, e) {
    e.stopPropagation();
    var id = el.dataset.id;
    var ch = S.findChar(id); if (!ch) return;
    var favs = loadMeta().charFavorites || [];
    var isFav = favs.indexOf(id) !== -1;
    var groups = S.listGroups();
    var curG = S.charGroupOf(id);
    var items = [
        { label: isFav ? '取消收藏' : '收藏', icon: isFav ? 'fa-star' : 'fa-star', onClick: function () { S.toggleCharFav(id); renderSide(); } },
        { label: '重命名', icon: 'fa-pen', onClick: function () {
            askText({ title: '重命名角色', value: ch.name }).then(function (n) {
                if (!n) return;
                var r = S.renameChar(id, n); if (!r.ok) return toast(r.msg, true);
                refreshAll(); toast('已重命名');
            });
        } },
        { divider: true },
        { header: '移入分组' }
    ];
    groups.forEach(function (g) {
        items.push({ label: g, icon: 'fa-folder', checked: g === curG, onClick: function () { S.moveCharToGroup(id, g); renderSide(); } });
    });
    items.push({ label: '新建分组…', icon: 'fa-folder-plus', onClick: function () {
        askText({ title: '新建分组', placeholder: '如：总裁类 / 校园类' }).then(function (g) {
            if (!g) return;
            if (groups.indexOf(g) !== -1) return toast('分组已存在', true);
            var r = S.moveCharToGroup(id, g); if (!r.ok) return toast(r.msg, true);
            renderSide();
        });
    } });
    if (curG) items.push({ label: '移出分组', icon: 'fa-folder-minus', onClick: function () { S.moveCharToGroup(id, ''); renderSide(); } });
    items.push({ divider: true });
    items.push({ label: '删除此角色衣柜', icon: 'fa-trash', danger: true, onClick: function () {
        var st = S.charStats(ch.partKey);
        askConfirm({ title: '删除「' + ch.name + '」？', message: '将同时删除其中的 ' + st.outfits + ' 套穿搭和 ' + st.accessories + ' 件单品，无法撤销。', okText: '删除', danger: true }).then(function (ok) {
            if (!ok) return;
            S.deleteChar(id); resetSelection(); refreshAll(); toast('已删除角色「' + ch.name + '」');
        });
    } });
    popMenu(el, items, { alignRight: false });
};

A['group-more'] = function (el, e) {
    e.stopPropagation();
    var g = el.dataset.group;
    popMenu(el, [
        { label: '重命名分组', icon: 'fa-pen', onClick: function () {
            askText({ title: '重命名分组', value: g }).then(function (n) {
                if (!n) return;
                var r = S.renameGroup(g, n); if (!r.ok) return toast(r.msg, true);
                if (ui.collapsed['g_' + g] !== undefined) { ui.collapsed['g_' + n] = ui.collapsed['g_' + g]; delete ui.collapsed['g_' + g]; }
                renderSide();
            });
        } },
        { label: '解散分组（保留角色）', icon: 'fa-folder-minus', onClick: function () { S.deleteGroup(g, false); renderSide(); toast('已解散分组「' + g + '」'); } },
        { label: '删除分组及其中角色…', icon: 'fa-trash', danger: true, onClick: function () {
            askConfirm({ title: '删除分组「' + g + '」及组内所有角色衣柜？', message: '无法撤销。', okText: '全部删除', danger: true }).then(function (ok) {
                if (!ok) return;
                var n = S.deleteGroup(g, true); resetSelection(); refreshAll(); toast('已删除 ' + n + ' 个角色衣柜');
            });
        } }
    ]);
};

// ── 预设 ──
A['preset-menu'] = function (el) {
    var meta = loadMeta();
    var presets = S.listPresets();
    var items = [{ header: 'User 预设（多套独立的 User 衣柜）' },
        { label: '默认衣柜', icon: 'fa-bookmark', checked: !meta.activePresetId, onClick: function () { S.switchPreset(null); resetSelection(); refreshAll(); afterActiveChange(); } }];
    presets.forEach(function (p) {
        items.push({ label: p.name, icon: 'fa-bookmark', checked: meta.activePresetId === p.id, onClick: function () { S.switchPreset(p.id); resetSelection(); refreshAll(); afterActiveChange(); } });
    });
    items.push({ divider: true });
    items.push({ label: '新建空白预设…', icon: 'fa-plus', onClick: function () {
        askText({ title: '新建空白预设', placeholder: '预设名称' }).then(function (n) {
            if (!n) return;
            var r = S.createPreset(n, false); if (!r.ok) return toast(r.msg, true);
            resetSelection(); refreshAll(); afterActiveChange(); toast('✨ 已创建并切换到「' + n + '」');
        });
    } });
    items.push({ label: '复制当前衣柜为新预设…', icon: 'fa-copy', onClick: function () {
        askText({ title: '复制当前衣柜为新预设', placeholder: '预设名称', value: S.currentPresetName() + ' 副本' }).then(function (n) {
            if (!n) return;
            var r = S.createPreset(n, true); if (!r.ok) return toast(r.msg, true);
            resetSelection(); refreshAll(); afterActiveChange(); toast('✨ 已复制为「' + n + '」');
        });
    } });
    if (meta.activePresetId) {
        var id = meta.activePresetId;
        items.push({ label: '重命名当前预设…', icon: 'fa-pen', onClick: function () {
            askText({ title: '重命名预设', value: S.currentPresetName() }).then(function (n) {
                if (!n) return;
                var r = S.renamePreset(id, n); if (!r.ok) return toast(r.msg, true);
                renderTop();
            });
        } });
        items.push({ label: '删除当前预设…', icon: 'fa-trash', danger: true, onClick: function () {
            askConfirm({ title: '删除预设「' + S.currentPresetName() + '」？', message: '预设内的穿搭和单品会一并删除，无法撤销。', okText: '删除', danger: true }).then(function (ok) {
                if (!ok) return;
                S.deletePreset(id); resetSelection(); refreshAll(); afterActiveChange(); toast('已删除预设');
            });
        } });
    }
    popMenu(el, items);
};

// ── 分类 ──
A['cat-select'] = function (el, e) {
    if (e.target.closest('[data-act="cat-more"]')) return;
    var kind = ui.tab;
    var cat = el.dataset.cat, sub = el.dataset.sub || '';
    ui.sel[kind] = { cat: cat, sub: sub };
    if (cat !== '__all__' && cat !== '__none__' && !sub) {
        var c = S.findCat(S.getCurrent().part, kind, cat);
        if (c && (c.children || []).length) ui.expanded[kind][cat] = true;
    }
    root.classList.remove('show-cats');
    refreshContent();
};
A['cat-toggle'] = function (el, e) {
    e.stopPropagation();
    var kind = ui.tab, cat = el.dataset.cat;
    ui.expanded[kind][cat] = !ui.expanded[kind][cat];
    renderCats();
};
A['cat-add'] = function () {
    var cur = S.getCurrent(), kind = ui.tab;
    askText({ title: '新建' + S.KINDS[kind].label + '分类', placeholder: kind === 'outfit' ? '如：日常 / 正装 / 睡衣' : '如：发型 / 饰品 / 美甲' }).then(function (n) {
        if (!n) return;
        var r = S.addCategory(cur.part, kind, n); if (!r.ok) return toast(r.msg, true);
        S.save(cur); ui.sel[kind] = { cat: n, sub: '' }; refreshContent();
    });
};
A['cat-more'] = function (el, e) {
    e.stopPropagation();
    var cur = S.getCurrent(), kind = ui.tab;
    var cat = el.dataset.cat, sub = el.dataset.sub || '';
    var items = [];
    if (!sub) {
        items.push({ label: '重命名', icon: 'fa-pen', onClick: function () {
            askText({ title: '重命名分类', value: cat }).then(function (n) {
                if (!n) return;
                var r = S.renameCategory(cur.part, kind, cat, n); if (!r.ok) return toast(r.msg, true);
                if (ui.sel[kind].cat === cat) ui.sel[kind].cat = n;
                if (ui.expanded[kind][cat]) { ui.expanded[kind][n] = true; delete ui.expanded[kind][cat]; }
                S.save(cur); refreshContent();
            });
        } });
        items.push({ label: '添加子分类', icon: 'fa-folder-plus', onClick: function () {
            askText({ title: '在「' + cat + '」下添加子分类' }).then(function (n) {
                if (!n) return;
                var r = S.addSubCategory(cur.part, kind, cat, n); if (!r.ok) return toast(r.msg, true);
                ui.expanded[kind][cat] = true; S.save(cur); refreshContent();
            });
        } });
        items.push({ divider: true });
        items.push({ label: '删除分类', icon: 'fa-trash', danger: true, onClick: function () {
            var n = (S.catCounts(cur.part, kind).byCat[cat] || 0);
            askConfirm({ title: '删除分类「' + cat + '」？', message: n ? '其中的 ' + n + ' 项不会被删除，会变为「未分类」。' : '', okText: '删除', danger: true }).then(function (ok) {
                if (!ok) return;
                S.deleteCategory(cur.part, kind, cat);
                if (ui.sel[kind].cat === cat) ui.sel[kind] = { cat: '__all__', sub: '' };
                S.save(cur); refreshContent();
            });
        } });
    } else {
        items.push({ label: '重命名', icon: 'fa-pen', onClick: function () {
            askText({ title: '重命名子分类', value: sub }).then(function (n) {
                if (!n) return;
                var r = S.renameSubCategory(cur.part, kind, cat, sub, n); if (!r.ok) return toast(r.msg, true);
                if (ui.sel[kind].cat === cat && ui.sel[kind].sub === sub) ui.sel[kind].sub = n;
                S.save(cur); refreshContent();
            });
        } });
        items.push({ label: '删除子分类', icon: 'fa-trash', danger: true, onClick: function () {
            S.deleteSubCategory(cur.part, kind, cat, sub);
            if (ui.sel[kind].cat === cat && ui.sel[kind].sub === sub) ui.sel[kind].sub = '';
            S.save(cur); refreshContent(); toast('已删除子分类，其中内容保留在「' + cat + '」');
        } });
    }
    popMenu(el, items);
};

// ── 筛选 / 排序 ──
A['filters'] = function () { ui.filtersOpen = !ui.filtersOpen; renderFilters(); renderTools(); };
A['flt'] = function (el) { ui.flt[el.dataset.k] = !ui.flt[el.dataset.k]; refreshContent(); };
A['flt-tag'] = function (el) { ui.flt.tag = ui.flt.tag === el.dataset.tag ? '' : el.dataset.tag; refreshContent(); };
A['flt-clear'] = function () {
    ui.flt = { noCat: false, noTag: false, noDesc: false, noImg: false, onlyActive: false, onlyFav: false, tag: '' };
    refreshContent();
};
A['sort'] = function (el) {
    function it(v, l) { return { label: l, checked: ui.sort === v, onClick: function () { ui.sort = v; renderTools(); renderGrid(); } }; }
    popMenu(el, [it('default', '默认（收藏优先）'), it('new', '最新添加'), it('old', '最早添加'), it('name', '按名称')]);
};

// ── 添加 / 导入 ──
function defaultsForNew() {
    var s = ui.sel[ui.tab];
    if (s.cat === '__all__' || s.cat === '__none__') return { category: '', subCategory: '' };
    return { category: s.cat, subCategory: s.sub || '' };
}
A['add'] = function () { openEditor(host(), ui.tab, null, defaultsForNew()); };

A['import-imgs'] = function () {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
    inp.addEventListener('change', function () {
        var files = Array.prototype.filter.call(inp.files || [], function (f) { return /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name); });
        if (!files.length) return toast('未选择图片', true);
        importFiles(files);
    });
    inp.click();
};

function importFiles(files) {
    syncLegacy();
    if (ui.tab === 'outfit') {
        if (fn.openBatchImportModal) fn.openBatchImportModal(files);
    } else {
        var d = defaultsForNew();
        if (fn.openAccBatchImportModal) fn.openAccBatchImportModal(files, d.category, d.subCategory);
    }
}

// ── 卡片 ──
A['card'] = function (el) {
    var id = el.dataset.id;
    if (ui.batch) { toggleSelected(id, el); return; }
    if (ui.tab === 'acc') { openEditor(host(), 'acc', id); return; }
    var cur = S.getCurrent();
    var o = S.getItem(cur.part, 'outfit', id);
    var nowOn = S.toggleActive(id);
    afterActiveChange();
    if (ui.flt.onlyActive) renderGrid();
    else updateCardActive(el, nowOn);   // 原地更新，避免整页图片重载闪烁
    renderStatus(); renderSide();
    if (o) toast(nowOn ? '✅ 已选：' + o.name : '已取消：' + o.name);
};
A['card-edit'] = function (el) { openEditor(host(), ui.tab, el.dataset.id); };
A['card-more'] = function (el, e) { e.stopPropagation(); openItemMenu(el.dataset.id, el, true); };

function updateCardActive(card, on) {
    card.classList.toggle('on', on);
    var img = card.querySelector('.om3-img');
    var badge = card.querySelector('.om3-badge');
    if (on && !badge && img) {
        var b = document.createElement('div');
        b.className = 'om3-badge'; b.innerHTML = '<i class="fa-solid fa-check"></i>';
        img.insertBefore(b, img.firstChild.nextSibling || null);
    } else if (!on && badge) badge.remove();
}

function toggleSelected(id, cardEl) {
    var i = state.batchSelected.indexOf(id);
    if (i === -1) state.batchSelected.push(id); else state.batchSelected.splice(i, 1);
    if (cardEl) cardEl.classList.toggle('sel', i === -1);
    renderTools();
}

function openItemMenu(id, anchor, right) {
    var cur = S.getCurrent(), kind = ui.tab;
    var o = S.getItem(cur.part, kind, id); if (!o) return;
    var items = [{ label: '编辑', icon: 'fa-pen', onClick: function () { openEditor(host(), kind, id); } }];
    if (kind === 'outfit') {
        items.push({ label: o.favorite ? '取消收藏' : '收藏', icon: 'fa-star', onClick: function () { o.favorite = !o.favorite; S.save(cur); renderGrid(); } });
        if (o.imageData) items.push({ label: '查看大图', icon: 'fa-expand', onClick: function () {
            var withImg = S.itemsOf(cur.part, 'outfit').filter(function (x) { return !!x.imageData; });
            if (fn.openLightbox) fn.openLightbox(withImg, id);
        } });
    }
    items.push({ label: '复制一份', icon: 'fa-copy', onClick: function () { S.duplicateItem(cur, kind, id); refreshContent(); toast('已复制'); } });
    items.push({ divider: true });
    items.push({ label: '移到分类…', icon: 'fa-folder-open', onClick: function () { pickCategory(anchor && anchor.getBoundingClientRect ? anchor : anchor, [id]); } });
    items.push({ label: '移动/复制到其他衣柜…', icon: 'fa-arrow-right-arrow-left', onClick: function () {
        syncLegacy();
        var cb = function () { state.batchSelected = []; refreshAll(); };
        if (kind === 'outfit') fn.openMoveToPanel([id], cb); else fn.openAccMoveToPanel([id], cb);
    } });
    items.push({ divider: true });
    items.push({ label: '删除', icon: 'fa-trash', danger: true, onClick: function () {
        askConfirm({ title: '删除「' + o.name + '」？', message: kind === 'acc' ? '它也会从所有套装中移除。' : '', okText: '删除', danger: true }).then(function (ok) {
            if (!ok) return;
            S.deleteItems(cur, kind, [id]);
            if (isEditorOpen() && currentEditorId() === id) closeEditor(true);
            afterActiveChange(); refreshAll(); toast('已删除');
        });
    } });
    popMenu(anchor, items, { alignRight: !!right });
}

// 选择分类（单击后立即应用）
function pickCategory(anchor, ids) {
    var cur = S.getCurrent(), kind = ui.tab;
    var cats = S.catsOf(cur.part, kind);
    var items = [{ header: '移到分类' }, { label: '未分类', icon: 'fa-inbox', onClick: function () { applyCat(ids, '', ''); } }];
    cats.forEach(function (c) {
        items.push({ label: c.name, icon: 'fa-folder', onClick: function () { applyCat(ids, c.name, ''); } });
        (c.children || []).forEach(function (sn) {
            items.push({ label: '　↳ ' + sn, icon: '', onClick: function () { applyCat(ids, c.name, sn); } });
        });
    });
    if (!cats.length) items.push({ label: '还没有分类，请先在左侧新建', disabled: true });
    popMenu(anchor, items);
}

function applyCat(ids, cat, sub) {
    var cur = S.getCurrent(), kind = ui.tab;
    var n = S.moveItemsToCategory(cur.part, kind, ids, cat, sub);
    S.save(cur);
    state.batchSelected = state.batchSelected.filter(function (id) { return ids.indexOf(id) === -1; });
    toast('✅ 已将 ' + n + ' 项移到' + (cat ? '「' + cat + (sub ? ' › ' + sub : '') + '」' : '未分类'));
    refreshContent();
}

// ── 批量 ──
function toggleBatch(on) {
    ui.batch = on === undefined ? !ui.batch : !!on;
    state.batchSelected = [];
    if (ui.batch) closeEditor(true);
    syncLegacy();
    renderTools(); renderGrid();
}
A['batch-toggle'] = function () { toggleBatch(); };
A['b-all'] = function () { state.batchSelected = getVisibleItems().map(function (o) { return o.id; }); renderTools(); renderGrid(); };
A['b-none'] = function () { state.batchSelected = []; renderTools(); renderGrid(); };

function needSel() {
    if (!state.batchSelected.length) { toast('请先选择内容', true); return false; }
    return true;
}
A['b-cat'] = function (el) { if (needSel()) pickCategory(el, state.batchSelected.slice()); };
A['b-move'] = function () {
    if (!needSel()) return;
    syncLegacy();
    var cb = function () { state.batchSelected = []; ui.batch = false; refreshAll(); };
    if (ui.tab === 'outfit') fn.openMoveToPanel(state.batchSelected.slice(), cb); else fn.openAccMoveToPanel(state.batchSelected.slice(), cb);
};
A['b-tag'] = function () {
    if (!needSel()) return;
    fn.openBatchTagPanel(state.batchSelected.slice(), function () { refreshContent(); });
};
A['b-del'] = function () {
    if (!needSel()) return;
    var cur = S.getCurrent(), kind = ui.tab, ids = state.batchSelected.slice();
    askConfirm({ title: '删除选中的 ' + ids.length + ' 项？', message: '无法撤销。', okText: '删除', danger: true }).then(function (ok) {
        if (!ok) return;
        S.deleteItems(cur, kind, ids);
        state.batchSelected = []; afterActiveChange(); refreshAll(); toast('已删除 ' + ids.length + ' 项');
    });
};
A['b-ai'] = function (el) {
    if (!needSel()) return;
    var ids = state.batchSelected.slice();
    var m = loadMeta();
    var hasApi = !!(m.apiVision.endpoint && m.apiVision.key && m.apiVision.model);
    if (!hasApi) { toast('请先在 设置 → 图片识别 中配置 API', true); openSettings(host(), 'api'); return; }
    syncLegacy();
    var items = [{ label: '生成描述' + (ui.tab === 'outfit' ? '（可同时分类）' : ''), icon: 'fa-align-left', onClick: function () {
        if (ui.tab === 'outfit') fn.openBatchDescModal(ids); else fn.openAccBatchDescModal(ids);
    } }];
    if (ui.tab === 'outfit') {
        items.push({ label: '仅自动分类', icon: 'fa-folder-tree', onClick: function () {
            toast('AI 分类中，请稍候…');
            batchClassifyOutfits(ids, {}, function () {}, function (err, okN) {
                if (err) return toast('分类失败：' + err, true);
                toast('✅ 已自动分类 ' + (okN || 0) + ' 项'); refreshContent();
            });
        } });
    }
    popMenu(el, items);
};

// ── 状态栏 ──
A['status-toggle'] = function () { ui.statusOpen = !ui.statusOpen; renderStatus(); };
A['clear-all'] = function () {
    askConfirm({ title: '取消所有已选穿搭？', okText: '全部取消' }).then(function (ok) {
        if (!ok) return;
        S.clearAllActive(); afterActiveChange(); ui.statusOpen = false; refreshAll(); toast('已取消全部选择');
    });
};
A['deact'] = function (el) {
    S.deactivateIn(el.dataset.pk, el.dataset.id);
    afterActiveChange(); refreshAll();
};

// ══════════════════════════════════════════════════════════
//  拖拽
// ══════════════════════════════════════════════════════════
function onDragStart(e) {
    var catRow = e.target.closest && e.target.closest('[data-cat-drag]');
    if (catRow) {
        ui.dragCat = catRow.dataset.catDrag;
        catRow.classList.add('dragging');
        try { e.dataTransfer.setData('text/plain', 'cat:' + ui.dragCat); e.dataTransfer.effectAllowed = 'move'; } catch (x) {}
        return;
    }
    var card = e.target.closest && e.target.closest('.om3-card');
    if (!card) return;
    var id = card.dataset.id;
    ui.dragIds = ui.batch && state.batchSelected.indexOf(id) !== -1 ? state.batchSelected.slice() : [id];
    card.classList.add('dragging');
    try { e.dataTransfer.setData('text/plain', 'items:' + ui.dragIds.length); e.dataTransfer.effectAllowed = 'move'; } catch (x) {}
}
function clearDragMarks() {
    ui.dragIds = null; ui.dragCat = null;
    root.querySelectorAll('.dragging,.drop,.dline').forEach(function (n) { n.classList.remove('dragging', 'drop', 'dline'); });
}
function onDragEnd() { clearDragMarks(); }

function hasFiles(e) {
    var t = e.dataTransfer && e.dataTransfer.types;
    return t && (Array.prototype.indexOf.call(t, 'Files') !== -1);
}

function onDragOver(e) {
    if (hasFiles(e) && e.target.closest('.om3-grid-area')) {
        e.preventDefault();
        $('#om3-grid').classList.add('filedrag');
        return;
    }
    var tgt = e.target.closest('[data-drop-cat]');
    if (ui.dragIds && tgt) {
        e.preventDefault();
        root.querySelectorAll('.om3-c.drop').forEach(function (n) { if (n !== tgt) n.classList.remove('drop'); });
        tgt.classList.add('drop');
    } else if (ui.dragCat && tgt && tgt.dataset.catDrag && tgt.dataset.catDrag !== ui.dragCat) {
        e.preventDefault();
        root.querySelectorAll('.om3-c.dline').forEach(function (n) { if (n !== tgt) n.classList.remove('dline'); });
        tgt.classList.add('dline');
    }
}
function onDragLeave(e) {
    var g = $('#om3-grid');
    if (g && !g.contains(e.relatedTarget)) g.classList.remove('filedrag');
    var tgt = e.target.closest && e.target.closest('.om3-c');
    if (tgt && !tgt.contains(e.relatedTarget)) tgt.classList.remove('drop', 'dline');
}
function onDrop(e) {
    var g = $('#om3-grid'); if (g) g.classList.remove('filedrag');
    if (hasFiles(e) && e.target.closest('.om3-grid-area')) {
        e.preventDefault();
        var files = Array.prototype.filter.call(e.dataTransfer.files || [], function (f) { return /^image\//.test(f.type); });
        if (files.length) importFiles(files); else toast('请拖入图片文件', true);
        return;
    }
    var tgt = e.target.closest('[data-drop-cat]');
    if (!tgt) return clearDragMarks();
    e.preventDefault();
    var cur = S.getCurrent(), kind = ui.tab;
    if (ui.dragIds) {
        var ids = ui.dragIds.slice();
        clearDragMarks();
        var cat = tgt.dataset.dropCat, sub = tgt.dataset.dropSub || '';
        applyCat(ids, cat, sub);
    } else if (ui.dragCat && tgt.dataset.catDrag) {
        var from = ui.dragCat, to = tgt.dataset.catDrag;
        clearDragMarks();
        if (S.reorderCategory(cur.part, kind, from, to)) { S.save(cur); renderCats(); }
    } else clearDragMarks();
}

// ══════════════════════════════════════════════════════════
//  与编辑器 / 设置页共享的宿主接口
// ══════════════════════════════════════════════════════════
function host() {
    return {
        root: root,
        main: $('#om3-main'),
        body: $('.om3-app'),
        refresh: refreshAll,
        refreshContent: refreshContent,
        afterActiveChange: afterActiveChange,
        syncLegacy: syncLegacy,
        getTab: function () { return ui.tab; },
        applyTheme: applyTheme,
        prefs: ui.prefs,
        savePrefs: savePrefs,
        accents: ACCENTS
    };
}

// ══════════════════════════════════════════════════════════
//  注册到旧的共享桥（让仍在使用的旧弹窗继续工作）
// ══════════════════════════════════════════════════════════
export function registerV3Fn() {
    fn.openPopup = openApp;
    fn.closePopup = closeApp;
    fn.renderGrid = function () { if (root) { syncLegacy(); renderGrid(); renderTools(); renderTop(); } };
    fn.renderCatbar = function () { if (root) { syncLegacy(); renderCats(); } };
    fn.renderAccCatbar = fn.renderCatbar;
    fn.renderViewbar = function () { if (root) { renderTop(); renderSide(); } };
    fn.renderBottomStatus = function () { if (root) renderStatus(); };
    fn.closeDetailPanel = function () { ui.statusOpen = false; if (root) renderStatus(); };
    fn.preResolveActiveImages = preResolveActiveImages;
    fn.openEditSheet = function (o, cat, sub) { if (!root) return; ui.tab = 'outfit'; openEditor(host(), 'outfit', o ? o.id : null, { category: cat || '', subCategory: sub || '' }); };
    fn.openAccEditSheet = function (o, cat) { if (!root) return; ui.tab = 'acc'; openEditor(host(), 'acc', o ? o.id : null, { category: cat || '', subCategory: '' }); };
    fn.openSettingsSheet = function () { if (root) openSettings(host(), 'inject'); };
    fn.openPresetsSheet = function () { var b = $('[data-act="preset-menu"]'); if (b) b.click(); };
    fn.openCatsSheet = function () { if (root) { root.classList.add('show-cats'); } };
    fn.openContextMenu = function (o) { if (o) openEditor(host(), 'outfit', o.id); };
    fn.openAccContextMenu = function (o) { if (o) openEditor(host(), 'acc', o.id); };
    // 旧的套装草稿机制已由编辑抽屉里的「套装」区块取代，这里保留空实现以防旧代码调用
    fn.draftHasAcc = function () { return false; };
    fn.toggleDraftAcc = function () {};
    fn.outfitsInternalClearKitDraft = function () {};
    fn.outfitsInternalIsCurrentKitFocus = function () { return false; };
    fn.outfitsInternalSetKitFocus = function () {};
    fn.outfitsInternalEnsureKitFocusForAccMode = function () {};
    fn.outfitsInternalToggleDisabledAcc = function () {};
    fn.outfitsInternalSaveFocusedKitDraft = function () {};
    fn.outfitsInternalRefreshDetailPanel = function () {};
    fn.accessoriesInternalUpdateBatchButtonState = function () {};
}
