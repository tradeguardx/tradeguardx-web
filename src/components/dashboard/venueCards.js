/* Shared by VenuePicker and MtBrokerServerPicker: the venue card look (owner, 3 Dec 2026). */

/** A steady colour per broker name, so each monogram reads as its own tile. */
const BROKER_PALETTE = ['#2E7BEB', '#8B5CF6', '#0EA5A4', '#E4572E', '#D97706', '#DB2777', '#16A34A', '#0891B2'];
export function accentFor(name) {
  let h = 0;
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BROKER_PALETTE[h % BROKER_PALETTE.length];
}

export const VP_CSS = `
.vp-howto{margin-top:18px;padding:16px;border:1px solid var(--line);border-radius:15px;background:var(--surface)}
.vp-howto-head{display:flex;align-items:center;gap:13px}
.vp-howto-icon{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:color-mix(in srgb,#E11D2E 12%,transparent);color:#E11D2E;flex:none}
.vp-howto-all{color:var(--mint);font-weight:600;text-decoration:none;white-space:nowrap}
.vp-howto-title{margin:0;font-size:14.5px;font-weight:650}
.vp-howto-sub{margin:3px 0 0;font-size:12px;color:var(--ink-3)}
.vp-howto-list{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.vp-howto-item{display:inline-flex;align-items:center;gap:8px;padding:8px 13px 8px 9px;border:1px solid var(--line);border-radius:999px;background:var(--surface-2);color:var(--ink);text-decoration:none;cursor:pointer;font:inherit;font-size:13px;font-weight:600;white-space:nowrap;transition:border-color .15s ease,transform .15s ease}
.vp-howto-item:hover{border-color:#E11D2E;transform:translateY(-1px)}
.vp-howto-play{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:color-mix(in srgb,#E11D2E 14%,transparent);color:#E11D2E;font-size:9px}
.vp-howto-read{background:color-mix(in srgb,var(--ink-3) 14%,transparent);color:var(--ink-2);font-size:11px}
@media (prefers-reduced-motion:reduce){.vp-howto-item{transition:none}.vp-howto-item:hover{transform:none}}
.vp-find{margin-top:14px;padding:16px;border:1px solid var(--line);border-radius:15px;background:var(--surface)}
.vp-find-label{display:block;font-size:14.5px;font-weight:650}
.vp-find-box{display:flex;align-items:center;gap:9px;margin-top:10px;padding:0 13px;border:1px solid var(--line-strong);border-radius:11px;background:var(--surface-2);color:var(--ink-3);transition:border-color .15s ease}
.vp-find-box:focus-within{border-color:#2E7BEB}
.vp-find-box input{flex:1;min-width:0;padding:11px 0;border:0;outline:0;background:transparent;color:var(--ink);font-size:14.5px}
.vp-find-hits{display:flex;flex-wrap:wrap;gap:8px;margin-top:11px}
.vp-chip{display:inline-flex;align-items:center;gap:7px;padding:7px 12px;border:1px solid var(--line-strong);border-radius:999px;background:var(--surface-2);font-size:13px;font-weight:600;color:var(--ink);cursor:pointer;transition:border-color .15s ease}
.vp-chip:hover{border-color:#2E7BEB}
.vp-chip-ok{display:grid;place-items:center;width:16px;height:16px;border-radius:50%;background:rgba(0,212,170,.15);color:var(--mint);font-size:10px}
.vp-chip-ghost{font-weight:500;color:var(--ink-2)}
.vp-find-note{font-size:11.5px;color:var(--ink-3)}
.vp-grid{display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr))}
@media (max-width:980px){.vp-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:560px){.vp-grid{grid-template-columns:1fr}}
.vp-pill{display:inline-block;margin-left:8px;padding:2px 7px;border-radius:999px;border:1px solid color-mix(in srgb,var(--vp-accent) 40%,var(--line));background:color-mix(in srgb,var(--vp-accent) 10%,transparent);font:700 9.5px/1.4 'JetBrains Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-2);vertical-align:2px;white-space:nowrap}
.vp-find-head{display:flex;align-items:center;gap:13px}
.vp-find-sub{margin:3px 0 0;font-size:12px;color:var(--ink-3)}
.vp-find-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:12px}
.vp-continue{display:inline-flex;align-items:center;gap:6px;padding:9px 14px;border:1px solid #2E7BEB;border-radius:10px;background:color-mix(in srgb,#2E7BEB 10%,transparent);font-size:13px;font-weight:650;color:var(--ink);cursor:pointer}
.vp-continue:hover{background:color-mix(in srgb,#2E7BEB 18%,transparent)}
.vp-head{display:flex;align-items:baseline;gap:8px;margin:0 0 10px;font:700 10.5px/1.2 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-2)}
.vp-head-note{padding:2px 7px;border-radius:999px;border:1px solid var(--line);color:var(--ink-3);font-size:9.5px;letter-spacing:.1em}
.vp-card{position:relative;display:flex;align-items:center;gap:13px;width:100%;min-height:78px;padding:14px 16px;border:1px solid var(--line);border-radius:15px;background:var(--surface);color:var(--ink);text-align:left;cursor:pointer;overflow:hidden;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}
.vp-card::before{content:'';position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:0 3px 3px 0;background:var(--vp-accent);opacity:0;transition:opacity .16s ease}
.vp-card:hover:not(:disabled){transform:translateY(-2px);border-color:color-mix(in srgb,var(--vp-accent) 45%,var(--line));box-shadow:0 14px 28px -18px color-mix(in srgb,var(--vp-accent) 70%,transparent)}
.vp-card:hover:not(:disabled)::before{opacity:1}
.vp-card:focus-visible{outline:2px solid var(--vp-accent);outline-offset:2px}
.vp-card:disabled{opacity:.5;cursor:not-allowed}
.vp-text{flex:1;min-width:0}
.vp-title{display:block;font-size:14.5px;font-weight:650;line-height:1.25;letter-spacing:-.005em}
.vp-desc{display:block;margin-top:4px;font-size:12px;line-height:1.35;color:var(--ink-3)}
.vp-arrow{flex:none;color:var(--ink-3);opacity:0;transform:translateX(-4px);transition:opacity .16s ease,transform .16s ease,color .16s ease}
.vp-card:hover:not(:disabled) .vp-arrow{opacity:1;transform:none;color:var(--vp-accent)}
@media (hover:none){.vp-arrow{opacity:.55;transform:none}}
@media (prefers-reduced-motion:reduce){.vp-card,.vp-card::before,.vp-arrow{transition:none}.vp-card:hover:not(:disabled){transform:none}}
`;
