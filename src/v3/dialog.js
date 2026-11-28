// ── 穿搭管理器 v3 · 对话框 / 菜单 ─────────────────────────
// 取代原生 prompt()/confirm()，风格统一；返回 Promise。

import { esc, getPopupLayer } from '../utils.js';

function layer() { return getPopupLayer(); }

function mount(html, cls) {
    var ov = document.createElement('div');
    ov.className = 'om3-dlg-overlay ' + (cls || '');
    ov.innerHTML = html;
    layer().appendChild(ov);
    return ov;
}

function close(ov) { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }

// 文本输入
export function askText(opts) {
    return new Promise(function (resolve) {
        var ov = mount(
            '<div class="om3-dlg">' +
            '<div class="om3-dlg-title">' + esc(opts.title || '') + '</div>' +
            (opts.message ? '<div class="om3-dlg-msg">' + esc(opts.message) + '</div>' : '') +
            '<input class="om3-input" type="text" placeholder="' + esc(opts.placeholder || '') + '" value="' + esc(opts.value || '') + '" />' +
            '<div class="om3-dlg-foot"><button class="om3-btn" data-r="cancel">取消</button>' +
            '<button class="om3-btn primary" data-r="ok">' + esc(opts.okText || '确定') + '</button></div></div>'
        );
        var inp = ov.querySelector('input');
        setTimeout(function () { inp.focus(); inp.select(); }, 30);
        function done(v) { close(ov); resolve(v); }
        ov.addEventListener('click', function (e) {
            if (e.target === ov) return done(null);
            var b = e.target.closest('[data-r]');
            if (!b) return;
            if (b.dataset.r === 'cancel') done(null);
            else { var v = inp.value.trim(); if (!v && !opts.allowEmpty) { inp.focus(); return; } done(v); }
        });
        inp.addEventListener('keydown', function (e) {
            e.stopPropagation();
            if (e.key === 'Enter') ov.querySelector('[data-r="ok"]').click();
            if (e.key === 'Escape') done(null);
        });
    });
}

// 确认
export function askConfirm(opts) {
    return new Promise(function (resolve) {
        var ov = mount(
            '<div class="om3-dlg">' +
            '<div class="om3-dlg-title">' + esc(opts.title || '确认') + '</div>' +
            (opts.message ? '<div class="om3-dlg-msg">' + esc(opts.message).replace(/\n/g, '<br>') + '</div>' : '') +
            '<div class="om3-dlg-foot"><button class="om3-btn" data-r="cancel">取消</button>' +
            '<button class="om3-btn ' + (opts.danger ? 'danger' : 'primary') + '" data-r="ok">' + esc(opts.okText || '确定') + '</button></div></div>'
        );
        function done(v) { close(ov); resolve(v); }
        ov.addEventListener('click', function (e) {
            if (e.target === ov) return done(false);
            var b = e.target.closest('[data-r]');
            if (b) done(b.dataset.r === 'ok');
        });
        ov.tabIndex = -1; ov.focus();
        ov.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') done(false); if (e.key === 'Enter') done(true); });
    });
}

// 多选一：choices=[{value,label,desc?,danger?}]
export function askChoice(opts) {
    return new Promise(function (resolve) {
        var ov = mount(
            '<div class="om3-dlg">' +
            '<div class="om3-dlg-title">' + esc(opts.title || '') + '</div>' +
            (opts.message ? '<div class="om3-dlg-msg">' + esc(opts.message).replace(/\n/g, '<br>') + '</div>' : '') +
            '<div class="om3-choice-list">' + opts.choices.map(function (c) {
                return '<button class="om3-choice' + (c.danger ? ' danger' : '') + '" data-v="' + esc(c.value) + '">' +
                    '<b>' + esc(c.label) + '</b>' + (c.desc ? '<span>' + esc(c.desc) + '</span>' : '') + '</button>';
            }).join('') + '</div>' +
            '<div class="om3-dlg-foot"><button class="om3-btn" data-r="cancel">取消</button></div></div>'
        );
        function done(v) { close(ov); resolve(v); }
        ov.addEventListener('click', function (e) {
            if (e.target === ov) return done(null);
            var c = e.target.closest('.om3-choice');
            if (c) return done(c.dataset.v);
            if (e.target.closest('[data-r="cancel"]')) done(null);
        });
    });
}

// ── 弹出菜单（锚定在元素或坐标附近）──────────────────────
var openMenuEl = null;

export function closeMenu() {
    if (openMenuEl) { close(openMenuEl); openMenuEl = null; document.removeEventListener('mousedown', outside, true); }
}
function outside(e) {
    if (openMenuEl && !openMenuEl.contains(e.target)) closeMenu();
}

// items: [{label, icon, onClick, danger, divider, disabled, checked, hint}]
export function popMenu(anchor, items, opts) {
    closeMenu();
    opts = opts || {};
    var m = document.createElement('div');
    m.className = 'om3-menu';
    m.innerHTML = items.map(function (it, i) {
        if (it.divider) return '<div class="om3-menu-div"></div>';
        if (it.header) return '<div class="om3-menu-hdr">' + esc(it.header) + '</div>';
        return '<button class="om3-menu-item' + (it.danger ? ' danger' : '') + (it.checked ? ' checked' : '') + '"' +
            (it.disabled ? ' disabled' : '') + ' data-i="' + i + '">' +
            (it.icon ? '<i class="fa-solid ' + it.icon + '"></i>' : '<i class="fa-solid ' + (it.checked ? 'fa-check' : '') + '"></i>') +
            '<span>' + esc(it.label) + '</span>' + (it.hint ? '<em>' + esc(it.hint) + '</em>' : '') + '</button>';
    }).join('');
    layer().appendChild(m);
    m.style.pointerEvents = 'auto';
    // 定位
    var host = layer().getBoundingClientRect();
    var r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y, width: 0 };
    var mw = m.offsetWidth, mh = m.offsetHeight;
    var left = (opts.alignRight ? r.right - mw : r.left) - host.left;
    var top = r.bottom - host.top + 4;
    if (left + mw > host.width - 8) left = host.width - mw - 8;
    if (left < 8) left = 8;
    if (top + mh > host.height - 8) top = Math.max(8, r.top - host.top - mh - 4);
    m.style.left = left + 'px';
    m.style.top = top + 'px';
    m.addEventListener('click', function (e) {
        var b = e.target.closest('.om3-menu-item');
        if (!b || b.disabled) return;
        var it = items[parseInt(b.dataset.i, 10)];
        if (!opts.keepOpen) closeMenu();
        if (it && it.onClick) it.onClick();
    });
    openMenuEl = m;
    setTimeout(function () { document.addEventListener('mousedown', outside, true); }, 0);
    return m;
}
