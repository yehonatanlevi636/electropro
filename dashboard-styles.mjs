// Dashboard stylesheet is attached only after authenticated startup.
export const dashboardStyles=`
    .ep-home{margin:0 0 22px;color:#edf6fa}
    .ep-home-active{background:#0b1520;display:block}
    .ep-home-active .rail{position:static;height:auto;display:flex;flex-direction:row;justify-content:space-between;align-items:center;flex-wrap:wrap;padding:12px clamp(14px,3.2vw,46px);gap:12px}
    .ep-home-active .rail nav{display:none!important}
    .ep-home-active .rail-bottom{display:flex;align-items:center;margin:0;gap:4px}
    .ep-home-active .rail-version{display:none}
    .ep-home-active .rail-action{width:auto}
    .ep-home-active .footer{color:#a6bbc9}
    .ep-home-active .workspace{max-width:1200px;margin:auto}
    .ep-home-active .ep-home-welcome{border:1px solid #365765;background:linear-gradient(135deg,#132c3b,#1a3745)}
    .ep-home-active .ep-home-card{background:#1b2d3c;border-color:#304757;color:#fff}
    .ep-home-active .ep-home-card:hover{border-color:#72e7cf;box-shadow:0 8px 25px #0003}
    .ep-home-active .ep-home-icon{background:#264653;color:#72e7cf}
    .ep-home-active .ep-home-card small,.ep-home-active .ep-home-arrow{color:#a6bbc9}
    .ep-home-active .ep-home-admin,.ep-home-active .ep-home-tools{background:#1b2d3c;border-color:#304757;color:#fff}
    .ep-home-active .ep-home-admin small,.ep-home-active .ep-home-tools label{color:#a6bbc9}
    .ep-home-active .ep-home .button{background:#203746;border-color:#365765;color:#edf6fa}
    .ep-home-active .ep-home .button:hover{border-color:#72e7cf}
    .ep-home-active .ep-home select{background:#203746;border:1px solid #365765;color:#edf6fa;color-scheme:dark}
    .ep-home-active .ep-home-header h2{font-size:15px;font-weight:700;color:#b5ccda}
    .ep-home-section{margin-top:19px}
    .ep-home-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:15px;border-top:1px solid #365765;padding-top:13px}
    .ep-home-stat{padding:4px 0;text-align:center}
    .ep-home-stat strong{display:block;font-size:25px;color:#72e7cf;font-variant-numeric:tabular-nums}
    .ep-home-stat small{color:#a6bbc9;font-size:12px;letter-spacing:0}
    .ep-home-select{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}
    .ep-home-select select{flex:1;min-width:0;font-size:16px;max-width:100%;padding:9px;border-radius:9px}
    .ep-home-select label{font-size:12px;color:#b5ccda}
    .ep-home-active .ep-home-overview{background:var(--panel);color:var(--ink)}
    main[data-ep-mode=voltage] .circuit-results{display:flex;flex-direction:column}
    main[data-ep-mode=voltage] .circuit-results>.result-summary:nth-child(2){order:-1}
    @media(min-width:601px){.ep-home-active .ep-home-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
    @media(max-width:600px){.ep-home-active .rail-bottom .rail-action span{display:none}.ep-home-active .rail{padding:10px 14px}.ep-home-active .ep-home-card{min-height:108px}}

    .ep-home-active .top,#ep-quote-entry,#access-admin{display:none!important}
    .access-admin-bar:not(:has(#access-update:not([hidden]))){display:none!important}
    .ep-home-active main{padding-top:20px}
    .ep-home-active main>.view>.hero{display:none}
    .ep-home-welcome{background:linear-gradient(120deg,#112131,#1b4350);color:#fff;border-radius:16px;padding:22px;margin-bottom:20px;box-shadow:var(--shadow)}
    .ep-home-welcome h1{color:#fff;margin:5px 0;font-size:clamp(24px,4vw,36px)}
    .ep-home-welcome p{color:#d5e7ec;font-size:13px;margin:0}
    .ep-home-welcome small{color:#80e8d2;font-weight:700;letter-spacing:.1em}
    .ep-home-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:15px 0 0;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}
    .ep-home-tools select{min-width:0;flex:1 1 145px;max-width:100%;font-size:16px}
    .ep-home-tools label{font-size:12px;color:var(--muted)}
    .ep-home-tools .button{font-size:12px;min-height:40px}
    .ep-home-overview{border:1px solid var(--line);background:var(--panel);border-radius:12px;padding:12px}
    .ep-home-overview>summary{cursor:pointer;font-weight:700;color:var(--ink);padding:4px}
    .ep-home-overview .metrics{margin:12px 0}
    @media(max-width:600px){.ep-home-active main{padding-top:14px}.ep-home-welcome{padding:16px;margin-bottom:16px}.ep-home-tools select{flex-basis:65%}}
    .ep-home-header{display:flex;align-items:end;justify-content:space-between;flex-wrap:wrap;gap:10px;margin:0 0 14px}
    .ep-home-header h2{font-size:clamp(20px,2.8vw,27px);margin:0 0 4px;letter-spacing:-.025em}
    .ep-home-header p{color:var(--muted);font-size:13px;margin:0}
    .ep-home-project{border:1px solid var(--line);background:var(--panel);border-radius:10px;padding:7px 12px;max-width:100%;overflow-wrap:anywhere;color:var(--muted);font-size:12px}
    .ep-home-project strong{color:var(--ink);margin-inline-start:6px}
    .ep-home-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px}
    .ep-home-card{display:grid;grid-template-columns:44px minmax(0,1fr) 18px;align-items:center;text-align:start;gap:12px;min-height:108px;padding:16px;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);transition:transform .16s,border-color .16s}
    .ep-home-card:hover{border-color:var(--accent);transform:translateY(-2px)}
    .ep-home-card:active{transform:none}
    .ep-home-icon{display:grid;place-items:center;width:44px;height:44px;background:var(--accent-soft);color:var(--accent-ink);border-radius:11px}
    .ep-home-icon svg{width:24px;height:24px}
    .ep-home-card strong{display:block;font-size:15px;margin-bottom:3px;line-height:1.35}
    .ep-home-card small{display:block;color:var(--muted);font-size:12px;line-height:1.5}
    .ep-home-arrow{font-size:23px;color:var(--muted)}
    .ep-home-admin{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:14px;border:1px solid var(--line);border-radius:12px;background:var(--raised);padding:12px 15px}
    .ep-home-admin strong{display:block;font-size:14px}
    .ep-home-admin small{display:block;color:var(--muted);font-size:12px}
    @media(max-width:600px){
      .ep-home-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
      .ep-home-card{grid-template-columns:1fr auto;gap:8px;min-height:112px;padding:11px;align-content:start}
      .ep-home-icon{width:36px;height:36px}
      .ep-home-icon svg{width:20px;height:20px}
      .ep-home-copy{grid-column:1/-1;grid-row:2}
      .ep-home-arrow{grid-column:2;grid-row:1}
      .ep-home-card strong{font-size:14px}
      .ep-home-card small{font-size:11px}
    }
    @media(max-width:330px){.ep-home-grid{grid-template-columns:1fr}}
    @media(prefers-reduced-motion:reduce){.ep-home-card{transition:none}}
    .ep-home-search{width:100%;box-sizing:border-box;min-height:48px;padding:12px 15px;border:1px solid #365765;border-radius:12px;background:#1b2d3c;color:#edf6fa;font:inherit}
    .ep-home-search::placeholder{color:#a6bbc9}
    .ep-home [hidden]{display:none!important}
    .ep-home-search-empty{color:#b5ccda}
    @media print{.ep-home{display:none!important}}
  `;
