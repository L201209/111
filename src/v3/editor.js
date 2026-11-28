// ── 穿搭管理器 v3 · 编辑抽屉 ───────────────────────────────
// 穿搭 / 单品共用的右侧抽屉：基本信息、图片、分类、场景标签，
// 穿搭额外带「套装」区块（直接管理单品搭配，取代旧的「点选草稿」流程）。

import { esc, toast, compressImage, genId } from '../utils.js';
import { fn } from '../bridge.js';
import { loadMeta } from '../db.js';
import { generateSingleDescription, generateSingleAccDescription } from '../api.js';
import * as S from './store.js';
import { askText, askConfirm, popMenu } from './dialog.js';

var E = null; // 当前编辑会话

export function isEditorOpen() { return !!E; }
export function currentEditorId() { return E ? E.id : null; }

function isImageFile(f) { return f && (/^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif|heic)$/i.test(f.name || '')); }

// force=true 直接关闭；否则有未保存修改时先确认
export function closeEditor(force) {
    if (!E) return Promise.resolve(true);
    if (!force && E.dirty) {
        return askConfirm({ title: '放弃未保存的修改？', okText: '放弃', danger: true }).then(function (ok) {
            if (ok) teardown();
            return ok;
        });
    }
    teardown();
    return Promise.resolve(true);
}

function teardown() {
    if (!E) return;
    document.removeEventListener('paste', E.onPaste, true);
    if (E.el && E.el.parentNode) E.el.parentNode.removeChild(E.el);
    E = null;
}

// ══════════════════════════════════════════════════════════
export function openEditor(host, kind, id, defaults) {
    // 已经打开同一个 → 忽略
    if (E && E.kind === kind && E.id === id && id) return;
    var go = function () {
        teardown();
        var cur = S.getCurrent();
        var item = id ? S.getItem(cur.part, kind, id) : null;
        if (id && !item) { toast('内容不存在', true); return; }
        if (item && kind === 'outfit') S.ensureOutfitKits(item);
        E = {
            host: host, kind: kind, id: id || null, dirty: false, el: null,
            draft: item ? {
                name: item.name || '', category: item.category || '', subCategory: item.subCategory || '',
                description: item.description || '', sceneTag: item.sceneTag || '', favorite: !!item.favorite, imageData: item.imageData || null
            } : {
                name: '', category: (defaults && defaults.category) || '', subCategory: (defaults && defaults.subCategory) || '',
                description: '', sceneTag: '', favorite: false, imageData: null
            },
            onPaste: null
        };
        build();
    };
    if (E && E.dirty) {
        askConfirm({ title: '放弃未保存的修改？', message: '当前编辑的内容还没有保存。', okText: '放弃并切换', danger: true }).then(function (ok) { if (ok) go(); });
    } else go();
}

function label() { return E.kind === 'outfit' ? '穿搭' : '单品'; }

function build() {
    var el = document.createElement('div');
    el.className = 'om3-drawer';
    E.el = el;
    E.host.main.appendChild(el);
    render();
    el.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); doSave(false); }
    });
    E.onPaste = function (ev) {
        if (!E) return;
        var items = (ev.clipboardData && ev.clipboardData.items) || [];
        for (var i = 0; i < items.length; i++) {
            if (items[i].kind === 'file' && /^image\//.test(items[i].type)) {
                var f = items[i].getAsFile();
                if (f) { ev.preventDefault(); handleFile(f); return; }
            }
        }
    };
    document.addEventListener('paste', E.onPaste, true);
    var nm = el.querySelector('#om3e-name');
    if (nm && !E.id) setTimeout(function () { nm.focus(); }, 60);
}

function catOptions(selected) {
    var cur = S.getCurrent();
    var cats = S.catsOf(cur.part, E.kind);
    return '<option value="">未分类</option>' + cats.map(function (c) {
        return '<option value="' + esc(c.name) + '"' + (c.name === selected ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
}
function subOptions(parent, selected) {
    var cur = S.getCurrent();
    var c = parent ? S.findCat(cur.part, E.kind, parent) : null;
    var subs = c ? (c.children || []) : [];
    return '<option value="">（无子分类）</option>' + subs.map(function (s) {
        return '<option value="' + esc(s) + '"' + (s === selected ? ' selected' : '') + '>' + esc(s) + '</option>';
    }).join('');
}
function hasSubs(parent) {
    var c = parent ? S.findCat(S.getCurrent().part, E.kind, parent) : null;
    return !!(c && (c.children || []).length);
}

function render() {
    var d = E.draft, isOutfit = E.kind === 'outfit';
    var tags = isOutfit ? S.allSceneTags() : [];
    var h =
        '<div class="om3-dr-hd"><span>' + (E.id ? '编辑' : '添加') + label() + '</span>' +
        (isOutfit ? '<button class="om3-ibtn' + (d.favorite ? ' on' : '') + '" id="om3e-fav" title="收藏"><i class="fa-' + (d.favorite ? 'solid' : 'regular') + ' fa-star"></i></button>' : '') +
        '<button class="om3-ibtn" id="om3e-x" title="关闭（Esc）"><i class="fa-solid fa-xmark"></i></button></div>' +
        '<div class="om3-dr-body om3-scroll">' +

        '<div class="om3-f"><div class="om3-upload' + (d.imageData ? ' has' : '') + '" id="om3e-up">' +
        (d.imageData
            ? '<img id="om3e-img" src="' + esc(d.imageData) + '" alt="" /><div class="ctl"><button data-a="zoom" title="查看大图"><i class="fa-solid fa-expand"></i></button><button data-a="rm" title="移除图片"><i class="fa-solid fa-trash"></i></button></div>'
            : '<div class="ph"><i class="fa-regular fa-image"></i><span>点击选择 / 拖入图片 / Ctrl+V 粘贴<br><small>自动压缩，可选</small></span></div>') +
        '</div><input type="file" id="om3e-file" accept="image/*" style="display:none" /></div>' +

        '<div class="om3-f"><label>' + label() + '名称 *</label><input class="om3-input" id="om3e-name" placeholder="' + (isOutfit ? '如：白色蕾丝连衣裙' : '如：银色耳坠') + '" value="' + esc(d.name) + '" /></div>' +

        '<div class="om3-f"><label>分类</label><div class="om3-row">' +
        '<select class="om3-select" id="om3e-cat">' + catOptions(d.category) + '</select>' +
        '<button class="om3-btn sm" id="om3e-newcat" title="新建分类">＋ 分类</button></div>' +
        '<div class="om3-row" id="om3e-subrow" style="' + (hasSubs(d.category) ? '' : 'display:none') + '">' +
        '<select class="om3-select" id="om3e-sub">' + subOptions(d.category, d.subCategory) + '</select>' +
        '<button class="om3-btn sm" id="om3e-newsub" title="新建子分类">＋ 子分类</button></div>' +
        '<div class="om3-row" id="om3e-subadd" style="' + (d.category && !hasSubs(d.category) ? '' : 'display:none') + '">' +
        '<button class="om3-btn sm ghost" id="om3e-newsub2">＋ 为「' + esc(d.category) + '」添加子分类</button></div></div>' +

        '<div class="om3-f"><label>文字描述 <small>' + (isOutfit ? '注入给 AI 的内容，越具体越好' : '注入时会带上分类名作前缀') + '</small></label>' +
        '<textarea class="om3-textarea" id="om3e-desc" rows="5" placeholder="' + (isOutfit ? '如：白色蕾丝镂空连衣裙，领口略低，裙摆及膝……' : '如：细长的银色流苏耳坠，末端缀有小颗珍珠……') + '">' + esc(d.description) + '</textarea>' +
        '<div><button class="om3-btn sm" id="om3e-ai"><i class="fa-solid fa-wand-magic-sparkles"></i>AI 根据图片生成描述</button></div></div>' +

        (isOutfit ?
            '<div class="om3-f"><label>场景标签 <small>衣柜模式下 AI 按它选穿搭</small></label>' +
            '<div class="om3-row"><input class="om3-input" id="om3e-tag" placeholder="外出 / 家居 / 睡前 / 运动" value="' + esc(d.sceneTag) + '" autocomplete="off" />' +
            '<button class="om3-btn sm" id="om3e-tagmgr" title="管理已有标签（排序/重命名/删除）"><i class="fa-solid fa-tags"></i></button></div>' +
            (tags.length ? '<div class="om3-tagchips" id="om3e-tagchips">' + tags.map(function (t) {
                return '<button class="om3-chip' + (t === d.sceneTag ? ' on' : '') + '" data-tag="' + esc(t) + '">' + esc(t) + '</button>';
            }).join('') + '</div>' : '') + '</div>' +
            '<div id="om3e-kits">' + kitsHtml() + '</div>'
            : '') +
        '</div>' +

        '<div class="om3-dr-ft">' +
        (E.id ? '<button class="om3-btn danger ghost" style="color:var(--danger)" id="om3e-del"><i class="fa-solid fa-trash"></i></button>' : '') +
        '<span class="sp"></span>' +
        '<button class="om3-btn" id="om3e-cancel">取消</button>' +
        (!E.id ? '<button class="om3-btn" id="om3e-savenext">保存并继续</button>' : '') +
        '<button class="om3-btn primary" id="om3e-save">保存</button></div>';

    E.el.innerHTML = h;
    bind();
}

// ── 事件绑定 ──
function bind() {
    var el = E.el, d = E.draft;
    function dirty() { E.dirty = true; }
    var $ = function (s) { return el.querySelector(s); };

    $('#om3e-x').addEventListener('click', function () { closeEditor(); });
    $('#om3e-cancel').addEventListener('click', function () { closeEditor(); });
    $('#om3e-save').addEventListener('click', function () { doSave(false); });
    var sn = $('#om3e-savenext'); if (sn) sn.addEventListener('click', function () { doSave(true); });
    var del = $('#om3e-del');
    if (del) del.addEventListener('click', function () {
        var cur = S.getCurrent(), kind = E.kind, id = E.id, host = E.host;
        askConfirm({ title: '删除「' + (d.name || label()) + '」？', message: kind === 'acc' ? '它也会从所有套装中移除。' : '', okText: '删除', danger: true }).then(function (ok) {
            if (!ok) return;
            S.deleteItems(cur, kind, [id]);
            teardown(); host.afterActiveChange(); host.refresh(); toast('已删除');
        });
    });
    var fav = $('#om3e-fav');
    if (fav) fav.addEventListener('click', function () { d.favorite = !d.favorite; dirty(); fav.classList.toggle('on', d.favorite); fav.innerHTML = '<i class="fa-' + (d.favorite ? 'solid' : 'regular') + ' fa-star"></i>'; });

    $('#om3e-name').addEventListener('input', function () { d.name = this.value; dirty(); });
    $('#om3e-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doSave(false); } });
    $('#om3e-desc').addEventListener('input', function () { d.description = this.value; dirty(); });

    // 图片
    var up = $('#om3e-up'), file = $('#om3e-file');
    up.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-a]');
        if (b) {
            e.stopPropagation();
            if (b.dataset.a === 'rm') { d.imageData = null; dirty(); render(); }
            else if (b.dataset.a === 'zoom' && fn.openLightbox) fn.openLightbox([{ id: 'x', name: d.name, imageData: d.imageData }], 'x');
            return;
        }
        file.click();
    });
    file.addEventListener('change', function () { var f = file.files && file.files[0]; if (f) handleFile(f); file.value = ''; });
    up.addEventListener('dragover', function (e) { e.preventDefault(); e.stopPropagation(); up.classList.add('drag'); });
    up.addEventListener('dragleave', function () { up.classList.remove('drag'); });
    up.addEventListener('drop', function (e) {
        e.preventDefault(); e.stopPropagation(); up.classList.remove('drag');
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) handleFile(f);
    });

    // 分类
    var cat = $('#om3e-cat'), sub = $('#om3e-sub');
    cat.addEventListener('change', function () {
        d.category = cat.value; d.subCategory = ''; dirty();
        $('#om3e-subrow').style.display = hasSubs(d.category) ? '' : 'none';
        $('#om3e-subadd').style.display = d.category && !hasSubs(d.category) ? '' : 'none';
        sub.innerHTML = subOptions(d.category, '');
        var b = $('#om3e-newsub2'); if (b) b.textContent = '＋ 为「' + d.category + '」添加子分类';
    });
    sub.addEventListener('change', function () { d.subCategory = sub.value; dirty(); });
    $('#om3e-newcat').addEventListener('click', function () {
        var cur = S.getCurrent();
        askText({ title: '新建' + label() + '分类' }).then(function (n) {
            if (!n) return;
            var r = S.addCategory(cur.part, E.kind, n); if (!r.ok) return toast(r.msg, true);
            S.save(cur); d.category = n; d.subCategory = ''; dirty();
            E.host.refreshContent(); render();
        });
    });
    function newSub() {
        if (!d.category) return toast('请先选择父分类', true);
        var cur = S.getCurrent();
        askText({ title: '在「' + d.category + '」下新建子分类' }).then(function (n) {
            if (!n) return;
            var r = S.addSubCategory(cur.part, E.kind, d.category, n); if (!r.ok) return toast(r.msg, true);
            S.save(cur); d.subCategory = n; dirty();
            E.host.refreshContent(); render();
        });
    }
    $('#om3e-newsub').addEventListener('click', newSub);
    $('#om3e-newsub2').addEventListener('click', newSub);

    // AI 描述
    $('#om3e-ai').addEventListener('click', function () {
        if (!d.imageData) return toast('请先上传图片', true);
        var m = loadMeta();
        if (!m.apiVision.endpoint || !m.apiVision.key || !m.apiVision.model) return toast('请先在 设置 → 图片识别 中配置 API', true);
        var btn = this;
        btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>生成中…';
        var done = function (err, res) {
            if (!E) return;
            btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i>AI 根据图片生成描述';
            if (err) return toast('生成失败：' + err, true);
            if (res.description) { d.description = res.description; $('#om3e-desc').value = res.description; }
            if (res.name && !d.name.trim()) { d.name = res.name; $('#om3e-name').value = res.name; }
            dirty(); toast('✅ 已生成');
        };
        if (E.kind === 'outfit') generateSingleDescription({ name: d.name || '穿搭', imageData: d.imageData }, done);
        else generateSingleAccDescription({ name: d.name || '单品', category: d.category, imageData: d.imageData }, done);
    });

    // 场景标签
    if (E.kind === 'outfit') {
        var tag = $('#om3e-tag');
        function syncChips() {
            el.querySelectorAll('#om3e-tagchips .om3-chip').forEach(function (c) { c.classList.toggle('on', c.dataset.tag === d.sceneTag); });
        }
        tag.addEventListener('input', function () { d.sceneTag = tag.value.trim(); dirty(); syncChips(); });
        var chips = $('#om3e-tagchips');
        if (chips) chips.addEventListener('click', function (e) {
            var c = e.target.closest('.om3-chip'); if (!c) return;
            d.sceneTag = d.sceneTag === c.dataset.tag ? '' : c.dataset.tag;
            tag.value = d.sceneTag; dirty(); syncChips();
        });
        $('#om3e-tagmgr').addEventListener('click', function () { if (fn.openTagPanel) fn.openTagPanel(tag); });
        bindKits();
    }
}

function handleFile(f) {
    if (!isImageFile(f)) return toast('请选择图片文件', true);
    var r = new FileReader();
    r.onload = function (e) {
        compressImage(e.target.result, function (c) {
            if (!E) return;
            E.draft.imageData = c; E.dirty = true; render();
        });
    };
    r.readAsDataURL(f);
}

// ── 保存 ──
function doSave(keepOpen) {
    var d = E.draft;
    var name = (d.name || '').trim();
    if (!name) { toast('请输入名称', true); var n = E.el.querySelector('#om3e-name'); if (n) n.focus(); return; }
    var cur = S.getCurrent(), kind = E.kind, host = E.host;
    var list = S.itemsOf(cur.part, kind);
    var fields = {
        name: name, category: d.category || '', subCategory: d.category ? (d.subCategory || '') : '',
        description: (d.description || '').trim(), imageData: d.imageData || null
    };
    if (kind === 'outfit') { fields.sceneTag = (d.sceneTag || '').trim(); fields.favorite = !!d.favorite; }
    var savedId = E.id;
    if (E.id) {
        var o = S.getItem(cur.part, kind, E.id);
        if (!o) { toast('内容已不存在', true); return; }
        Object.assign(o, fields);
    } else {
        var created = S.createItem(kind, fields);
        list.unshift(created);
        savedId = created.id;
    }
    S.save(cur);
    toast('✨ 已保存：' + name);
    var keepCat = { category: fields.category, subCategory: fields.subCategory };
    E.dirty = false;
    if (keepOpen && !E.id) {
        teardown();
        host.refresh();
        openEditor(host, kind, null, keepCat);
        return;
    }
    teardown();
    host.afterActiveChange();
    host.refresh();
}

// ══════════════════════════════════════════════════════════
//  套装（穿搭 + 单品搭配）
// ══════════════════════════════════════════════════════════
function curOutfit() {
    var cur = S.getCurrent();
    var o = E && E.id ? S.getItem(cur.part, 'outfit', E.id) : null;
    if (o) S.ensureOutfitKits(o);
    return { cur: cur, o: o };
}

function kitsHtml() {
    if (!E.id) {
        return '<div class="om3-f"><label>套装（单品搭配）</label><div class="om3-hint">保存这套穿搭后，就可以在这里为它搭配发型、妆容、饰品等单品。</div></div>';
    }
    var c = curOutfit(), o = c.o;
    if (!o) return '';
    var h = '<div class="om3-f"><label>套装（单品搭配） <small>选一个套装后，其单品描述会一并注入</small></label>';
    if (!o.kits.length) h += '<div class="om3-hint">还没有套装。例如「日常」「约会」：给同一套衣服搭配不同的发型、饰品。</div>';
    o.kits.forEach(function (k) {
        var on = o.activeKitId === k.id;
        h += '<div class="om3-kit' + (on ? ' on' : '') + '" data-kit="' + esc(k.id) + '">' +
            '<div class="om3-kit-hd"><b>' + esc(k.name) + '</b>' +
            (on ? '<span class="om3-chip on" style="cursor:default">使用中</span><button class="om3-btn sm" data-k="off">取消使用</button>'
                : '<button class="om3-btn sm" data-k="use">设为使用</button>') +
            '<button class="om3-ibtn" style="width:26px;height:26px" data-k="more" title="更多"><i class="fa-solid fa-ellipsis"></i></button></div>' +
            '<div class="om3-kit-items">';
        var accs = (k.accIds || []).map(function (id) { return S.getItem(c.cur.part, 'acc', id); }).filter(Boolean);
        var off = k.disabledAccIds || [];
        accs.forEach(function (a) {
            h += '<div class="om3-ki' + (off.indexOf(a.id) !== -1 ? ' off' : '') + '" title="' + esc(a.name) + (off.indexOf(a.id) !== -1 ? '（本次不注入）' : '') + '">' +
                '<div class="im">' + (a.imageData ? '<img src="' + esc(a.imageData) + '" alt="" />' : esc(a.name)) + '</div>' +
                '<button class="eye" data-k="eye" data-acc="' + esc(a.id) + '" title="临时开关：不注入这件"><i class="fa-solid ' + (off.indexOf(a.id) !== -1 ? 'fa-eye-slash' : 'fa-eye') + '"></i></button>' +
                '<button class="x" data-k="rm" data-acc="' + esc(a.id) + '" title="从套装移除"><i class="fa-solid fa-xmark"></i></button>' +
                '<div class="lb">' + esc(a.category || a.name) + '</div></div>';
        });
        h += '<button class="om3-btn sm" style="height:68px;width:54px;flex-direction:column;gap:2px;padding:0" data-k="add" title="添加单品"><i class="fa-solid fa-plus"></i><span style="font-size:10px">单品</span></button>';
        h += '</div></div>';
    });
    h += '<div><button class="om3-btn sm" data-k="new"><i class="fa-solid fa-plus"></i>新建套装</button></div></div>';
    return h;
}

function refreshKits() {
    var box = E.el.querySelector('#om3e-kits');
    if (!box) return;
    box.innerHTML = kitsHtml();
    bindKits();
}

function mutateKit(fnc) {
    var c = curOutfit();
    if (!c.o) return;
    var r = fnc(c.o, c.cur);
    if (r === false) return;
    S.ensureOutfitKits(c.o);
    S.save(c.cur);
    E.host.afterActiveChange();
    E.host.refreshContent();
    refreshKits();
}

function bindKits() {
    var box = E.el.querySelector('#om3e-kits');
    if (!box || !E.id) return;
    box.onclick = function (e) {
        var b = e.target.closest('[data-k]'); if (!b) return;
        var kitEl = b.closest('[data-kit]');
        var kitId = kitEl ? kitEl.dataset.kit : null;
        var act = b.dataset.k;
        function kitOf(o) { return o.kits.filter(function (k) { return k.id === kitId; })[0]; }
        if (act === 'new') {
            askText({ title: '新建套装', placeholder: '如：日常 / 约会 / 正式', value: '套装' + (curOutfit().o.kits.length + 1) }).then(function (n) {
                if (!n) return;
                mutateKit(function (o) {
                    var k = { id: 'k_' + genId(), name: n, accIds: [], disabledAccIds: [] };
                    o.kits.push(k);
                    if (!o.activeKitId) o.activeKitId = k.id;
                });
            });
        } else if (act === 'use') {
            mutateKit(function (o) { o.activeKitId = kitId; });
        } else if (act === 'off') {
            mutateKit(function (o) { o.activeKitId = null; });
        } else if (act === 'rm') {
            var accId = b.dataset.acc;
            mutateKit(function (o) { var k = kitOf(o); if (!k) return false; k.accIds = k.accIds.filter(function (x) { return x !== accId; }); k.disabledAccIds = (k.disabledAccIds || []).filter(function (x) { return x !== accId; }); });
        } else if (act === 'eye') {
            var aid = b.dataset.acc;
            mutateKit(function (o) {
                var k = kitOf(o); if (!k) return false;
                var i = k.disabledAccIds.indexOf(aid);
                if (i === -1) k.disabledAccIds.push(aid); else k.disabledAccIds.splice(i, 1);
            });
        } else if (act === 'add') {
            openPicker(kitId);
        } else if (act === 'more') {
            var c = curOutfit(); var k0 = c.o && kitOf(c.o);
            if (!k0) return;
            popMenu(b, [
                { label: '重命名', icon: 'fa-pen', onClick: function () {
                    askText({ title: '重命名套装', value: k0.name }).then(function (n) { if (n) mutateKit(function (o) { var k = kitOf(o); if (k) k.name = n; }); });
                } },
                { label: '删除套装', icon: 'fa-trash', danger: true, onClick: function () {
                    askConfirm({ title: '删除套装「' + k0.name + '」？', okText: '删除', danger: true }).then(function (ok) {
                        if (!ok) return;
                        mutateKit(function (o) {
                            o.kits = o.kits.filter(function (k) { return k.id !== kitId; });
                            if (o.activeKitId === kitId) o.activeKitId = o.kits[0] ? o.kits[0].id : null;
                        });
                    });
                } }
            ], { alignRight: true });
        }
    };
}

// ── 单品选择器 ──
function openPicker(kitId) {
    var c = curOutfit(); if (!c.o) return;
    var kit = c.o.kits.filter(function (k) { return k.id === kitId; })[0]; if (!kit) return;
    var accs = S.itemsOf(c.cur.part, 'acc');
    var cats = S.catsOf(c.cur.part, 'acc');
    var picked = {};
    (kit.accIds || []).forEach(function (id) { picked[id] = true; });
    var cat = '__all__', q = '';

    var layer = document.getElementById('om-popup-slot') || E.host.root;
    var ov = document.createElement('div');
    ov.className = 'om3-dlg-overlay';
    ov.style.pointerEvents = 'auto';
    ov.innerHTML = '<div class="om3-picker"><div class="om3-picker-hd"><b>为「' + esc(kit.name) + '」选择单品</b>' +
        '<input class="om3-input" id="om3p-q" placeholder="搜索单品…" /></div>' +
        '<div class="om3-picker-cats" id="om3p-cats"></div>' +
        '<div class="om3-picker-grid om3-scroll" id="om3p-grid"></div>' +
        '<div class="om3-picker-ft"><span class="om3-muted" id="om3p-n"></span><span style="flex:1"></span>' +
        '<button class="om3-btn" id="om3p-cancel">取消</button><button class="om3-btn primary" id="om3p-ok">确定</button></div></div>';
    layer.appendChild(ov);

    function paint() {
        var catsEl = ov.querySelector('#om3p-cats');
        catsEl.innerHTML = '<button class="om3-chip' + (cat === '__all__' ? ' on' : '') + '" data-c="__all__">全部</button>' +
            cats.map(function (x) { return '<button class="om3-chip' + (cat === x.name ? ' on' : '') + '" data-c="' + esc(x.name) + '">' + esc(x.name) + '</button>'; }).join('');
        var list = accs.filter(function (a) {
            if (cat !== '__all__' && a.category !== cat) return false;
            if (q && ((a.name || '') + (a.description || '')).toLowerCase().indexOf(q) === -1) return false;
            return true;
        });
        var g = ov.querySelector('#om3p-grid');
        if (!accs.length) g.innerHTML = '<div class="om3-empty" style="grid-column:1/-1"><i class="fa-solid fa-gem"></i><span>还没有单品。<br>先到顶部「单品」标签里添加发型、妆容、饰品等。</span></div>';
        else if (!list.length) g.innerHTML = '<div class="om3-empty" style="grid-column:1/-1"><span>没有匹配的单品</span></div>';
        else g.innerHTML = list.map(function (a) {
            return '<div class="om3-pk' + (picked[a.id] ? ' sel' : '') + '" data-id="' + esc(a.id) + '"><div class="im">' +
                (a.imageData ? '<img src="' + esc(a.imageData) + '" alt="" loading="lazy" />' : esc(a.name)) + '</div>' +
                '<div class="nm">' + esc(a.name) + '</div><div class="ck"><i class="fa-solid fa-check"></i></div></div>';
        }).join('');
        ov.querySelector('#om3p-n').textContent = '已选 ' + Object.keys(picked).length + ' 件';
    }
    paint();
    ov.querySelector('#om3p-q').addEventListener('input', function () { q = this.value.trim().toLowerCase(); paint(); });
    ov.addEventListener('click', function (e) {
        if (e.target === ov || e.target.closest('#om3p-cancel')) { ov.remove(); return; }
        var ch = e.target.closest('[data-c]');
        if (ch) { cat = ch.dataset.c; paint(); return; }
        var pk = e.target.closest('.om3-pk');
        if (pk) { var id = pk.dataset.id; if (picked[id]) delete picked[id]; else picked[id] = true; pk.classList.toggle('sel'); ov.querySelector('#om3p-n').textContent = '已选 ' + Object.keys(picked).length + ' 件'; return; }
        if (e.target.closest('#om3p-ok')) {
            ov.remove();
            mutateKit(function (o) {
                var k = o.kits.filter(function (x) { return x.id === kitId; })[0]; if (!k) return false;
                var keep = (k.accIds || []).filter(function (id) { return picked[id]; });
                Object.keys(picked).forEach(function (id) { if (keep.indexOf(id) === -1) keep.push(id); });
                k.accIds = keep;
                k.disabledAccIds = (k.disabledAccIds || []).filter(function (id) { return keep.indexOf(id) !== -1; });
            });
        }
    });
}
