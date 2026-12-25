/* ---------- Google Agenda (assinatura .ics) ---------- */
async function linkIcs(){let t=S.config.icsToken;if(!t){t=tok36();await salvarConfig({icsToken:t})}return SUPA_URL+'/functions/v1/publico?r=ics&t='+t}
