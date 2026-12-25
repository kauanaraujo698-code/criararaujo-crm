/* ---------- Contratos: data de término ---------- */
function fimContrato(o){if(o.fim)return o.fim;const v=o.vars||{};if(!v.inicio||!(+v.meses))return '';const d=new Date(v.inicio+'T12:00');d.setMonth(d.getMonth()+(+v.meses));return fmtD(d)}
