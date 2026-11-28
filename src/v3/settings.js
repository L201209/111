// ── 穿搭管理器 v3 · 设置页 ─────────────────────────────────
// 分页式：注入 / 提示词模板 / 图片识别 / 外观 / 数据 / 关于。
// 所有选项即改即存；提示词模板全部沿用原插件的默认值，可一键恢复。

import { esc, toast, genId } from '../utils.js';
import { fn } from '../bridge.js';
import { loadMeta, saveMeta, loadPartition, isServerMode, getStorageHealth } from '../db.js';
import { defMeta } from '../data.js';
import { normalizeEndpoint, openModelPicker } from '../api.js';
import { OM_VERSION } from '../version.js';
import * as S from './store.js';
import { askConfirm } from './dialog.js';

var el = null;
var curTab = 'inject';

export function isSettingsOpen() { return !!el; }

export function closeSettings() {
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = null;
}

var TABS = [
    { id: 'inject', icon: 'fa-syringe', label: '注入方式' },
    { id: 'tpl', icon: 'fa-file-lines', label: '提示词模板' },
    { id: 'api', icon: 'fa-wand-magic-sparkles', label: '图片识别 API' },
    { id: 'look', icon: 'fa-palette', label: '外观' },
    { id: 'data', icon: 'fa-database', label: '数据与备份' },
    { id: 'about', icon: 'fa-circle-info', label: '关于' }
];

export function openSettings(host, tab) {
    if (el) closeSettings();
    curTab = tab || curTab || 'inject';
    el = document.createElement('div');
    el.className = 'om3-set';
    el.innerHTML =
        '<div class="om3-top"><div class="om3-brand"><i class="fa-solid fa-gear"></i>设置</div><div class="om3-spacer"></div>' +
        '<button class="om3-btn" id="om3s-close"><i class="fa-solid fa-arrow-left"></i>返回衣柜</button></div>' +
        '<div class="om3-set-body"><div class="om3-set-nav" id="om3s-nav"></div>' +
        '<div class="om3-set-pane om3-scroll" id="om3s-pane"></div></div>';
    host.body.appendChild(el);
    el.querySelector('#om3s-close').addEventListener('click', function () { closeSettings(); host.refresh(); });
    paintNav(host);
    paintPane(host);
}

function paintNav(host) {
    var nav = el.querySelector('#om3s-nav');
    nav.innerHTML = TABS.map(function (t) {
        return '<button class="' + (t.id === curTab ? 'on' : '') + '" data-t="' + t.id + '"><i class="fa-solid ' + t.icon + '"></i>' + t.label + '</button>';
    }).join('');
    nav.onclick = function (e) {
        var b = e.target.closest('button[data-t]'); if (!b) return;
        curTab = b.dataset.t; paintNav(host); paintPane(host);
    };
}

function paintPane(host) {
    var pane = el.querySelector('#om3s-pane');
    pane.scrollTop = 0;
    var inner = document.createElement('div');
    inner.className = 'om3-set-pane-in';
    pane.innerHTML = '';
    pane.appendChild(inner);
    ({ inject: paneInject, tpl: paneTpl, api: paneApi, look: paneLook, data: paneData, about: paneAbout }[curTab])(inner, host);
}

// ── 小工具 ──
function seg(id, opts, val) {
    return '<div class="om3-seg" id="' + id + '">' + opts.map(function (o) {
        return '<button data-v="' + esc(o[0]) + '" class="' + (o[0] === val ? 'on' : '') + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
}
function bindSeg(root, id, onPick) {
    var s = root.querySelector('#' + id);
    s.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-v]'); if (!b) return;
        s.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
        onPick(b.dataset.v);
    });
}
function toggle(id, on) { return '<button class="om3-toggle' + (on ? ' on' : '') + '" id="' + id + '"></button>'; }
function bindToggle(root, id, onChange) {
    var t = root.querySelector('#' + id);
    t.addEventListener('click', function () { t.classList.toggle('on'); onChange(t.classList.contains('on')); });
}
function setMeta(mut) { var m = loadMeta(); mut(m); saveMeta(m); }

// ══════════════════════════════════════════════════════════
function paneInject(root) {
    var m = loadMeta();
    root.innerHTML =
        '<div class="om3-card-box"><h3>发送给 AI 的内容类型</h3>' +
        seg('s-mode', [['text', '仅文字描述（推荐）'], ['image', '仅图片'], ['both', '文字 + 图片']], m.mode) +
        '<div class="om3-hint">文字最稳定，所有模型都支持。选择含图片的模式时，所选模型必须支持图片输入；衣柜模式（多套同时选中）不建议用纯图片。</div></div>' +

        '<div class="om3-card-box"><h3>注入位置</h3>' +
        seg('s-pos', [['system', '系统提示末尾'], ['context', '上下文末尾'], ['user', '用户消息末尾（推荐）']], m.injectPosition || 'user') +
        '<div class="om3-hint">Gemini / DeepSeek 建议选「用户消息末尾」；Claude 各位置均可。</div></div>' +

        '<div class="om3-card-box"><h3>调试</h3><div class="om3-sw"><div class="t">注入时弹出提示<small>每次发送前显示本次注入了哪些穿搭，便于排查</small></div>' + toggle('s-debug', !!m.debug) + '</div></div>';
    bindSeg(root, 's-mode', function (v) { setMeta(function (x) { x.mode = v; }); toast('已保存'); });
    bindSeg(root, 's-pos', function (v) { setMeta(function (x) { x.injectPosition = v; }); toast('已保存'); });
    bindToggle(root, 's-debug', function (on) { setMeta(function (x) { x.debug = on; }); });
}

// ══════════════════════════════════════════════════════════
var TPLS = [
    { key: 'singleTemplate', title: 'User · 单套模板', sub: 'User 选中 1 套时使用', vars: ['{{description}}'] },
    { key: 'multiTemplate', title: 'User · 衣柜模板', sub: 'User 选中多套时使用', vars: ['{{wardrobe}}'] },
    { key: 'charSingleTemplate', title: '角色 · 单套模板', sub: '角色选中 1 套时使用', vars: ['{{charName}}', '{{description}}'] },
    { key: 'charMultiTemplate', title: '角色 · 衣柜模板', sub: '角色选中多套时使用', vars: ['{{charName}}', '{{wardrobe}}'] },
    { key: 'imagePrompt', title: '图片模式补充提示 · 单套', sub: '仅「图片」/「文字+图片」模式', vars: [] },
    { key: 'multiImagePrompt', title: '图片模式补充提示 · 衣柜', sub: '仅「图片」/「文字+图片」模式', vars: [] }
];

function previewOf(key, text) {
    var desc = '白色衬衫，黑色修身西装裤，袖口挽至小臂';
    var ward = '[穿搭1] 【场景：办公室】\n白色衬衫，黑色西装裤\n\n[穿搭2] 【场景：居家】\n灰色棉质睡衣';
    return String(text || '').replace(/\{\{charName\}\}/g, '（角色名）').replace('{{description}}', desc).replace('{{wardrobe}}', ward);
}

function paneTpl(root) {
    var m = loadMeta();
    var def = defMeta();
    root.innerHTML = '<div class="om3-hint">以下模板都是实际注入给 AI 的文字，可随意改写。点下方的变量标签可插入到光标处；右侧「恢复默认」会还原为原插件的默认提示词。</div>' +
        TPLS.map(function (t) {
            return '<div class="om3-card-box" data-key="' + t.key + '"><h3>' + esc(t.title) + '<small>' + esc(t.sub) + '</small>' +
                '<span style="flex:1"></span><button class="om3-btn sm ghost" data-r="reset"><i class="fa-solid fa-rotate-left"></i>恢复默认</button></h3>' +
                '<textarea class="om3-textarea" rows="' + (t.key.indexOf('Multi') !== -1 || t.key === 'multiTemplate' ? 5 : 3) + '">' + esc(m[t.key] || '') + '</textarea>' +
                (t.vars.length ? '<div class="om3-tagchips">' + t.vars.map(function (v) { return '<span class="om3-code" data-v="' + v + '">' + v + '</span>'; }).join('') + '</div>' : '') +
                (t.vars.length ? '<div class="om3-preview" data-pv></div>' : '') + '</div>';
        }).join('');
    root.querySelectorAll('.om3-card-box[data-key]').forEach(function (box) {
        var key = box.dataset.key;
        var ta = box.querySelector('textarea');
        var pv = box.querySelector('[data-pv]');
        function paint() { if (pv) pv.textContent = '预览：\n' + previewOf(key, ta.value); }
        paint();
        ta.addEventListener('input', function () { setMeta(function (x) { x[key] = ta.value; }); paint(); });
        box.querySelectorAll('.om3-code').forEach(function (c) {
            c.addEventListener('click', function () {
                var s = ta.selectionStart || 0, e = ta.selectionEnd || 0;
                ta.value = ta.value.slice(0, s) + c.dataset.v + ta.value.slice(e);
                ta.focus(); ta.setSelectionRange(s + c.dataset.v.length, s + c.dataset.v.length);
                ta.dispatchEvent(new Event('input'));
            });
        });
        box.querySelector('[data-r="reset"]').addEventListener('click', function () {
            askConfirm({ title: '恢复「' + (TPLS.filter(function (t) { return t.key === key; })[0].title) + '」为默认？', okText: '恢复' }).then(function (ok) {
                if (!ok) return;
                ta.value = def[key]; ta.dispatchEvent(new Event('input')); toast('已恢复默认');
            });
        });
    });
}

// ══════════════════════════════════════════════════════════
function paneApi(root) {
    var m = loadMeta(), v = m.apiVision;
    root.innerHTML =
        '<div class="om3-hint">用于「AI 根据图片生成描述 / 自动分类」，需要支持图片输入（Vision）的模型。接口为 OpenAI 兼容格式。</div>' +
        '<div class="om3-card-box"><h3>连接</h3>' +
        '<div class="om3-f"><label>API 地址</label><input class="om3-input" id="a-ep" placeholder="https://api.openai.com 或中转站地址" value="' + esc(v.endpoint) + '" /></div>' +
        '<div class="om3-f"><label>API Key</label><div class="om3-row"><input class="om3-input" id="a-key" type="password" placeholder="sk-…" value="' + esc(v.key) + '" /><button class="om3-btn sm" id="a-eye"><i class="fa-solid fa-eye"></i></button></div></div>' +
        '<div class="om3-f"><label>模型</label><div class="om3-row"><input class="om3-input" id="a-model" placeholder="gpt-4o / gemini-2.0-flash / claude-sonnet-…" value="' + esc(v.model) + '" /><button class="om3-btn sm" id="a-fetch">拉取列表</button></div></div>' +
        '<div><button class="om3-btn" id="a-test"><i class="fa-solid fa-flask-vial"></i>测试连接</button></div></div>' +

        '<div class="om3-card-box"><h3>识图提示词 <small>要求模型返回 JSON：name + description</small></h3>' +
        '<div class="om3-f"><label>穿搭描述 Prompt</label><textarea class="om3-textarea" id="a-prompt" rows="3">' + esc(v.prompt) + '</textarea></div>' +
        '<div class="om3-f"><label>单品描述 Prompt <small><span class="om3-code" id="a-var">{{accCategory}}</span> = 单品分类名</small></label><textarea class="om3-textarea" id="a-acc" rows="3">' + esc(v.accPrompt) + '</textarea></div>' +
        '<div class="om3-row"><select class="om3-select" id="a-tpl"></select>' +
        '<button class="om3-btn sm" id="a-tsave">保存为模板</button><button class="om3-btn sm" id="a-tren">重命名</button><button class="om3-btn sm" id="a-tdel">删除</button></div>' +
        '<div class="om3-sw"><div class="t">覆盖已有描述<small>批量生成时是否重写已有文字描述</small></div>' + toggle('a-ow', !!v.overwrite) + '</div>' +
        '<div><button class="om3-btn sm ghost" id="a-reset"><i class="fa-solid fa-rotate-left"></i>恢复默认提示词</button></div></div>';

    function api(mut) { setMeta(function (x) { mut(x.apiVision); }); }
    var $ = function (s) { return root.querySelector(s); };
    $('#a-ep').addEventListener('input', function () { api(function (a) { a.endpoint = $('#a-ep').value.trim(); }); });
    $('#a-key').addEventListener('input', function () { api(function (a) { a.key = $('#a-key').value.trim(); }); });
    $('#a-model').addEventListener('input', function () { api(function (a) { a.model = $('#a-model').value.trim(); }); });
    $('#a-prompt').addEventListener('input', function () { api(function (a) { a.prompt = $('#a-prompt').value; }); });
    $('#a-acc').addEventListener('input', function () { api(function (a) { a.accPrompt = $('#a-acc').value; }); });
    $('#a-eye').addEventListener('click', function () { var k = $('#a-key'); k.type = k.type === 'password' ? 'text' : 'password'; });
    bindToggle(root, 'a-ow', function (on) { api(function (a) { a.overwrite = on; }); });
    $('#a-var').addEventListener('click', function () {
        var ta = $('#a-acc'), s = ta.selectionStart || 0;
        ta.value = ta.value.slice(0, s) + '{{accCategory}}' + ta.value.slice(ta.selectionEnd || s);
        ta.dispatchEvent(new Event('input'));
    });
    $('#a-fetch').addEventListener('click', function () {
        var a = loadMeta().apiVision;
        if (!a.endpoint || !a.key) return toast('请先填写 API 地址和 Key', true);
        openModelPicker(a, function (model) { api(function (x) { x.model = model; }); $('#a-model').value = model; });
    });
    $('#a-test').addEventListener('click', function () {
        var a = loadMeta().apiVision;
        if (!a.endpoint || !a.key || !a.model) return toast('请先填写地址、Key 和模型', true);
        toast('正在测试…');
        fetch(normalizeEndpoint(a.endpoint, '/v1/chat/completions'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + a.key },
            body: JSON.stringify({ model: a.model, messages: [{ role: 'user', content: '回复OK' }], max_tokens: 10 })
        }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .then(function () { toast('✅ 连接成功'); })
            .catch(function (e) { toast('❌ 连接失败：' + e.message, true); });
    });

    function paintTpl() {
        var a = loadMeta().apiVision, list = a.promptTemplates || [];
        $('#a-tpl').innerHTML = list.length
            ? '<option value="">选择已保存的模板…</option>' + list.map(function (t) { return '<option value="' + esc(t.id) + '"' + (a.activePromptTemplateId === t.id ? ' selected' : '') + '>' + esc(t.name || '未命名') + '</option>'; }).join('')
            : '<option value="">暂无已保存的模板</option>';
    }
    paintTpl();
    function findTpl(a, id) { return (a.promptTemplates || []).filter(function (t) { return t.id === id; })[0]; }
    $('#a-tpl').addEventListener('change', function () {
        var id = this.value; if (!id) return;
        var a = loadMeta().apiVision, t = findTpl(a, id); if (!t) return;
        api(function (x) { x.prompt = t.prompt || ''; x.accPrompt = t.accPrompt || ''; x.activePromptTemplateId = t.id; });
        $('#a-prompt').value = t.prompt || ''; $('#a-acc').value = t.accPrompt || '';
        toast('已切换到「' + (t.name || '未命名') + '」');
    });
    $('#a-tsave').addEventListener('click', function () {
        var name = window.prompt('模板名称：', '模板' + ((loadMeta().apiVision.promptTemplates || []).length + 1));
        if (!name || !name.trim()) return;
        var t = { id: 'pt_' + genId(), name: name.trim(), prompt: $('#a-prompt').value, accPrompt: $('#a-acc').value };
        api(function (x) { if (!Array.isArray(x.promptTemplates)) x.promptTemplates = []; x.promptTemplates.push(t); x.activePromptTemplateId = t.id; });
        paintTpl(); toast('已保存模板');
    });
    $('#a-tren').addEventListener('click', function () {
        var a = loadMeta().apiVision, id = $('#a-tpl').value || a.activePromptTemplateId, t = findTpl(a, id);
        if (!t) return toast('请先选择模板', true);
        var name = window.prompt('重命名模板：', t.name || '');
        if (!name || !name.trim()) return;
        api(function (x) { findTpl(x, id).name = name.trim(); }); paintTpl();
    });
    $('#a-tdel').addEventListener('click', function () {
        var a = loadMeta().apiVision, id = $('#a-tpl').value || a.activePromptTemplateId, t = findTpl(a, id);
        if (!t) return toast('请先选择模板', true);
        askConfirm({ title: '删除模板「' + (t.name || '') + '」？', message: '当前输入框里的提示词不会被清空。', okText: '删除', danger: true }).then(function (ok) {
            if (!ok) return;
            api(function (x) { x.promptTemplates = x.promptTemplates.filter(function (p) { return p.id !== id; }); if (x.activePromptTemplateId === id) x.activePromptTemplateId = null; });
            paintTpl();
        });
    });
    $('#a-reset').addEventListener('click', function () {
        var d = defMeta().apiVision;
        api(function (x) { x.prompt = d.prompt; x.accPrompt = d.accPrompt; x.activePromptTemplateId = null; });
        $('#a-prompt').value = d.prompt; $('#a-acc').value = d.accPrompt; paintTpl(); toast('已恢复默认提示词');
    });
}

// ══════════════════════════════════════════════════════════
function paneLook(root, host) {
    var m = loadMeta(), p = host.prefs;
    root.innerHTML =
        '<div class="om3-card-box"><h3>主题</h3>' +
        seg('l-theme', [['dark', '深色'], ['light', '浅色']], p.dark ? 'dark' : 'light') +
        '<div class="om3-f"><label>主题色</label><div class="om3-swatches" id="l-acc">' + host.accents.map(function (c) {
            return '<div class="om3-sw-c' + (c === p.accent ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '"></div>';
        }).join('') + '<input type="color" id="l-custom" value="' + esc(p.accent) + '" style="width:28px;height:28px;border:none;background:none;padding:0;cursor:pointer" title="自定义颜色" /></div></div>' +
        '<div class="om3-f"><label>卡片大小：<span id="l-cs">' + (p.card || 158) + 'px</span></label><input type="range" id="l-card" min="110" max="260" step="2" value="' + (p.card || 158) + '" style="width:100%;accent-color:var(--a)" /></div></div>' +

        '<div class="om3-card-box"><h3>悬浮球</h3>' +
        '<div class="om3-sw"><div class="t">显示悬浮球<small>点击打开穿搭管理器，可拖动位置</small></div>' + toggle('f-show', m.showBall !== false) + '</div>' +
        '<div class="om3-row"><div id="f-prev" style="width:48px;height:48px;display:flex;align-items:center;justify-content:center;flex-shrink:0"></div>' +
        '<button class="om3-btn" id="f-pick"><i class="fa-solid fa-image"></i>自定义图片</button>' +
        '<button class="om3-btn" id="f-reset"><i class="fa-solid fa-rotate-left"></i>恢复默认</button>' +
        '<input type="file" id="f-file" accept="image/*" style="display:none" /></div>' +
        '<div class="om3-hint">支持 gif 动图和透明底 png。</div>' +
        '<div class="om3-f"><label>悬浮球大小：<span id="f-sz">' + (m.fabSize || 38) + 'px</span></label><input type="range" id="f-size" min="28" max="64" value="' + (m.fabSize || 38) + '" style="width:100%;accent-color:var(--a)" /></div></div>';
    var $ = function (s) { return root.querySelector(s); };

    bindSeg(root, 'l-theme', function (v) { p.dark = v === 'dark'; host.savePrefs(); host.applyTheme(); });
    function setAccent(c) {
        p.accent = c; host.savePrefs(); host.applyTheme();
        root.querySelectorAll('.om3-sw-c').forEach(function (n) { n.classList.toggle('on', n.dataset.c === c); });
    }
    $('#l-acc').addEventListener('click', function (e) { var c = e.target.closest('.om3-sw-c'); if (c) { setAccent(c.dataset.c); $('#l-custom').value = c.dataset.c; } });
    $('#l-custom').addEventListener('input', function () { setAccent(this.value); });
    $('#l-card').addEventListener('input', function () { p.card = parseInt(this.value, 10); $('#l-cs').textContent = this.value + 'px'; host.savePrefs(); host.applyTheme(); });

    function refreshFab() {
        var old = document.getElementById('om-fab-main'); if (old && old.parentNode) old.parentNode.removeChild(old);
        if (loadMeta().showBall !== false && fn.injectFab) fn.injectFab();
    }
    function paintPrev() {
        var img = loadMeta().fabImage;
        $('#f-prev').innerHTML = img ? '<img src="' + esc(img) + '" style="width:100%;height:100%;object-fit:contain" />'
            : '<div style="width:100%;height:100%;border-radius:50%;background:var(--a);display:flex;align-items:center;justify-content:center"><i class="fa-solid fa-shirt" style="color:#fff"></i></div>';
    }
    paintPrev();
    bindToggle(root, 'f-show', function (on) { setMeta(function (x) { x.showBall = on; }); refreshFab(); });
    $('#f-pick').addEventListener('click', function () { $('#f-file').click(); });
    $('#f-file').addEventListener('change', function () {
        var f = this.files[0]; if (!f) return;
        var r = new FileReader();
        r.onload = function (e) { setMeta(function (x) { x.fabImage = e.target.result; }); paintPrev(); refreshFab(); toast('✨ 悬浮球已更新'); };
        r.readAsDataURL(f);
    });
    $('#f-reset').addEventListener('click', function () { setMeta(function (x) { x.fabImage = ''; }); paintPrev(); refreshFab(); toast('已恢复默认'); });
    $('#f-size').addEventListener('input', function () { $('#f-sz').textContent = this.value + 'px'; setMeta(function (x) { x.fabSize = parseInt($('#f-size').value, 10); }); refreshFab(); });
}

// ══════════════════════════════════════════════════════════
function dataStats() {
    var m = loadMeta();
    var keys = ['user:__default__'];
    (m.presets || []).forEach(function (p) { if (keys.indexOf(p.partKey) === -1) keys.push(p.partKey); });
    (m.charIndex || []).forEach(function (c) { if (keys.indexOf(c.partKey) === -1) keys.push(c.partKey); });
    var o = 0, a = 0, im = 0;
    keys.forEach(function (k) {
        var p = loadPartition(k);
        (p.outfits || []).forEach(function (x) { o++; if (x.imageData) im++; });
        (p.accessories || []).forEach(function (x) { a++; if (x.imageData) im++; });
    });
    return { o: o, a: a, im: im, chars: S.listChars().length, presets: (m.presets || []).length };
}

function paneData(root, host) {
    var st = dataStats();
    var h = getStorageHealth();
    var cur = S.getCurrent();
    var storage = isServerMode() ? '服务器后端' + (h.serverPluginVersion ? ' v' + h.serverPluginVersion : '') : '浏览器本地（IndexedDB）';
    root.innerHTML =
        '<div class="om3-card-box"><h3>概览</h3><div class="om3-stats">' +
        '<div class="om3-stat"><b>' + st.o + '</b><span>套穿搭</span></div>' +
        '<div class="om3-stat"><b>' + st.a + '</b><span>件单品</span></div>' +
        '<div class="om3-stat"><b>' + st.im + '</b><span>张图片</span></div>' +
        '<div class="om3-stat"><b>' + st.chars + '</b><span>个角色衣柜</span></div>' +
        '<div class="om3-stat"><b>' + st.presets + '</b><span>个 User 预设</span></div></div>' +
        '<div class="om3-hint">存储方式：<b>' + esc(storage) + '</b>' +
        (isServerMode() ? '' : '。图片和衣柜较多、或需要跨设备时，建议安装配套后端 Outfit-Manager-Server。') + '</div></div>' +

        '<div class="om3-card-box"><h3>导出 / 导入</h3>' +
        '<div class="om3-row"><button class="om3-btn" id="d-exp"><i class="fa-solid fa-download"></i>导出…</button>' +
        '<button class="om3-btn" id="d-imp"><i class="fa-solid fa-upload"></i>导入…</button></div>' +
        '<div class="om3-hint">升级大版本前请先导出一次完整备份。导出可选 User / 单个角色 / 全部角色。</div></div>' +

        '<div class="om3-card-box"><h3>危险操作</h3>' +
        '<div class="om3-row"><button class="om3-btn danger" id="d-clear"><i class="fa-solid fa-trash"></i>清空当前衣柜（' + esc(cur.label) + '）</button></div>' +
        '<div class="om3-hint">只清空当前这个衣柜里的穿搭、单品和分类，其他衣柜不受影响。</div></div>';
    root.querySelector('#d-exp').addEventListener('click', function () { if (fn.exportData) fn.exportData(); });
    root.querySelector('#d-imp').addEventListener('click', function () { if (fn.importData) fn.importData(); });
    root.querySelector('#d-clear').addEventListener('click', function () {
        askConfirm({ title: '清空「' + cur.label + '」？', message: '将删除其中的 ' + (cur.part.outfits || []).length + ' 套穿搭、' + (cur.part.accessories || []).length + ' 件单品和全部分类，无法撤销。建议先导出备份。', okText: '清空', danger: true }).then(function (ok) {
            if (!ok) return;
            var c = S.getCurrent();
            c.part.outfits = []; c.part.categories = []; c.part.activeIds = [];
            c.part.accessories = []; c.part.accCategories = [];
            S.save(c);
            // 同步激活表
            var m = loadMeta(); if (m.activePartitions) delete m.activePartitions[c.partKey]; saveMeta(m);
            host.afterActiveChange(); toast('已清空'); paintPane(host);
        });
    });
}

// ══════════════════════════════════════════════════════════
function paneAbout(root) {
    root.innerHTML =
        '<div class="om3-card-box"><h3>穿搭管理器 <small>v' + esc(OM_VERSION) + ' · 界面重构版</small></h3>' +
        '<div class="om3-hint">原作者：温水 &amp; 克洛宜。本版本在原插件的存储、注入和提示词逻辑之上重做了界面与操作流程，数据格式与原版 2.x 完全兼容。</div></div>' +
        '<div class="om3-card-box"><h3>快捷操作</h3><div class="om3-hint" style="line-height:2">' +
        '· 点击穿搭卡片 = 选中 / 取消（注入给 AI）；点卡片上的 ✎ 或右键 = 编辑 / 更多<br>' +
        '· 把卡片<b>拖到左侧分类</b>上即可归类；拖动分类可排序<br>' +
        '· 把图片文件<b>拖进内容区</b>即可批量导入<br>' +
        '· 编辑时 <code class="om3-code">Ctrl+V</code> 粘贴图片，<code class="om3-code">Ctrl+Enter</code> 保存<br>' +
        '· <code class="om3-code">/</code> 聚焦搜索，<code class="om3-code">Esc</code> 逐层关闭面板' +
        '</div></div>';
}
