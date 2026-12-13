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

    .ep-home-active .top,#ep-quote-entry{display:none!important}
    .ep-home-active:has(.ep-home-admin) #access-admin{display:none!important}
    .access-admin-bar:not(:has(#access-update:not([hidden]))):not(:has(#access-admin:not([hidden]))){display:none!important}
    .ep-home-active:has(.ep-home-admin) .access-admin-bar:not(:has(#access-update:not([hidden]))){display:none!important}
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
    /* Compact design #2: same navigation, compact full-width rows. */
    .ep-home-active{background:var(--bg)}
    .ep-home{color:var(--ink);max-width:920px;margin-inline:auto}
    .ep-home-active .workspace{max-width:1050px}
    .ep-home-active .footer{color:var(--muted)}
    .ep-home-active .ep-home-welcome{position:relative;background:var(--panel);color:var(--ink);border:1px solid var(--line);padding:16px;margin-bottom:12px;box-shadow:none}
    .ep-home-welcome h1{color:var(--ink);font-size:clamp(22px,3vw,28px);margin:0 0 3px;padding-inline-end:106px}
    .ep-home-welcome p,.ep-home-welcome small,.ep-home-select label{color:var(--muted);letter-spacing:0}
    .ep-home-personalize{position:absolute;inset-inline-end:12px;inset-block-start:12px;min-height:40px;padding:7px 9px;border:1px solid var(--line);border-radius:8px;background:var(--raised);color:var(--accent-ink);font-size:12px}
    .ep-home-personalize[aria-pressed=true]{background:var(--accent-soft)}
    .ep-home-active .ep-home select{background:var(--raised);color:var(--ink);border-color:var(--line);color-scheme:inherit}
    .ep-home-select{margin-top:12px}
    .ep-home-stats{border-color:var(--line);margin-top:10px;padding-top:7px;gap:6px}
    .ep-home-stat strong{font-size:21px;color:var(--accent-ink)}
    .ep-home-stat small{font-size:11px;color:var(--muted)}
    .ep-home-search{background:var(--panel);border-color:var(--line);color:var(--ink)}
    .ep-home-search::placeholder,.ep-home-search-empty{color:var(--muted)}
    .ep-home-section{margin-top:16px}
    .ep-home-header{margin-bottom:6px}
    .ep-home-active .ep-home-header h2{color:var(--muted);font-size:13px;margin:0;font-weight:700}
    .ep-home-active .ep-home-grid{display:flex;flex-direction:column;gap:0;background:var(--panel);border:1px solid var(--line);border-radius:13px;overflow:hidden}
    .ep-home-row{display:flex;align-items:center;min-width:0}
    .ep-home-row:not(:last-child){border-bottom:1px solid var(--line)}
    .ep-home-active .ep-home-card{flex:1;min-width:0;min-height:58px;display:grid;grid-template-columns:34px minmax(0,1fr) 16px;grid-template-rows:auto;gap:10px;align-items:center;align-content:center;padding:9px 12px;border:0;border-radius:0;background:transparent;color:var(--ink);box-shadow:none;transform:none}
    .ep-home-active .ep-home-card:hover{background:var(--raised);box-shadow:none;transform:none}
    .ep-home-active .ep-home-icon{width:34px;height:34px;border-radius:9px;background:var(--accent-soft);color:var(--accent-ink)}
    .ep-home-icon svg{width:20px;height:20px}
    .ep-home-copy{grid-column:2;grid-row:1;min-width:0;overflow-wrap:anywhere}
    .ep-home-card strong{font-size:14px;line-height:1.3;margin:0}
    .ep-home-active .ep-home-card small{color:var(--muted);font-size:11px;line-height:1.3;margin-top:2px}
    .ep-home-arrow{grid-column:3;grid-row:1;font-size:20px}
    .ep-home-favorite{display:none;flex:none;width:44px;min-height:44px;background:transparent;color:var(--muted);font-size:22px}
    .ep-home-favorite[aria-pressed=true]{color:var(--accent-ink)}
    .ep-home-customizing .ep-home-favorite{display:block}
    .ep-home-active .ep-home-tools,.ep-home-active .ep-home-admin{background:var(--panel);border-color:var(--line);color:var(--ink);padding:9px}
    .ep-home-active .ep-home-admin small{color:var(--muted)}
    .ep-home-active .ep-home .button{background:var(--raised);border-color:var(--line);color:var(--ink)}
    .ep-mobile-nav{display:none}
    @media(max-width:850px){
      .ep-mobile-nav{position:fixed;inset-inline:0;bottom:0;z-index:20;display:flex;justify-content:space-around;gap:4px;padding:5px 8px calc(5px + env(safe-area-inset-bottom,0px));background:var(--panel);border-top:1px solid var(--line);box-shadow:0 -5px 18px #0001}
      .ep-mobile-link{display:flex;flex:1;min-width:0;min-height:49px;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:transparent;color:var(--muted);border-radius:9px;font-size:11px;font-weight:650}
      .ep-mobile-link svg{width:22px;height:22px}
      .ep-mobile-link[aria-current=page]{color:var(--accent-ink);background:var(--accent-soft)}
      #protected-workspace{padding-bottom:calc(70px + env(safe-area-inset-bottom,0px))}
      #protected-workspace .toast{bottom:calc(76px + env(safe-area-inset-bottom,0px))}
      .ep-home-active .rail{position:static}
    }
    @media print{.ep-home,.ep-mobile-nav{display:none!important}#protected-workspace{padding-bottom:0!important}}
   
.ep-home-active .ep-home-welcome{background:#172d48;color:#fff;padding:20px;border:0}
.ep-home-welcome h1,.ep-home-welcome p,.ep-home-select label{color:#fff}
.ep-new-calc{display:block;margin-top:14px;background:#fff;color:#172d48;border-radius:10px;padding:12px 18px;font-weight:700}
.ep-category-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:16px}
.ep-category-tile{display:flex;flex-direction:column;align-items:flex-start;text-align:start;gap:8px;min-height:122px;padding:15px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:14px}
.ep-category-tile small{color:var(--muted);font-size:12px}
.ep-category-symbol{background:var(--accent-soft);color:var(--accent-ink);border-radius:10px;padding:5px 12px;font-size:22px}
.ep-category-back{margin-top:12px;padding:10px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:9px}
.ep-home-personalize{position:static;margin-top:8px}
.ep-home-active .ep-home-welcome h1{padding-inline-end:0}

/* Dedicated workspace: keep original project metrics, without duplicates. */
.ep-home-pagehead{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 14px}
.ep-home-pagehead h1{flex:1;margin:0;font-size:clamp(22px,3vw,28px)}
.ep-home-pagehead .ep-home-personalize{margin:0}
.ep-workspace-shortcut{min-height:40px;padding:8px 12px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--accent-ink);font-weight:650}
.ep-workspace-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px}
.ep-workspace-actions .ep-new-calc{margin:0}
.ep-home-active .ep-home-overview[hidden]{display:none!important}
.ep-home-active .ep-home-overview .grid-main{min-width:0}
@media(max-width:850px){
  .ep-workspace-shortcut{position:absolute;width:1px;height:1px;min-height:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%)}
  .ep-mobile-nav{gap:2px;padding-inline:4px}
  .ep-mobile-link{font-size:10px;padding-inline:2px;line-height:1.25;text-align:center}
  .ep-mobile-link[data-destination=workspace] span{white-space:normal}
}

/* Minimal account drawer; native dialog provides focus containment. */
.ep-side-trigger{display:grid;place-items:center;width:44px;height:44px;min-width:44px;border:1px solid #ffffff30;border-radius:10px;color:#edf6fa;background:#ffffff10;font-size:25px;line-height:1}
.ep-side-ready .rail-bottom #theme,.ep-side-ready .rail-bottom #install,.ep-side-ready #access-logout,.ep-side-ready #access-admin{display:none!important}
.ep-side-ready .access-admin-bar:not(:has(#access-update:not([hidden]))){display:none!important}
.ep-side-drawer{position:fixed;inset:0 auto 0 0;margin:0;width:min(310px,86vw);height:100dvh;max-height:none;max-width:none;border:0;border-radius:0 16px 16px 0;padding:18px;background:var(--panel);color:var(--ink);direction:rtl;box-shadow:12px 0 35px #0003}
.ep-side-drawer::backdrop{background:#07152288}
.ep-side-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:18px;border-bottom:1px solid var(--line);font-size:21px}
.ep-side-close{background:var(--raised);color:var(--ink);border-radius:9px;width:44px;height:44px;font-size:26px}
.ep-side-rows{display:grid;gap:5px;padding-top:12px}
.ep-side-row{display:flex;align-items:center;gap:12px;text-align:right;min-height:52px;padding:10px;border-radius:9px;background:transparent;color:var(--ink);font-weight:600}
.ep-side-row:hover{background:var(--raised)}
.ep-side-icon{width:30px;text-align:center;font-size:22px;color:var(--accent-ink)}
.ep-side-logout{border-top:1px solid var(--line);margin-top:10px;color:var(--bad)}
.ep-side-logout .ep-side-icon{color:var(--bad)}
@media(max-width:850px){.ep-side-ready .rail{position:relative}.ep-side-ready .rail-bottom{margin-inline-start:auto}.ep-side-trigger{position:absolute;left:14px;top:12px}.ep-side-ready .rail{padding-left:65px}}
@media print{.ep-side-trigger,.ep-side-drawer{display:none!important}}

.ep-side-drawer{overflow-y:auto;overscroll-behavior:contain}
.ep-side-label{color:var(--muted);font-size:12px;font-weight:650;padding:12px 10px 4px;border-top:1px solid var(--line);margin-top:6px}
.ep-side-label:first-child{border-top:0;margin-top:0}
.ep-side-info{font-size:14px;overflow-wrap:anywhere;line-height:1.6;padding:0 10px;color:var(--ink)}
`;
