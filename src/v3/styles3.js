// ── 穿搭管理器 v3 · 样式 ────────────────────────────────────
// 全部以 om3- 为前缀；同时覆盖旧版 .om-light/.om-dark 变量，
// 让仍在使用的旧弹窗（批量导入/AI 批量描述/移动等）风格保持一致。

var ID = 'om3-style';

export function injectStyles3() {
    var old = document.getElementById(ID);
    if (old) old.parentNode.removeChild(old);
    var s = document.createElement('style');
    s.id = ID;
    s.textContent = CSS;
    document.head.appendChild(s);
}

var CSS = `
.om3{
  --a:var(--om3-accent,#7c6daf);
  --a-soft:color-mix(in srgb,var(--a) 14%,transparent);
  --a-line:color-mix(in srgb,var(--a) 55%,transparent);
  --ok:#3fb27f; --danger:#e5646b; --warn:#e0a030;
  --r:12px; --r-s:8px;
  font-family:var(--mainFontFamily,system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif);
  font-size:14px;
}
.om3.om-light{
  --bg:#f4f4f7; --panel:#ffffff; --panel2:#f0f0f5; --text:#1b1b21; --muted:#6c6c7a; --line:rgba(20,20,40,.10);
  --card:#ffffff; --shadow:0 1px 2px rgba(0,0,0,.06),0 6px 20px rgba(20,20,40,.06);
  --om-bg:#f4f4f7;--om-bg2:#ececf1;--om-text:#1b1b21;--om-border:rgba(0,0,0,.14);--om-card-bg:#fff;--om-card-img-bg:#e8e8ee;--om-head-bg:rgba(255,255,255,.8);
}
.om3.om-dark{
  --bg:#141418; --panel:#1b1b21; --panel2:#23232b; --text:#ececf1; --muted:#9a9aa8; --line:rgba(255,255,255,.09);
  --card:#202028; --shadow:0 1px 2px rgba(0,0,0,.4),0 8px 24px rgba(0,0,0,.35);
  --om-bg:#16161a;--om-bg2:#1e1e24;--om-text:#eee;--om-border:rgba(255,255,255,.1);--om-card-bg:#202026;--om-card-img-bg:#25252d;--om-head-bg:rgba(0,0,0,.3);
}
.om3.om-overlay{background:var(--bg);color:var(--text);}
.om3 *{box-sizing:border-box;}
.om3 button{font-family:inherit;}
.om3-app{flex:1;min-height:0;display:flex;flex-direction:column;position:relative;}

/* ── 通用控件 ── */
.om3-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 13px;border-radius:var(--r-s);
  border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;font-size:13px;white-space:nowrap;transition:.15s;}
.om3-btn:hover{border-color:var(--a-line);color:var(--a);}
.om3-btn.primary{background:var(--a);border-color:var(--a);color:#fff;font-weight:600;}
.om3-btn.primary:hover{filter:brightness(1.08);color:#fff;}
.om3-btn.danger{background:var(--danger);border-color:var(--danger);color:#fff;}
.om3-btn.ghost{border-color:transparent;background:transparent;}
.om3-btn.ghost:hover{background:var(--panel2);}
.om3-btn.sm{height:26px;padding:0 9px;font-size:12px;}
.om3-btn.on{background:var(--a-soft);border-color:var(--a-line);color:var(--a);}
.om3-btn:disabled{opacity:.45;cursor:not-allowed;}
.om3-ibtn{width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border-radius:var(--r-s);border:none;
  background:transparent;color:var(--muted);cursor:pointer;font-size:14px;flex-shrink:0;transition:.15s;}
.om3-ibtn:hover{background:var(--panel2);color:var(--text);}
.om3-ibtn.on{color:var(--a);background:var(--a-soft);}
.om3-input,.om3-select,.om3-textarea{width:100%;background:var(--panel2);border:1px solid var(--line);border-radius:var(--r-s);
  color:var(--text);padding:7px 10px;font-size:13px;font-family:inherit;outline:none;transition:.15s;}
.om3-input:focus,.om3-select:focus,.om3-textarea:focus{border-color:var(--a);box-shadow:0 0 0 3px var(--a-soft);}
.om3-textarea{resize:vertical;line-height:1.55;min-height:70px;}
.om3-select{appearance:auto;}
.om3-chip{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 10px;border-radius:13px;border:1px solid var(--line);
  background:var(--panel);color:var(--text);font-size:12px;cursor:pointer;white-space:nowrap;transition:.15s;}
.om3-chip:hover{border-color:var(--a-line);}
.om3-chip.on{background:var(--a);border-color:var(--a);color:#fff;}
.om3-chip em{font-style:normal;opacity:.55;font-size:11px;}
.om3-muted{color:var(--muted);}
.om3-scroll{overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--line) transparent;}
.om3-scroll::-webkit-scrollbar{width:7px;height:7px;}
.om3-scroll::-webkit-scrollbar-thumb{background:var(--line);border-radius:4px;}

/* ── 顶栏 ── */
.om3-top{display:flex;align-items:center;gap:10px;padding:8px 14px;padding-top:max(8px,env(safe-area-inset-top,8px));
  background:var(--panel);border-bottom:1px solid var(--line);flex-shrink:0;}
.om3-brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px;white-space:nowrap;}
.om3-brand i{color:var(--a);}
.om3-brand small{font-size:11px;font-weight:600;color:var(--muted);}
.om3-crumb{display:flex;align-items:center;gap:6px;min-width:0;color:var(--muted);font-size:13px;}
.om3-crumb b{color:var(--text);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px;}
.om3-preset-btn{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px;border-radius:13px;background:var(--panel2);
  border:1px solid var(--line);color:var(--text);cursor:pointer;font-size:12px;}
.om3-preset-btn:hover{border-color:var(--a-line);}
.om3-tabs{display:inline-flex;background:var(--panel2);border-radius:10px;padding:3px;gap:2px;margin-left:6px;}
.om3-tab{border:none;background:transparent;color:var(--muted);height:28px;padding:0 14px;border-radius:8px;cursor:pointer;font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px;}
.om3-tab em{font-style:normal;font-size:11px;opacity:.7;font-weight:500;}
.om3-tab.on{background:var(--panel);color:var(--a);box-shadow:0 1px 3px rgba(0,0,0,.12);}
.om3-spacer{flex:1;}
.om3-search{position:relative;width:240px;max-width:32vw;}
.om3-search i{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--muted);font-size:12px;pointer-events:none;}
.om3-search input{padding-left:30px;height:32px;}
.om3-menu-btn{display:none;}

/* ── 主体三栏 ── */
.om3-body{flex:1;min-height:0;display:flex;position:relative;}
.om3-side{width:232px;flex-shrink:0;display:flex;flex-direction:column;background:var(--panel);border-right:1px solid var(--line);min-height:0;}
.om3-cats{width:204px;flex-shrink:0;display:flex;flex-direction:column;border-right:1px solid var(--line);background:var(--bg);min-height:0;}
.om3-main{flex:1;min-width:0;display:flex;flex-direction:column;position:relative;}
.om3-side-hd,.om3-cats-hd{display:flex;align-items:center;gap:6px;padding:10px 12px 6px;font-size:11px;font-weight:700;letter-spacing:.06em;color:var(--muted);text-transform:uppercase;}
.om3-side-hd span,.om3-cats-hd span{flex:1;}
.om3-side-list{flex:1;min-height:0;padding:0 8px 10px;}

/* 衣柜侧栏 */
.om3-w{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:9px;cursor:pointer;position:relative;color:var(--text);}
.om3-w:hover{background:var(--panel2);}
.om3-w.on{background:var(--a-soft);color:var(--a);font-weight:600;}
.om3-w .ico{width:22px;text-align:center;color:var(--muted);font-size:13px;flex-shrink:0;}
.om3-w.on .ico{color:var(--a);}
.om3-w .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.om3-w .ct{font-size:11px;color:var(--muted);flex-shrink:0;}
.om3-w .dot{width:7px;height:7px;border-radius:50%;background:var(--ok);flex-shrink:0;box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 25%,transparent);}
.om3-w .more{display:none;width:22px;height:22px;border:none;background:transparent;color:var(--muted);cursor:pointer;border-radius:6px;font-size:12px;}
.om3-w:hover .more{display:inline-flex;align-items:center;justify-content:center;}
.om3-w:hover .ct{display:none;}
.om3-w .more:hover{background:var(--line);color:var(--text);}
.om3-w.drop{outline:2px dashed var(--a);}
.om3-gh{display:flex;align-items:center;gap:6px;padding:10px 8px 4px;font-size:12px;color:var(--muted);cursor:pointer;font-weight:600;}
.om3-gh i.ar{font-size:9px;width:10px;transition:.15s;}
.om3-gh.col i.ar{transform:rotate(-90deg);}
.om3-gh .more{margin-left:auto;display:none;}
.om3-gh:hover .more{display:inline-flex;}
.om3-sep{height:1px;background:var(--line);margin:8px 6px;}
.om3-side-search{padding:0 10px 6px;position:relative;}
.om3-side-search i{position:absolute;left:20px;top:50%;transform:translateY(-62%);color:var(--muted);font-size:11px;pointer-events:none;}
.om3-side-search input{padding-left:28px;height:30px;font-size:12px;}

/* 分类树 */
.om3-cat-list{flex:1;min-height:0;padding:0 8px 10px;}
.om3-c{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;cursor:pointer;font-size:13px;position:relative;}
.om3-c:hover{background:var(--panel2);}
.om3-c.on{background:var(--a);color:#fff;font-weight:600;}
.om3-c.on .ct{color:rgba(255,255,255,.8);}
.om3-c .tw{width:14px;text-align:center;font-size:9px;color:var(--muted);flex-shrink:0;transition:.15s;}
.om3-c.on .tw{color:rgba(255,255,255,.8);}
.om3-c.open .tw{transform:rotate(90deg);}
.om3-c .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.om3-c .ct{font-size:11px;color:var(--muted);}
.om3-c .more{display:none;width:20px;height:20px;border:none;background:transparent;color:inherit;opacity:.7;cursor:pointer;border-radius:5px;font-size:11px;}
.om3-c:hover .more{display:inline-flex;align-items:center;justify-content:center;}
.om3-c:hover .ct{display:none;}
.om3-c .more:hover{background:rgba(127,127,127,.25);opacity:1;}
.om3-c.sub{padding-left:30px;font-size:12.5px;}
.om3-c.drop{outline:2px dashed var(--a);outline-offset:-2px;background:var(--a-soft);}
.om3-c.dragging{opacity:.4;}
.om3-c.dline{box-shadow:0 -2px 0 var(--a) inset;}
.om3-cat-add{display:flex;gap:6px;padding:6px 10px 10px;}
.om3-cat-empty{padding:14px 12px;font-size:12px;color:var(--muted);line-height:1.6;}

/* 工具条 */
.om3-tools{display:flex;align-items:center;gap:8px;padding:8px 14px;flex-shrink:0;flex-wrap:wrap;border-bottom:1px solid var(--line);background:var(--bg);}
.om3-tools .title{font-weight:700;font-size:14px;display:flex;align-items:center;gap:8px;min-width:0;}
.om3-tools .title small{font-weight:500;color:var(--muted);font-size:12px;}
.om3-batchbar{background:var(--a-soft);border-bottom:1px solid var(--a-line);}
.om3-filterbar{display:flex;gap:6px;padding:6px 14px;flex-wrap:wrap;border-bottom:1px solid var(--line);background:var(--bg);align-items:center;}
.om3-filterbar .lbl{font-size:11px;color:var(--muted);margin-right:2px;}

/* 网格 */
.om3-grid-area{flex:1;min-height:0;padding:14px;position:relative;}
.om3-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--om3-card,158px),1fr));gap:12px;align-content:start;}
.om3-card{position:relative;background:var(--card);border-radius:var(--r);overflow:hidden;cursor:pointer;border:2px solid transparent;
  box-shadow:var(--shadow);transition:transform .15s,border-color .15s;user-select:none;}
.om3-card:hover{transform:translateY(-2px);}
.om3-card.on{border-color:var(--a);}
.om3-card.sel{border-color:var(--warn);}
.om3-card.dragging{opacity:.45;}
.om3-img{position:relative;aspect-ratio:3/4;background:var(--panel2);overflow:hidden;}
.om3-img img{width:100%;height:100%;object-fit:cover;display:block;opacity:0;transition:opacity .25s;}
.om3-img img.ld{opacity:1;}
.om3-noimg{position:absolute;inset:0;padding:12px;display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--muted);overflow:hidden;
  background:linear-gradient(160deg,var(--panel2),var(--card));}
.om3-noimg b{color:var(--text);font-size:13px;}
.om3-noimg p{margin:0;line-height:1.5;display:-webkit-box;-webkit-line-clamp:7;-webkit-box-orient:vertical;overflow:hidden;}
.om3-grad{position:absolute;left:0;right:0;bottom:0;padding:26px 10px 9px;background:linear-gradient(transparent,rgba(0,0,0,.72));color:#fff;pointer-events:none;}
.om3-grad .n{font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.om3-grad .t{font-size:11px;opacity:.8;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.om3-badge{position:absolute;top:8px;left:8px;width:24px;height:24px;border-radius:50%;background:var(--a);color:#fff;display:flex;align-items:center;justify-content:center;
  font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.35);}
.om3-chk{position:absolute;top:8px;left:8px;width:24px;height:24px;border-radius:7px;border:2px solid #fff;background:rgba(0,0,0,.35);color:transparent;display:flex;align-items:center;justify-content:center;font-size:12px;}
.om3-card.sel .om3-chk{background:var(--warn);border-color:var(--warn);color:#fff;}
.om3-fav{position:absolute;top:8px;right:8px;color:#ffd24d;font-size:13px;text-shadow:0 1px 4px rgba(0,0,0,.6);}
.om3-kitb{position:absolute;top:38px;left:8px;padding:2px 7px;border-radius:10px;background:rgba(0,0,0,.55);color:#fff;font-size:10px;}
.om3-hover{position:absolute;top:6px;right:6px;display:none;gap:4px;}
.om3-card:hover .om3-hover{display:flex;}
.om3-card:hover .om3-fav{display:none;}
.om3-hover button{width:26px;height:26px;border:none;border-radius:7px;background:rgba(0,0,0,.6);color:#fff;cursor:pointer;font-size:11px;}
.om3-hover button:hover{background:var(--a);}
.om3-add{aspect-ratio:3/4;border:2px dashed var(--line);border-radius:var(--r);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;
  color:var(--muted);cursor:pointer;font-size:13px;transition:.15s;}
.om3-add:hover{border-color:var(--a);color:var(--a);background:var(--a-soft);}
.om3-add i{font-size:20px;}
.om3-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:60px 20px;color:var(--muted);text-align:center;line-height:1.7;}
.om3-empty i{font-size:34px;opacity:.5;}
.om3-dropzone{position:absolute;inset:8px;border:3px dashed var(--a);border-radius:16px;background:var(--a-soft);display:none;align-items:center;justify-content:center;
  font-size:16px;font-weight:700;color:var(--a);z-index:5;pointer-events:none;}
.om3-grid-area.filedrag .om3-dropzone{display:flex;}

/* 状态栏 */
.om3-status{display:flex;align-items:center;gap:10px;padding:8px 14px;padding-bottom:max(8px,env(safe-area-inset-bottom,8px));background:var(--panel);border-top:1px solid var(--line);flex-shrink:0;position:relative;}
.om3-status .dot{width:9px;height:9px;border-radius:50%;background:var(--muted);flex-shrink:0;}
.om3-status .dot.g{background:var(--ok);box-shadow:0 0 0 4px color-mix(in srgb,var(--ok) 22%,transparent);}
.om3-status .txt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;font-size:13px;}
.om3-status .txt:hover{color:var(--a);}
.om3-status .inj{font-size:12px;color:var(--muted);cursor:pointer;padding:3px 8px;border-radius:6px;}
.om3-status .inj:hover{background:var(--panel2);color:var(--a);}
.om3-pop{position:absolute;left:12px;bottom:100%;margin-bottom:8px;width:min(520px,calc(100% - 24px));max-height:55vh;background:var(--panel);border:1px solid var(--line);border-radius:14px;
  box-shadow:var(--shadow);z-index:20;display:flex;flex-direction:column;}
.om3-pop-hd{display:flex;align-items:center;padding:10px 14px;font-weight:700;border-bottom:1px solid var(--line);gap:8px;}
.om3-pop-hd span{flex:1;}
.om3-pop-body{padding:8px 12px 12px;}
.om3-own{margin-top:8px;}
.om3-own h4{margin:0 0 6px;font-size:12px;color:var(--muted);font-weight:700;}
.om3-act{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:var(--panel2);margin-bottom:5px;}
.om3-act .th{width:32px;height:42px;border-radius:5px;object-fit:cover;background:var(--line);flex-shrink:0;}
.om3-act .nm{flex:1;min-width:0;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.om3-act .nm small{display:block;color:var(--muted);font-size:11px;}
.om3-act select{width:auto;max-width:130px;height:26px;padding:0 6px;font-size:12px;}

/* 编辑抽屉 */
.om3-drawer{position:absolute;top:0;right:0;bottom:0;width:min(420px,100%);background:var(--panel);border-left:1px solid var(--line);box-shadow:-12px 0 32px rgba(0,0,0,.22);
  z-index:30;display:flex;flex-direction:column;animation:om3-slide .18s ease;}
@keyframes om3-slide{from{transform:translateX(30px);opacity:0}to{transform:none;opacity:1}}
.om3-dr-hd{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line);font-weight:700;}
.om3-dr-hd span{flex:1;}
.om3-dr-body{flex:1;min-height:0;padding:14px;display:flex;flex-direction:column;gap:14px;}
.om3-dr-ft{display:flex;gap:8px;padding:10px 14px;padding-bottom:max(10px,env(safe-area-inset-bottom,10px));border-top:1px solid var(--line);}
.om3-dr-ft .sp{flex:1;}
.om3-f{display:flex;flex-direction:column;gap:6px;}
.om3-f>label{font-size:12px;font-weight:600;color:var(--muted);display:flex;align-items:center;gap:6px;}
.om3-f>label small{font-weight:400;opacity:.8;}
.om3-row{display:flex;gap:8px;align-items:center;}
.om3-row>*{min-width:0;}
.om3-upload{position:relative;aspect-ratio:4/3;border:2px dashed var(--line);border-radius:var(--r);background:var(--panel2);display:flex;align-items:center;justify-content:center;
  cursor:pointer;overflow:hidden;color:var(--muted);transition:.15s;}
.om3-upload:hover,.om3-upload.drag{border-color:var(--a);background:var(--a-soft);}
.om3-upload.has{border-style:solid;}
.om3-upload img{width:100%;height:100%;object-fit:contain;background:#000;}
.om3-upload .ph{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:13px;text-align:center;line-height:1.5;}
.om3-upload .ph i{font-size:24px;}
.om3-upload .ctl{position:absolute;right:8px;top:8px;display:flex;gap:6px;}
.om3-upload .ctl button{width:28px;height:28px;border:none;border-radius:8px;background:rgba(0,0,0,.65);color:#fff;cursor:pointer;}
.om3-upload .ctl button:hover{background:var(--a);}
.om3-tagchips{display:flex;flex-wrap:wrap;gap:6px;}
.om3-kit{border:1px solid var(--line);border-radius:var(--r);padding:10px;background:var(--panel2);}
.om3-kit.on{border-color:var(--a-line);background:var(--a-soft);}
.om3-kit-hd{display:flex;align-items:center;gap:6px;margin-bottom:8px;}
.om3-kit-hd b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.om3-kit-items{display:flex;flex-wrap:wrap;gap:6px;}
.om3-ki{position:relative;width:54px;}
.om3-ki .im{width:54px;height:68px;border-radius:7px;background:var(--line);overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:10px;text-align:center;padding:3px;color:var(--muted);}
.om3-ki .im img{width:100%;height:100%;object-fit:cover;}
.om3-ki.off .im{opacity:.3;filter:grayscale(1);}
.om3-ki .x{position:absolute;top:-5px;right:-5px;width:18px;height:18px;border-radius:50%;border:none;background:var(--danger);color:#fff;font-size:9px;cursor:pointer;display:none;}
.om3-ki:hover .x{display:block;}
.om3-ki .lb{font-size:10px;color:var(--muted);text-align:center;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.om3-ki .eye{position:absolute;bottom:16px;left:3px;width:18px;height:18px;border-radius:5px;border:none;background:rgba(0,0,0,.6);color:#fff;font-size:9px;cursor:pointer;display:none;}
.om3-ki:hover .eye{display:block;}

/* 设置页 */
.om3-set{position:absolute;inset:0;z-index:40;background:var(--bg);display:flex;flex-direction:column;animation:om-fadein .15s ease;}
.om3-set-body{flex:1;min-height:0;display:flex;}
.om3-set-nav{width:190px;flex-shrink:0;border-right:1px solid var(--line);background:var(--panel);padding:10px 8px;display:flex;flex-direction:column;gap:2px;}
.om3-set-nav button{display:flex;align-items:center;gap:10px;height:38px;padding:0 12px;border:none;background:transparent;color:var(--text);border-radius:9px;cursor:pointer;font-size:13.5px;text-align:left;}
.om3-set-nav button:hover{background:var(--panel2);}
.om3-set-nav button.on{background:var(--a-soft);color:var(--a);font-weight:700;}
.om3-set-nav i{width:18px;text-align:center;}
.om3-set-pane{flex:1;min-width:0;padding:20px 28px 60px;}
.om3-set-pane-in{max-width:760px;margin:0 auto;display:flex;flex-direction:column;gap:18px;}
.om3-card-box{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:16px;display:flex;flex-direction:column;gap:12px;}
.om3-card-box h3{margin:0;font-size:14px;display:flex;align-items:center;gap:8px;}
.om3-card-box h3 small{font-weight:400;color:var(--muted);font-size:12px;}
.om3-hint{font-size:12px;color:var(--muted);line-height:1.6;}
.om3-hint code,.om3-code{background:var(--panel2);padding:1px 6px;border-radius:5px;font-size:11.5px;color:var(--a);cursor:pointer;}
.om3-seg{display:inline-flex;background:var(--panel2);padding:3px;border-radius:9px;gap:2px;flex-wrap:wrap;}
.om3-seg button{border:none;background:transparent;color:var(--muted);height:30px;padding:0 14px;border-radius:7px;cursor:pointer;font-size:13px;}
.om3-seg button.on{background:var(--panel);color:var(--a);font-weight:700;box-shadow:0 1px 3px rgba(0,0,0,.14);}
.om3-sw{display:flex;align-items:center;justify-content:space-between;gap:12px;}
.om3-sw .t{font-size:13px;}
.om3-sw .t small{display:block;color:var(--muted);font-size:12px;margin-top:2px;}
.om3-toggle{position:relative;width:40px;height:22px;border-radius:11px;background:var(--line);cursor:pointer;border:none;flex-shrink:0;transition:.15s;}
.om3-toggle::after{content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:.15s;box-shadow:0 1px 3px rgba(0,0,0,.3);}
.om3-toggle.on{background:var(--a);}
.om3-toggle.on::after{left:21px;}
.om3-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;}
.om3-stat{background:var(--panel2);border-radius:10px;padding:10px 12px;}
.om3-stat b{display:block;font-size:20px;}
.om3-stat span{font-size:12px;color:var(--muted);}
.om3-swatches{display:flex;gap:8px;flex-wrap:wrap;}
.om3-sw-c{width:28px;height:28px;border-radius:50%;border:3px solid transparent;cursor:pointer;outline:1px solid var(--line);}
.om3-sw-c.on{border-color:var(--panel);outline:2px solid var(--a);}
.om3-preview{white-space:pre-wrap;font-size:12px;line-height:1.6;background:var(--panel2);border:1px dashed var(--line);border-radius:8px;padding:10px 12px;color:var(--muted);}

/* 对话框 / 菜单 */
.om3-dlg-overlay{position:absolute;inset:0;z-index:60;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;pointer-events:auto;animation:om-fadein .12s ease;padding:16px;}
.om3-dlg{width:min(420px,100%);background:var(--panel);color:var(--text);border-radius:14px;padding:18px;box-shadow:var(--shadow);display:flex;flex-direction:column;gap:12px;max-height:88vh;overflow:auto;}
.om3-dlg-title{font-weight:700;font-size:15px;}
.om3-dlg-msg{font-size:13px;color:var(--muted);line-height:1.65;}
.om3-dlg-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:4px;}
.om3-choice-list{display:flex;flex-direction:column;gap:8px;}
.om3-choice{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);color:var(--text);cursor:pointer;}
.om3-choice:hover{border-color:var(--a-line);}
.om3-choice.danger b{color:var(--danger);}
.om3-choice span{font-size:12px;color:var(--muted);}
.om3-menu{position:absolute;z-index:70;min-width:176px;max-width:280px;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:11px;padding:5px;box-shadow:var(--shadow);max-height:60vh;overflow:auto;}
.om3-menu-item{display:flex;align-items:center;gap:9px;width:100%;padding:7px 10px;border:none;background:transparent;color:inherit;border-radius:7px;cursor:pointer;font-size:13px;text-align:left;}
.om3-menu-item i{width:16px;text-align:center;color:var(--muted);font-size:12px;}
.om3-menu-item span{flex:1;}
.om3-menu-item em{font-style:normal;font-size:11px;color:var(--muted);}
.om3-menu-item:hover{background:var(--panel2);}
.om3-menu-item.danger,.om3-menu-item.danger i{color:var(--danger);}
.om3-menu-item.checked{color:var(--a);font-weight:600;}
.om3-menu-item.checked i{color:var(--a);}
.om3-menu-item:disabled{opacity:.4;cursor:default;}
.om3-menu-div{height:1px;background:var(--line);margin:4px 2px;}
.om3-menu-hdr{padding:6px 10px 3px;font-size:11px;color:var(--muted);font-weight:700;}

/* 单品选择器 */
.om3-picker{width:min(720px,100%);height:min(620px,92vh);background:var(--panel);border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:var(--shadow);}
.om3-picker-hd{padding:12px 14px;border-bottom:1px solid var(--line);display:flex;gap:8px;align-items:center;}
.om3-picker-hd b{flex:0 0 auto;}
.om3-picker-cats{display:flex;gap:6px;padding:8px 14px;overflow-x:auto;border-bottom:1px solid var(--line);flex-shrink:0;}
.om3-picker-grid{flex:1;min-height:0;padding:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px;align-content:start;}
.om3-picker-ft{padding:10px 14px;border-top:1px solid var(--line);display:flex;gap:8px;align-items:center;}
.om3-pk{border-radius:9px;overflow:hidden;border:2px solid transparent;cursor:pointer;background:var(--card);position:relative;}
.om3-pk.sel{border-color:var(--a);}
.om3-pk .im{aspect-ratio:3/4;background:var(--panel2);display:flex;align-items:center;justify-content:center;font-size:11px;padding:6px;text-align:center;color:var(--muted);}
.om3-pk .im img{width:100%;height:100%;object-fit:cover;}
.om3-pk .nm{padding:4px 6px;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.om3-pk .ck{position:absolute;top:5px;right:5px;width:20px;height:20px;border-radius:50%;background:var(--a);color:#fff;display:none;align-items:center;justify-content:center;font-size:10px;}
.om3-pk.sel .ck{display:flex;}

/* 旧弹窗兼容微调 */
.om3 .om-sheet{border-radius:16px 16px 0 0;}
.om3 .om-btn-safe{background:var(--a) !important;border-color:var(--a) !important;}

/* ── 响应式 ── */
@media (max-width:900px){
  .om3-cats{position:absolute;left:0;top:0;bottom:0;z-index:25;width:230px;transform:translateX(-102%);transition:transform .2s;box-shadow:12px 0 30px rgba(0,0,0,.3);}
  .om3.show-cats .om3-cats{transform:none;}
}
@media (max-width:720px){
  .om3-side{position:absolute;left:0;top:0;bottom:0;z-index:26;width:260px;transform:translateX(-102%);transition:transform .2s;box-shadow:12px 0 30px rgba(0,0,0,.3);}
  .om3.show-side .om3-side{transform:none;}
  .om3-menu-btn{display:inline-flex;}
  .om3-search{width:auto;flex:1;max-width:none;}
  .om3-crumb,.om3-brand small{display:none;}
  .om3-grid{--om3-card:128px;gap:9px;}
  .om3-grid-area{padding:10px;}
  .om3-set-body{flex-direction:column;}
  .om3-set-nav{width:auto;flex-direction:row;overflow-x:auto;border-right:none;border-bottom:1px solid var(--line);}
  .om3-set-nav button{flex-shrink:0;}
  .om3-set-pane{padding:14px 12px 60px;}
  .om3-drawer{width:100%;}
  .om3-tabs{margin-left:0;}
}
`;
