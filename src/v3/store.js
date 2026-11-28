// ── 穿搭管理器 v3 · 数据操作层 ───────────────────────────────
// 纯数据操作，不碰 DOM。直接使用 meta + partition API，
// 不再经过旧的 load()/save() 兼容层（避免名称↔ID 翻译带来的坑）。

import {
    loadMeta, saveMeta, loadPartition, savePartition, ensurePartition, deletePartition,
    currentPartKey, currentUserPartKey, syncActivePartitions, syncCurrentUserActivePartition,
    genId8
} from '../db.js';
import {
    SHARED_CHAR_KEY, SHARED_CHAR_LABEL, defPartition, partGetById, partGetAccById,
    ensureOutfitKits, cleanAccIdFromKits
} from '../data.js';
import { genId } from '../utils.js';

export { SHARED_CHAR_KEY, SHARED_CHAR_LABEL };

var DEFAULT_USER_LABEL = '默认衣柜';


// ── 分类自愈 ─────────────────────────────────────────────
// 旧数据里分类可能是纯字符串、混合格式、空名，或条目引用了分类表里没有的分类。
// 统一规范成 [{name, children:[字符串]}]，并把「条目在用但分类表缺失」的分类补回来。
function healCats(part, kind) {
    var K = KINDS[kind];
    var cats = Array.isArray(part[K.cats]) ? part[K.cats] : [];
    var items = Array.isArray(part[K.items]) ? part[K.items] : [];
    var out = [], idx = {};
    function addCat(name) {
        if (typeof name !== 'string') return null;
        name = name.trim();
        if (!name) return null;
        if (!idx[name]) { idx[name] = { name: name, children: [] }; out.push(idx[name]); }
        return idx[name];
    }
    function addSub(cat, sub) {
        var sn = typeof sub === 'string' ? sub : (sub && typeof sub === 'object' ? sub.name : '');
        if (typeof sn !== 'string') return;
        sn = sn.trim();
        if (sn && cat.children.indexOf(sn) === -1) cat.children.push(sn);
    }
    cats.forEach(function (c) {
        var obj = addCat(typeof c === 'string' ? c : (c && typeof c === 'object' ? c.name : ''));
        if (obj && c && typeof c === 'object' && Array.isArray(c.children)) c.children.forEach(function (s) { addSub(obj, s); });
    });
    items.forEach(function (o) {
        var cn = typeof o.category === 'string' ? o.category.trim() : '';
        if (!cn) return;
        var obj = addCat(cn);
        if (o.category !== cn) o.category = cn;
        if (typeof o.subCategory === 'string' && o.subCategory.trim()) addSub(obj, o.subCategory);
    });
    var changed = JSON.stringify(out) !== JSON.stringify(cats) || !Array.isArray(part[K.cats]);
    if (changed) part[K.cats] = out;
    return changed;
}

export function healPart(part) {
    var a = healCats(part, 'outfit');
    var b = healCats(part, 'acc');
    return a || b;
}

// ══════════════════════════════════════════════════════════
//  当前衣柜
// ══════════════════════════════════════════════════════════

// 返回当前视角描述：{ kind:'user'|'shared'|'char', charId, partKey, part, label }
export function getCurrent() {
    var meta = loadMeta();
    var partKey = currentPartKey();
    var part = loadPartition(partKey);
    if (healPart(part)) savePartition(partKey, part);
    if (meta.currentView === 'char' && meta.currentChar) {
        if (meta.currentChar === SHARED_CHAR_KEY) {
            return { kind: 'shared', charId: SHARED_CHAR_KEY, partKey: partKey, part: part, label: SHARED_CHAR_LABEL };
        }
        var ch = findChar(meta.currentChar);
        return { kind: 'char', charId: meta.currentChar, partKey: partKey, part: part, label: ch ? ch.name : '未知角色' };
    }
    return { kind: 'user', charId: '', partKey: partKey, part: part, label: 'User' };
}

export function selectUser() {
    var m = loadMeta();
    m.currentView = 'user';
    saveMeta(m);
}

export function selectChar(charId) {
    var m = loadMeta();
    m.currentView = 'char';
    m.currentChar = charId;
    saveMeta(m);
    var ch = charId === SHARED_CHAR_KEY ? { partKey: 'char:__shared__' } : findChar(charId);
    if (ch) ensurePartition(ch.partKey);
}

// ══════════════════════════════════════════════════════════
//  角色
// ══════════════════════════════════════════════════════════

export function listChars() {
    var m = loadMeta();
    return (m.charIndex || []).filter(function (c) { return c && c.id !== SHARED_CHAR_KEY; });
}

export function findChar(id) {
    var arr = loadMeta().charIndex || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
}

export function charStats(partKey) {
    var p = loadPartition(partKey);
    return { outfits: (p.outfits || []).length, accessories: (p.accessories || []).length, active: (p.activeIds || []).length };
}

export function addChar(name) {
    name = (name || '').trim();
    if (!name) return { ok: false, msg: '角色名不能为空' };
    if (name === SHARED_CHAR_KEY) return { ok: false, msg: '此名称为系统保留' };
    var m = loadMeta();
    for (var i = 0; i < (m.charIndex || []).length; i++) {
        if (m.charIndex[i].name === name) return { ok: false, msg: '角色「' + name + '」已存在' };
    }
    var id = 'c_' + genId8();
    var partKey = 'char:' + id;
    savePartition(partKey, defPartition());
    m.charIndex.push({ id: id, name: name, partKey: partKey });
    m.currentView = 'char';
    m.currentChar = id;
    saveMeta(m);
    return { ok: true, id: id };
}

export function renameChar(id, name) {
    name = (name || '').trim();
    if (!name) return { ok: false, msg: '名称不能为空' };
    var m = loadMeta();
    var target = null;
    for (var i = 0; i < m.charIndex.length; i++) {
        var c = m.charIndex[i];
        if (c.id === id) target = c;
        else if (c.name === name) return { ok: false, msg: '角色「' + name + '」已存在' };
    }
    if (!target) return { ok: false, msg: '角色不存在' };
    target.name = name;
    saveMeta(m);
    return { ok: true };
}

export function deleteChar(id) {
    var m = loadMeta();
    var ch = null;
    m.charIndex = m.charIndex.filter(function (c) { if (c.id === id) { ch = c; return false; } return true; });
    if (!ch) return false;
    deletePartition(ch.partKey);
    if (m.activePartitions) delete m.activePartitions[ch.partKey];
    m.charFavorites = (m.charFavorites || []).filter(function (x) { return x !== id; });
    Object.keys(m.charGroups || {}).forEach(function (g) {
        m.charGroups[g] = (m.charGroups[g] || []).filter(function (x) { return x !== id; });
    });
    if (m.currentChar === id) m.currentChar = SHARED_CHAR_KEY;
    saveMeta(m);
    return true;
}

export function toggleCharFav(id) {
    var m = loadMeta();
    var i = (m.charFavorites || []).indexOf(id);
    if (i === -1) m.charFavorites.push(id); else m.charFavorites.splice(i, 1);
    saveMeta(m);
}

export function listGroups() {
    var m = loadMeta();
    return Object.keys(m.charGroups || {});
}

export function charGroupOf(id) {
    var g = loadMeta().charGroups || {};
    for (var k in g) if ((g[k] || []).indexOf(id) !== -1) return k;
    return '';
}

function validGroupName(name) {
    return !!name && name !== '__proto__' && name !== 'prototype' && name !== 'constructor';
}

// groupName 为空 = 移出分组
export function moveCharToGroup(id, groupName) {
    var m = loadMeta();
    if (!m.charGroups) m.charGroups = {};
    Object.keys(m.charGroups).forEach(function (g) {
        m.charGroups[g] = (m.charGroups[g] || []).filter(function (x) { return x !== id; });
    });
    if (groupName) {
        if (!validGroupName(groupName)) return { ok: false, msg: '分组名称不可用' };
        if (!Object.prototype.hasOwnProperty.call(m.charGroups, groupName)) m.charGroups[groupName] = [];
        m.charGroups[groupName].push(id);
    }
    saveMeta(m);
    return { ok: true };
}

export function renameGroup(oldName, newName) {
    newName = (newName || '').trim();
    var m = loadMeta();
    var g = m.charGroups || {};
    if (!validGroupName(newName)) return { ok: false, msg: '分组名称不可用' };
    if (newName === oldName) return { ok: true };
    if (Object.prototype.hasOwnProperty.call(g, newName)) return { ok: false, msg: '分组「' + newName + '」已存在' };
    var next = {};
    Object.keys(g).forEach(function (k) { next[k === oldName ? newName : k] = g[k]; });
    m.charGroups = next;
    saveMeta(m);
    return { ok: true };
}

// deleteMembers=true 连同角色衣柜一起删除
export function deleteGroup(name, deleteMembers) {
    var m = loadMeta();
    var members = ((m.charGroups || {})[name] || []).slice();
    delete m.charGroups[name];
    saveMeta(m);
    if (deleteMembers) members.forEach(function (id) { deleteChar(id); });
    return members.length;
}

// ══════════════════════════════════════════════════════════
//  User 预设（本质是多个 User 衣柜，可随时切换）
// ══════════════════════════════════════════════════════════

export function listPresets() {
    return (loadMeta().presets || []).slice();
}

export function currentPresetName() {
    var m = loadMeta();
    if (!m.activePresetId) return DEFAULT_USER_LABEL;
    var p = (m.presets || []).filter(function (x) { return x.id === m.activePresetId; })[0];
    return p ? p.name : DEFAULT_USER_LABEL;
}

export function switchPreset(id) {
    var m = loadMeta();
    m.activePresetId = id || null;
    saveMeta(m);
    var pk = currentUserPartKey();
    ensurePartition(pk);
    syncCurrentUserActivePartition();
}

export function createPreset(name, copyCurrent) {
    name = (name || '').trim();
    if (!name) return { ok: false, msg: '名称不能为空' };
    var m = loadMeta();
    var exist = (m.presets || []).some(function (p) { return p.name === name; });
    if (exist || name === DEFAULT_USER_LABEL) return { ok: false, msg: '预设「' + name + '」已存在' };
    var id = genId();
    var partKey = 'user:' + id;
    var part = defPartition();
    if (copyCurrent) {
        var src = loadPartition(currentUserPartKey());
        part = JSON.parse(JSON.stringify(src));
        part.activeIds = [];
    }
    savePartition(partKey, part);
    m.presets.push({ id: id, name: name, partKey: partKey });
    saveMeta(m);
    switchPreset(id);
    return { ok: true, id: id };
}

export function renamePreset(id, name) {
    name = (name || '').trim();
    if (!name) return { ok: false, msg: '名称不能为空' };
    var m = loadMeta();
    for (var i = 0; i < m.presets.length; i++) {
        if (m.presets[i].id !== id && m.presets[i].name === name) return { ok: false, msg: '预设「' + name + '」已存在' };
    }
    var p = m.presets.filter(function (x) { return x.id === id; })[0];
    if (!p) return { ok: false, msg: '预设不存在' };
    p.name = name;
    saveMeta(m);
    return { ok: true };
}

export function deletePreset(id) {
    var m = loadMeta();
    var p = m.presets.filter(function (x) { return x.id === id; })[0];
    if (!p) return false;
    var wasActive = m.activePresetId === id;
    m.presets = m.presets.filter(function (x) { return x.id !== id; });
    deletePartition(p.partKey);
    if (m.activePartitions) delete m.activePartitions[p.partKey];
    if (wasActive) m.activePresetId = null;
    saveMeta(m);
    if (wasActive) { ensurePartition(currentUserPartKey()); syncCurrentUserActivePartition(); }
    return true;
}

// ══════════════════════════════════════════════════════════
//  激活（注入选择）
// ══════════════════════════════════════════════════════════

// 切换当前衣柜中某套穿搭的激活状态；处理「通用衣柜 ↔ 单人衣柜」互斥
export function toggleActive(outfitId) {
    var cur = getCurrent();
    var part = cur.part;
    var ids = part.activeIds || [];
    var idx = ids.indexOf(outfitId);
    var nowOn = idx === -1;
    if (nowOn) ids.push(outfitId); else ids.splice(idx, 1);
    part.activeIds = ids;

    if (nowOn && cur.kind !== 'user') {
        var m = loadMeta();
        if (cur.kind === 'shared') {
            (m.charIndex || []).forEach(function (ci) {
                if (ci.id === SHARED_CHAR_KEY) return;
                var cp = loadPartition(ci.partKey);
                if (cp.activeIds && cp.activeIds.length) {
                    cp.activeIds = [];
                    savePartition(ci.partKey, cp);
                    syncActivePartitions(ci.partKey, []);
                }
            });
        } else {
            var sk = 'char:' + SHARED_CHAR_KEY;
            var sp = loadPartition(sk);
            if (sp.activeIds && sp.activeIds.length) {
                sp.activeIds = [];
                savePartition(sk, sp);
                syncActivePartitions(sk, []);
            }
        }
    }
    savePartition(cur.partKey, part);
    syncActivePartitions(cur.partKey, ids);
    return nowOn;
}

export function deactivateIn(partKey, outfitId) {
    var p = loadPartition(partKey);
    p.activeIds = (p.activeIds || []).filter(function (x) { return x !== outfitId; });
    savePartition(partKey, p);
    syncActivePartitions(partKey, p.activeIds);
}

export function clearAllActive() {
    var m = loadMeta();
    var keys = Object.keys(m.activePartitions || {});
    keys.forEach(function (pk) {
        var p = loadPartition(pk);
        p.activeIds = [];
        savePartition(pk, p);
        syncActivePartitions(pk, []);
    });
}

// 汇总所有激活项（用于状态栏）
export function collectActive() {
    var m = loadMeta();
    var out = [];
    var ap = m.activePartitions || {};
    var curUser = currentUserPartKey();
    Object.keys(ap).forEach(function (pk) {
        if (pk.indexOf('user:') === 0 && pk !== curUser) return;
        var part = loadPartition(pk);
        var owner;
        if (pk.indexOf('user:') === 0) owner = 'User';
        else if (pk === 'char:' + SHARED_CHAR_KEY) owner = SHARED_CHAR_LABEL;
        else { var ch = findChar(pk.substring(5)); owner = ch ? ch.name : pk.substring(5); }
        (part.activeIds || []).forEach(function (id) {
            var o = partGetById(part, id);
            if (o) out.push({ owner: owner, partKey: pk, outfit: o, part: part });
        });
    });
    return out;
}

// ══════════════════════════════════════════════════════════
//  条目 & 分类（outfit / acc 通用）
// ══════════════════════════════════════════════════════════

export var KINDS = {
    outfit: { items: 'outfits', cats: 'categories', label: '穿搭', unit: '套' },
    acc: { items: 'accessories', cats: 'accCategories', label: '单品', unit: '件' }
};

export function itemsOf(part, kind) { return part[KINDS[kind].items] || (part[KINDS[kind].items] = []); }
export function catsOf(part, kind) { return part[KINDS[kind].cats] || (part[KINDS[kind].cats] = []); }

export function findCat(part, kind, name) {
    var cs = catsOf(part, kind);
    for (var i = 0; i < cs.length; i++) if (cs[i].name === name) return cs[i];
    return null;
}

export function addCategory(part, kind, name) {
    name = (name || '').trim();
    if (!name) return { ok: false, msg: '名称不能为空' };
    if (findCat(part, kind, name)) return { ok: false, msg: '分类「' + name + '」已存在' };
    catsOf(part, kind).push({ name: name, children: [] });
    return { ok: true };
}

export function addSubCategory(part, kind, parent, name) {
    name = (name || '').trim();
    var c = findCat(part, kind, parent);
    if (!c) return { ok: false, msg: '父分类不存在' };
    if (!name) return { ok: false, msg: '名称不能为空' };
    if (!c.children) c.children = [];
    if (c.children.indexOf(name) !== -1) return { ok: false, msg: '子分类「' + name + '」已存在' };
    c.children.push(name);
    return { ok: true };
}

export function renameCategory(part, kind, oldName, newName) {
    newName = (newName || '').trim();
    if (!newName) return { ok: false, msg: '名称不能为空' };
    if (newName === oldName) return { ok: true };
    if (findCat(part, kind, newName)) return { ok: false, msg: '分类「' + newName + '」已存在' };
    var c = findCat(part, kind, oldName);
    if (!c) return { ok: false, msg: '分类不存在' };
    c.name = newName;
    itemsOf(part, kind).forEach(function (o) { if (o.category === oldName) o.category = newName; });
    return { ok: true };
}

export function renameSubCategory(part, kind, parent, oldSub, newSub) {
    newSub = (newSub || '').trim();
    var c = findCat(part, kind, parent);
    if (!c) return { ok: false, msg: '父分类不存在' };
    if (!newSub) return { ok: false, msg: '名称不能为空' };
    if (newSub === oldSub) return { ok: true };
    if ((c.children || []).indexOf(newSub) !== -1) return { ok: false, msg: '子分类「' + newSub + '」已存在' };
    var i = c.children.indexOf(oldSub);
    if (i === -1) return { ok: false, msg: '子分类不存在' };
    c.children[i] = newSub;
    itemsOf(part, kind).forEach(function (o) { if (o.category === parent && o.subCategory === oldSub) o.subCategory = newSub; });
    return { ok: true };
}

// 删除分类：其下条目变为「未分类」
export function deleteCategory(part, kind, name) {
    part[KINDS[kind].cats] = catsOf(part, kind).filter(function (c) { return c.name !== name; });
    itemsOf(part, kind).forEach(function (o) { if (o.category === name) { o.category = ''; o.subCategory = ''; } });
}

// 删除子分类：其下条目回到父分类（保留父分类）
export function deleteSubCategory(part, kind, parent, sub) {
    var c = findCat(part, kind, parent);
    if (c) c.children = (c.children || []).filter(function (s) { return s !== sub; });
    itemsOf(part, kind).forEach(function (o) { if (o.category === parent && o.subCategory === sub) o.subCategory = ''; });
}

export function reorderCategory(part, kind, fromName, toName) {
    var cs = catsOf(part, kind);
    var fi = -1, ti = -1;
    cs.forEach(function (c, i) { if (c.name === fromName) fi = i; if (c.name === toName) ti = i; });
    if (fi === -1 || ti === -1 || fi === ti) return false;
    var it = cs.splice(fi, 1)[0];
    cs.splice(ti, 0, it);
    return true;
}

export function moveItemsToCategory(part, kind, ids, cat, sub) {
    var set = {};
    ids.forEach(function (i) { set[i] = true; });
    var n = 0;
    itemsOf(part, kind).forEach(function (o) {
        if (set[o.id]) { o.category = cat || ''; o.subCategory = cat ? (sub || '') : ''; n++; }
    });
    return n;
}

export function catCounts(part, kind) {
    var items = itemsOf(part, kind);
    var res = { all: items.length, none: 0, byCat: {}, bySub: {} };
    items.forEach(function (o) {
        if (!o.category) { res.none++; return; }
        res.byCat[o.category] = (res.byCat[o.category] || 0) + 1;
        if (o.subCategory) {
            var k = o.category + '\u0001' + o.subCategory;
            res.bySub[k] = (res.bySub[k] || 0) + 1;
        }
    });
    return res;
}

export function subKey(cat, sub) { return cat + '\u0001' + sub; }

// ── 条目增删改 ──
export function getItem(part, kind, id) {
    return kind === 'outfit' ? partGetById(part, id) : partGetAccById(part, id);
}

export function createItem(kind, fields) {
    var base = {
        id: kind === 'outfit' ? genId() : 'a_' + genId().substring(0, 8),
        name: '', category: '', subCategory: '', description: '', imageData: null, createdAt: Date.now()
    };
    if (kind === 'outfit') { base.sceneTag = ''; base.favorite = false; base.kits = []; base.activeKitId = null; }
    for (var k in fields) base[k] = fields[k];
    return base;
}

export function deleteItems(cur, kind, ids) {
    var part = cur.part;
    var set = {};
    ids.forEach(function (i) { set[i] = true; });
    var key = KINDS[kind].items;
    part[key] = (part[key] || []).filter(function (o) { return !set[o.id]; });
    if (kind === 'outfit') {
        part.activeIds = (part.activeIds || []).filter(function (id) { return !set[id]; });
    } else {
        ids.forEach(function (id) { cleanAccIdFromKits(part, id); });
    }
    savePartition(cur.partKey, part);
    if (kind === 'outfit') syncActivePartitions(cur.partKey, part.activeIds);
}

export function duplicateItem(cur, kind, id) {
    var o = getItem(cur.part, kind, id);
    if (!o) return null;
    var copy = JSON.parse(JSON.stringify(o));
    copy.id = kind === 'outfit' ? genId() : 'a_' + genId().substring(0, 8);
    copy.name = (o.name || '') + ' 副本';
    copy.createdAt = Date.now();
    if (kind === 'outfit') { copy.kits = []; copy.activeKitId = null; copy.favorite = false; }
    var list = itemsOf(cur.part, kind);
    var at = list.indexOf(o);
    list.splice(at + 1, 0, copy);
    savePartition(cur.partKey, cur.part);
    return copy;
}

export function save(cur) {
    savePartition(cur.partKey, cur.part);
}

// ── 场景标签（跨衣柜汇总，按 tagOrder 排序）──
export function allSceneTags() {
    var m = loadMeta();
    var found = [];
    function scan(part) {
        (part.outfits || []).forEach(function (o) {
            var t = (o.sceneTag || '').trim();
            if (t && found.indexOf(t) === -1) found.push(t);
        });
    }
    var keys = ['user:__default__'];
    (m.presets || []).forEach(function (p) { keys.push(p.partKey); });
    (m.charIndex || []).forEach(function (c) { keys.push(c.partKey); });
    keys.forEach(function (k) { scan(loadPartition(k)); });
    var order = m.tagOrder || [];
    var sorted = [];
    order.forEach(function (t) { if (found.indexOf(t) !== -1) sorted.push(t); });
    found.forEach(function (t) { if (sorted.indexOf(t) === -1) sorted.push(t); });
    return sorted;
}

export { ensureOutfitKits };
