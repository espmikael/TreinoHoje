/* TreinoHoje — lógica do app (depende de exercicios.js) */
/* =========================================================
   TreinoHoje — planos, registros, calendário, dashboard e compartilhar.
   Os planos agora ficam salvos no app (aba Plano → Editar / Novo / Gerar).
   ========================================================= */

/* ---------- plano padrão ---------- */
const PLANO_PADRAO = {
  id: 'padrao', nome: 'ABC · padrão', rotacao: ['A', 'B', 'C'],
  treinos: {
    A: { foco: 'Peito, ombro e tríceps', ex: [
      { id: 'supino-reto',      nome: 'Supino reto (barra)',               series: 3, reps: [8, 12] },
      { id: 'supino-inclinado', nome: 'Supino inclinado (halteres)',       series: 2, reps: [8, 12] },
      { id: 'desenvolvimento',  nome: 'Desenvolvimento (halteres)',        series: 2, reps: [8, 12] },
      { id: 'elevacao-lateral', nome: 'Elevação lateral',                  series: 3, reps: [12, 20] },
      { id: 'triceps-frances',  nome: 'Tríceps francês (polia ou halter)', series: 2, reps: [10, 15] },
      { id: 'triceps-pulley',   nome: 'Tríceps pulley (corda)',            series: 2, reps: [10, 15] },
    ]},
    B: { foco: 'Costas e bíceps', ex: [
      { id: 'barra-fixa',        nome: 'Barra fixa (ou puxada alta)',    series: 3, reps: [6, 12], obs: 'peso = lastro, se houver' },
      { id: 'remada',            nome: 'Remada curvada ou serrote',      series: 3, reps: [8, 12] },
      { id: 'remada-maquina',    nome: 'Remada máquina (pegada aberta)', series: 2, reps: [10, 12] },
      { id: 'crucifixo-inverso', nome: 'Crucifixo inverso (posterior)',  series: 2, reps: [12, 20] },
      { id: 'rosca-direta',      nome: 'Rosca direta (barra reta/W)',    series: 2, reps: [8, 12] },
      { id: 'rosca-martelo',     nome: 'Rosca martelo (halteres)',       series: 2, reps: [10, 15] },
    ]},
    C: { foco: 'Pernas e core', ex: [
      { id: 'agachamento', nome: 'Agachamento livre (ou hack)',      series: 3, reps: [8, 12] },
      { id: 'stiff',       nome: 'Stiff (barra ou halteres)',        series: 2, reps: [8, 12] },
      { id: 'extensora',   nome: 'Cadeira extensora',                series: 2, reps: [10, 15] },
      { id: 'flexora',     nome: 'Mesa ou cadeira flexora',          series: 2, reps: [10, 15] },
      { id: 'panturrilha', nome: 'Panturrilha (em pé ou leg press)', series: 3, reps: [10, 15], obs: 'pausa de 1s embaixo' },
      { id: 'abdominal',   nome: 'Abdominal na polia ou supra',      series: 2, reps: [10, 15] },
    ]},
  }
};
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];
const KEY = 'treinohoje:v1';
const TEMA_KEY = 'treinohoje:tema';
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- dados ---------- */
function load(){
  let d = null;
  try{ d = JSON.parse(localStorage.getItem(KEY)); }catch(e){}
  if(!d || !Array.isArray(d.sessoes)) d = { sessoes: [] };
  if(!d.rascunhos) d.rascunhos = {};
  if(!d.metas) d.metas = { academia: 0, corrida: 0, kmMes: 0, cargas: [], leveSemanas: [], ocultarConvite: false };
  d.metas = Object.assign({ academia: 0, corrida: 0, kmMes: 0, cargas: [], leveSemanas: [], ocultarConvite: false }, d.metas);
  if(!d.planos || !Object.keys(d.planos).length){ d.planos = { padrao: clone(PLANO_PADRAO) }; d.planoAtivo = 'padrao'; }
  if(!d.planos[d.planoAtivo]) d.planoAtivo = Object.keys(d.planos)[0];
  /* primeiro acesso: quem já tem registros ou planos próprios já passou por ele */
  if(d.configurado === undefined) d.configurado = d.sessoes.length > 0 || Object.keys(d.planos).some(k => k !== 'padrao');
  if(!d.migr12){
    Object.values(d.planos).forEach(p => Object.values(p.treinos).forEach(t => t.ex.forEach(e => {
      if(e.reps[0] === 6 && e.reps[1] === 10) e.reps = [8, 12];
      else if(e.reps[0] === 5 && e.reps[1] === 10) e.reps = [6, 12];
    })));
    d.migr12 = true;
  }
  return d;
}
let avisouSave = 0;
function save(){
  try{ localStorage.setItem(KEY, JSON.stringify(db)); }
  catch(e){ if(Date.now() - avisouSave > 15e3){ avisouSave = Date.now(); setTimeout(() => toast('Não consegui salvar neste aparelho (armazenamento cheio?). Exporte um backup.'), 0); } }
  if(window.nuvemMudou) nuvemMudou();
}
let db = load();

/* estado da interface */
let aba = 'hoje';
let tipoSel = (db.hoje && db.hoje.dia) ? db.hoje.tipo : null;
let pedidoInstalar = null;
let ultimaSalva = null;          // id do registro recém-salvo (banner de compartilhar)
let concluido = null;            // janela de treino concluído aberta (id do registro)
let imgCache = null;             // { id, blob, url } da imagem de compartilhar já gerada
let visao = 'semana';            // semana | mes
let mesOffset = 0;
let dashEx = null;
let ed = null;                   // cópia do plano em edição
let gen = { dias: 3, tempo: 50, eq: 'completa' };

const $ = s => document.querySelector(s);
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? null : n; };
const fmtNum = n => String(Math.round(n * 10) / 10).replace('.', ',');
const fmtMil = n => Math.round(n).toLocaleString('pt-BR');
const fmtData = (iso, opt = { day: '2-digit', month: '2-digit' }) => new Date(iso).toLocaleDateString('pt-BR', opt);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SVG = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const IC = {
  up: SVG('M12 19V5M5 12l7-7 7 7'), share: SVG('M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6'),
  x: SVG('M6 6l12 12M18 6L6 18'), cima: SVG('M6 15l6-6 6 6'), baixo: SVG('M6 9l6 6 6-6'),
  lixo: SVG('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'), esq: SVG('M15 6l-6 6 6 6'), dir: SVG('M9 6l6 6-6 6'),
};

function plano(){ return db.planos[db.planoAtivo]; }
function rotacao(){ return plano().rotacao; }
function doPlano(s, p){ return (s.planoId || 'padrao') === p.id; }
function ultimo(exId){
  for(let i = db.sessoes.length - 1; i >= 0; i--){
    const s = db.sessoes[i];
    if(s.ex && s.ex[exId] && s.ex[exId].length) return { data: s.data, sets: s.ex[exId] };
  }
  return null;
}
function nomeEx(id){
  for(const p of Object.values(db.planos)) for(const t of Object.values(p.treinos)){ const e = t.ex.find(x => x.id === id); if(e) return e.nome; }
  for(const t of Object.values(PLANO_PADRAO.treinos)){ const e = t.ex.find(x => x.id === id); if(e) return e.nome; }
  return BIB_ID[id]?.nome || id;
}
/* treino personalizado: tipo 'livre', fora do plano e da rotação; os exercícios ficam no rascunho (avulsos) */
const LIVRE = 'livre';
function treinoDe(t){ return t === LIVRE ? { foco: 'Personalizado', ex: [] } : plano().treinos[t]; }
function nomeLivre(rd){ return (rd && rd.nome && rd.nome.trim()) || 'Treino personalizado'; }
function tituloSessao(s){
  if(s.tipo === 'corrida') return { nome: 'Corrida', foco: 'Cardio' };
  if(s.nome) return { nome: s.nome, foco: s.foco || '' };
  return { nome: 'Treino ' + s.tipo, foco: PLANO_PADRAO.treinos[s.tipo]?.foco || '' };
}
function segunda(d){ const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; }
function pace(km, min){
  if(!km || !min) return null;
  const p = min / km; let m = Math.floor(p); let s = Math.round((p - m) * 60);
  if(s === 60){ m++; s = 0; }
  return `${m}:${String(s).padStart(2, '0')}`;
}
function melhorSerie(sets){
  let best = null;
  for(const s of sets){
    const kg = num(s.kg) || 0, r = num(s.reps) || 0;
    if(!best || kg > best.kg || (kg === best.kg && r > best.r)) best = { kg, r };
  }
  return best;
}
let desfazer = null; const marcadoEm = {}; const digitado = {};
function toast(msg, acao){
  const t = $('#toast'); t.textContent = msg;
  if(acao && desfazer){ const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-acao'; b.textContent = acao;
    const f = desfazer; b.onclick = () => { f(); t.classList.remove('show'); }; t.append(' ', b); }
  desfazer = null;
  t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), acao ? 4000 : 2000);
}

function calendario(d = new Date()){
  const ehHoje = diaISO(d) === diaISO();
  const mes = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  const sem = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  const longa = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return `<div class="cal${ehHoje ? '' : ' retro'}" role="img" aria-label="${ehHoje ? 'Hoje' : 'Registrando em'}, ${longa}"><div class="m">${mes}</div><div class="d">${d.getDate()}</div><div class="w">${sem}</div></div>`;
}
const cab = (rot, h1, foco = '', direita = '') => `<div class="cab"><div><p class="rot">${rot}</p><h1>${h1}</h1>${foco ? `<p class="foco">${foco}</p>` : ''}</div>${direita}</div>`;

/* =========================================================
   METAS — começam vazias; o usuário define em Plano → Metas
   ========================================================= */
const pad2 = n => String(n).padStart(2, '0');
function isoSemana(d){ const x = segunda(d); return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`; }
function metaAcad(ini){
  const m = db.metas; if(!m.academia) return 0;
  return m.leveSemanas.includes(isoSemana(ini)) ? Math.max(1, m.academia - 1) : m.academia;
}
function temMetaSemanal(){ return db.metas.academia > 0 || db.metas.corrida > 0; }
function temAlgumaMeta(){ const m = db.metas; return temMetaSemanal() || m.kmMes > 0 || m.cargas.length > 0; }
function contaSemana(ini){
  const a = segunda(ini), f = new Date(a); f.setDate(f.getDate() + 7);
  const ss = db.sessoes.filter(s => { const d = new Date(s.data); return d >= a && d < f; });
  return { g: ss.filter(s => s.tipo !== 'corrida').length, c: ss.filter(s => s.tipo === 'corrida').length };
}
function semanaNaMeta(ini){ const { g, c } = contaSemana(ini); return g >= metaAcad(ini) && c >= db.metas.corrida; }
function sequencia(){
  if(!temMetaSemanal()) return 0;
  const atual = segunda(new Date());
  let n = semanaNaMeta(atual) ? 1 : 0;
  const d = new Date(atual);
  for(let i = 0; i < 156; i++){ d.setDate(d.getDate() - 7); if(semanaNaMeta(d)) n++; else break; }
  return n;
}
/* texto de uma série: cardio vira "20 min · 5,2 km", musculação "40 kg × 10" */
function serieTxt(id, s){
  if(ehCardio(id)) return `${esc(s.reps)} min` + (s.kg ? ` · ${kgTxt(s.kg)} km` : '');
  return (s.kg ? kgTxt(s.kg) + ' kg × ' : '') + esc(s.reps);
}
function melhorCarga(exId){
  let mx = 0;
  db.sessoes.forEach(s => { if(s.ex && s.ex[exId]){ const b = melhorSerie(s.ex[exId]); if(b && b.kg > mx) mx = b.kg; } });
  return mx;
}
const metaTxt = (v, m) => m ? `${v}/${m}` : `${v}`;
const plural = (n, um, varios) => n === 1 ? um : varios;


/* ---------- tela de configurar metas ---------- */
let me = null;
function abrirMetas(){
  me = clone(db.metas);
  me.leve = db.metas.leveSemanas.includes(isoSemana(new Date()));
  me.form = { aberto: false, exId: '', kg: '', prazo: '', erro: false };
  aba = 'metas';
}
function opcoesExMeta(){
  const doPlano = [], vistos = new Set();
  plano().rotacao.forEach(k => plano().treinos[k].ex.forEach(e => { if(!vistos.has(e.id) && !ehCardio(e.id)){ vistos.add(e.id); doPlano.push(e); } }));
  const outros = BIB.filter(e => !vistos.has(e.id) && !ehCardio(e.id));
  return `<option value="">Escolha…</option><optgroup label="Plano ativo">${doPlano.map(e => `<option value="${e.id}" ${me.form.exId === e.id ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</optgroup>
    <optgroup label="Outros">${outros.map(e => `<option value="${e.id}" ${me.form.exId === e.id ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</optgroup>`;
}
function telaMetas(){
  const step = (campo, nome, unid) => {
    const v = me[campo];
    return `<div class="st-linha"><div><p class="m-nome">${nome}</p><p class="st-sub ${v ? 'on' : ''}">${v ? `${v} ${unid}` : 'sem meta'}</p></div>
      <div class="stepper"><button type="button" data-step="${campo}" data-d="-1" aria-label="Diminuir ${nome.toLowerCase()}">−</button>
      <span>${v ? v + (campo === 'kmMes' ? '' : '×') : '—'}</span>
      <button type="button" data-step="${campo}" data-d="1" aria-label="Aumentar ${nome.toLowerCase()}">+</button></div></div>`;
  };
  const cargas = me.cargas.length ? `<section class="card" style="padding-top:4px;padding-bottom:4px">${me.cargas.map((c, i) =>
      `<div class="cg-linha"><div><p class="m-nome">${esc(c.nome)}</p><p class="st-sub">${fmtNum(c.kg)} kg · ${c.prazo ? 'até ' + c.prazo.split('-').reverse().slice(0, 2).join('/') : 'sem prazo'}</p></div>
       <button type="button" class="ico" data-rm-carga="${i}" aria-label="Remover meta de ${esc(c.nome)}">${IC.lixo}</button></div>`).join('')}</section>`
    : (me.form.aberto ? '' : `<p class="cs" style="margin-bottom:4px">Nenhuma meta de carga. Ex.: chegar a um peso no supino até uma data.</p>`);
  const form = me.form.aberto ? `<section class="card form-meta">
      <label class="lb" for="mf-ex">Exercício</label><select class="inp" id="mf-ex" data-mf="exId">${opcoesExMeta()}</select>
      <div class="grid2" style="margin-top:10px">
        <div><label class="lb" for="mf-kg">Alvo</label><span class="field"><input id="mf-kg" inputmode="decimal" data-mf="kg" value="${esc(me.form.kg)}" placeholder="0"><small>kg</small></span></div>
        <div><label class="lb" for="mf-prazo">Prazo (opcional)</label><input class="inp" type="date" id="mf-prazo" data-mf="prazo" value="${esc(me.form.prazo)}"></div>
      </div>
      ${me.form.erro ? '<p class="erro">Escolha o exercício e o peso-alvo.</p>' : ''}
      <div class="acoes"><button type="button" class="mini-btn" data-acao="add-carga">Adicionar</button><button type="button" class="lnk" data-acao="cancelar-carga">Cancelar</button></div>
    </section>` : `<button type="button" class="btn sec-btn tracejado" data-acao="abrir-carga">+ Meta de carga</button>`;
  const leveTxt = me.leve ? `Ativa até domingo: meta de ${Math.max(1, me.academia - 1)}× academia. A sequência não quebra.` : 'Para semana de prova ou entrega: baixa 1 treino sem quebrar a sequência.';
  return cab('Plano · ajustes', 'Metas') +
    `<p class="cs" style="margin-top:12px">Tudo começa sem meta. Defina só o que fizer sentido agora.</p>
    <div class="metas-cfg">
    <div><div class="sec"><span>Frequência por semana</span></div>
      <section class="card">${step('academia', 'Academia', me.academia === 1 ? 'treino por semana' : 'treinos por semana')}${step('corrida', 'Corrida', me.corrida === 1 ? 'corrida por semana' : 'corridas por semana')}</section>
      ${me.academia ? `<section class="card ${me.leve ? 'leve-on' : ''}"><div class="st-linha"><div><p class="m-nome">Semana leve</p><p class="cs">${leveTxt}</p></div>
        <button type="button" class="switch" role="switch" aria-checked="${me.leve}" aria-label="Semana leve" data-acao="leve"><span></span></button></div></section>` : ''}
      <div class="sec"><span>Corrida no mês</span><span>opcional</span></div>
      <section class="card">${step('kmMes', 'Distância', 'km por mês')}</section>
    </div>
    <div><div class="sec"><span>Metas de carga</span><span>opcional</span></div>${cargas}${form}</div>
    </div>
    <button type="button" class="btn" data-acao="salvar-metas">Salvar metas</button>
    <div class="acoes"><button type="button" class="lnk" data-acao="voltar-plano">Cancelar</button></div>`;
}
function salvarMetas(){
  const sem = isoSemana(new Date());
  let leveSemanas = db.metas.leveSemanas.filter(s => s !== sem);
  if(me.leve && me.academia) leveSemanas.push(sem);
  db.metas = { academia: me.academia, corrida: me.corrida, kmMes: me.kmMes, cargas: me.cargas, leveSemanas, ocultarConvite: db.metas.ocultarConvite };
  me = null; aba = 'inicio'; save(); render(); window.scrollTo(0, 0); toast('Metas salvas');
}

let fichaAberta = null;

/* =========================================================
   HOJE
   ========================================================= */
function diaISO(d = new Date()){ return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function escolherTipo(k, retro){
  if(retro === undefined) retro = (db.hoje && db.hoje.dia === diaISO()) ? db.hoje.retro || null : null;
  tipoSel = k; db.hoje = { dia: diaISO(), tipo: k, retro: retro && retro !== diaISO() ? retro : null }; save();
}
/* data em que o treino em andamento será registrado (null = agora) */
function dataRetro(){ return (db.hoje && db.hoje.dia === diaISO() && db.hoje.retro) || null; }
const dataDeISO = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d, 12, 0, 0); };
const fmtDia = iso => dataDeISO(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
function ordenarSessoes(){ db.sessoes.sort((a, b) => new Date(a.data) - new Date(b.data)); }
let retroAberto = false, retroData = '';
function limiteRetro(){ const d = new Date(); d.setDate(d.getDate() - 60); return diaISO(d); }
function limparEscolha(){ tipoSel = null; db.hoje = null; }
/* a escolha do treino vale só para o dia em que foi feita */
function tipoAtual(){
  if(!db.hoje || db.hoje.dia !== diaISO()){ tipoSel = null; db.hoje = null; }
  const rot = rotacao();
  return (tipoSel && (tipoSel === 'corrida' || tipoSel === LIVRE || rot.includes(tipoSel))) ? tipoSel : null;
}
function quandoFoi(k){
  const p = plano();
  for(let i = db.sessoes.length - 1; i >= 0; i--){
    const s = db.sessoes[i];
    if(k === 'corrida' ? s.tipo === 'corrida' : (s.tipo === k && doPlano(s, p))){
      const dias = Math.round((new Date(diaISO()) - new Date(diaISO(new Date(s.data)))) / 864e5);
      return dias === 0 ? 'feito hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`;
    }
  }
  return 'primeira vez';
}
/* dias de calendário (meia-noite local), não blocos de 24 h: treino de ontem às 22 h visto hoje às 8 h = 1 dia */
const diaDe = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const diasEntre = (a, b) => Math.round((diaDe(b) - diaDe(a)) / 864e5);
const diasDesde = iso => diasEntre(iso, new Date());
const vibrar = p => { try{ if(navigator.vibrate && !matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(p); }catch(e){} };
const kgTxt = v => esc(String(v ?? '').replace('.', ','));
const ehApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/* estado só da tela de treino (não salvo) */
const abertos = new Set();      // exercícios completos reabertos para editar
let trocando = null;            // exercício com o painel "trocar" aberto
let recemFechado = null;        // anima só o cartão que acabou de encolher
let recemMarcado = null;        // anima só o ✓ que acabou de ser tocado
let soInstalar = /iphone|ipad|ipod/i.test(navigator.userAgent) ? 'ios' : 'android';

function bannerSalvo(){
  const s = ultimaSalva && db.sessoes.find(x => x.id === ultimaSalva);
  if(!s) return '';
  const pode = db.desfazer && db.desfazer.id === s.id && Date.now() - db.desfazer.em < 5 * 60e3;
  const diaS = diaISO(new Date(s.data));
  return `<div class="banner" role="status"><p>${esc(tituloSessao(s).nome)} salvo${diaS !== diaISO() ? ' · ' + fmtDia(diaS) : ''}</p>
    ${pode ? `<button type="button" class="lnk" data-acao="desfazer">Desfazer</button>` : ''}
    <button type="button" class="mini-btn" data-share="${s.id}" aria-label="Compartilhar">${IC.share}<span class="so-largo">Compartilhar</span></button>
    <button type="button" class="x-btn" data-acao="fechar-banner" aria-label="Fechar">${IC.x}</button></div>`;
}
/* o que mudou em cada exercício em relação à vez anterior */
function mudancasDe(s){
  const antes = db.sessoes.filter(x => x.id !== s.id && x.ex && new Date(x.data) < new Date(s.data));
  const forca = l => Math.max(0, ...l.map(z => forcaEst(num(z.kg) || 0, num(z.reps) || 0)));
  const maxKg = l => Math.max(0, ...l.map(z => num(z.kg) || 0));
  const reps = l => l.reduce((a, z) => a + (num(z.reps) || 0), 0);
  const out = [];
  for(const [id, sets] of Object.entries(s.ex || {})){
    if(ehCardio(id) || !sets.length) continue;
    const ant = antes.filter(x => x.ex[id] && x.ex[id].length);
    if(!ant.length){ out.push({ id, k: 'novo' }); continue; }
    const ult = ant[ant.length - 1].ex[id];
    const rec = forca(sets) > 0 && forca(sets) > Math.max(...ant.map(x => forca(x.ex[id]))) + 1e-6;
    const dk = Math.round((maxKg(sets) - maxKg(ult)) * 100) / 100, dr = reps(sets) - reps(ult);
    const txt = sets.map(z => serieTxt(id, z)).join(' · ');
    if(dk > 0) out.push({ id, k: 'sobe', rec, tag: '+' + fmtNum(dk) + ' kg', det: `${fmtNum(maxKg(ult))} → ${fmtNum(maxKg(sets))} kg` });
    else if(dk === 0 && dr > 0) out.push({ id, k: 'sobe', rec, tag: `+${dr} ${plural(dr, 'rep', 'reps')}`, det: txt });
    else if(rec) out.push({ id, k: 'sobe', rec, tag: 'recorde', det: txt, soRec: true });
    else out.push({ id, k: dk === 0 && dr === 0 ? 'igual' : 'cai' });
  }
  return out;
}
let concAnim = false;            // treino completo recém-concluído: anima o ✓ uma vez
let concNovo = false;            // registro recém-salvo: números entrando + semana enchendo (R42)
function folhaConcluido(id){
  const s = db.sessoes.find(x => x.id === id); if(!s) return '';
  const ts = tituloSessao(s); const corrida = s.tipo === 'corrida';
  let linha, corpo = '';
  if(corrida){
    const c = s.corrida || {}; const pc = pace(num(c.km), num(c.min));
    linha = [c.km ? fmtNum(num(c.km)) + ' km' : '', c.min ? fmtNum(num(c.min)) + ' min' : '', pc ? pc + ' /km' : ''].filter(Boolean).join(' · ');
  } else {
    const sets = Object.values(s.ex || {}).flat();
    const prev = s.previsto ? Object.values(s.previsto).reduce((a, p) => a + p.series, 0) : 0;
    const vol = sets.reduce((a, z) => a + (num(z.kg) || 0) * (num(z.reps) || 0), 0);
    const nEx = Object.keys(s.ex || {}).length;
    linha = [`${nEx} ${plural(nEx, 'exercício', 'exercícios')}`, `${prev ? sets.length + '/' + prev : sets.length} séries`, vol ? fmtMil(vol) + ' kg' : ''].filter(Boolean).join(' · ');
    const mud = mudancasDe(s);
    const conta = k => mud.filter(m => m.k === k).length;
    const sobe = mud.filter(m => m.k === 'sobe').sort((a, b) => (b.rec ? 1 : 0) - (a.rec ? 1 : 0));
    if(mud.some(m => m.k !== 'novo')){
      const recs = mud.filter(m => m.rec).length;
      const resto = [conta('igual') ? `${conta('igual')} ${plural(conta('igual'), 'igual', 'iguais')} à última vez` : '', conta('cai') ? `${conta('cai')} abaixo da última vez` : '', conta('novo') ? `${conta('novo')} ${plural(conta('novo'), 'novo', 'novos')}` : ''].filter(Boolean).join(' · ');
      corpo = `<div class="cc-nums"><div><b class="ok">${sobe.length}</b><span>${plural(sobe.length, 'subiu', 'subiram')}</span></div><div><b class="rec">${recs}</b><span>${plural(recs, 'recorde', 'recordes')}</span></div><div><b>${conta('igual')}</b><span>${plural(conta('igual'), 'igual', 'iguais')}</span></div></div>
        ${sobe.length ? `<p class="rot cc-rot">O que mudou desde a última</p>${sobe.slice(0, 5).map((m, i) => `<div class="cc-l" style="--i:${i}"><div><b>${esc(nomeEx(m.id))}</b><small>${m.det}</small></div>
          <span class="cc-tags">${m.rec && !m.soRec ? '<em class="rec">recorde</em>' : ''}<em class="${m.soRec ? 'rec' : 'ok'}">${m.tag}</em></span></div>`).join('')}` : ''}
        ${resto ? `<p class="cs cc-resto">${sobe.length > 5 ? `Mais ${sobe.length - 5} subiram · ` : ''}${resto}.</p>` : ''}`;
    }
  }
  const pode = db.desfazer && db.desfazer.id === s.id && Date.now() - db.desfazer.em < 5 * 60e3;
  const pronta = imgCache && imgCache.id === s.id;
  const anim = concAnim; concAnim = false;
  const novo = concNovo; concNovo = false;
  const selo = `<div class="cc-selo${anim ? ' anim' : ''}" aria-hidden="true"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><path d="M15 24.5l6.5 6.5L34 18"/></svg>${anim ? Array.from({ length: 8 }, (_, i) => `<i style="--a:${i * 45}deg"></i>`).join('') : ''}</div>`;
  return `<div class="folha-fundo" data-fundo="concluido"><section class="folha concluido${novo ? ' cc-novo' : ''}" role="dialog" aria-modal="true" aria-labelledby="conc-tit">
    <div class="folha-alca" aria-hidden="true"></div>
    <div class="cc-topo">${selo}<div><p class="rot">${corrida ? 'Corrida concluída' : 'Treino concluído'}</p>
      <h2 id="conc-tit">${esc(ts.nome)}${corrida ? '' : ' · ' + esc(ts.foco)}</h2></div></div>
    <p class="cs" style="font-size:15px;margin-top:6px">${linha}</p>
    ${semanaConc(s, novo)}
    ${corpo || `<button type="button" class="conc-prev" data-acao="conc-share" aria-label="Compartilhar imagem do treino">
      ${pronta ? `<img src="${imgCache.url}" alt="">` : '<span class="conc-carregando">Gerando imagem…</span>'}
    </button>`}
    <div class="cc-botoes"><button type="button" class="btn sec-btn" data-acao="conc-share">${IC.share}Compartilhar</button>
      <button type="button" class="btn cc-fechar" data-acao="conc-fechar">Fechar</button></div>
    ${pode ? '<div class="acoes" style="justify-content:center;margin-top:2px"><button type="button" class="lnk" data-acao="desfazer">Desfazer</button></div>' : ''}
  </section></div>`;
}
/* R42 · opção 4: a semana do registro, com o dia de hoje se pintando e o anel da meta andando */
function semanaConc(s, anim){
  if(!temMetaSemanal()) return '';
  const ini = segunda(new Date(s.data)), corrida = s.tipo === 'corrida';
  const tot = corrida ? db.metas.corrida : metaAcad(ini); if(!tot) return '';
  const { g, c } = contaSemana(ini); const f = corrida ? c : g, antes = Math.max(0, f - 1);
  const porDia = {};
  db.sessoes.forEach(x => { const k = diaISO(new Date(x.data)); if(x.tipo === 'corrida'){ if(!porDia[k]) porDia[k] = 'corrida'; } else porDia[k] = x.tipo; });
  const kS = diaISO(new Date(s.data)), hoje = diaISO(); let dias = '';
  for(let i = 0; i < 7; i++){
    const d = new Date(ini); d.setDate(d.getDate() + i); const k = diaISO(d), t = porDia[k];
    dias += `<span class="hm-dia${t ? ' f' : ''}${k === hoje ? ' hoje' : ''}${k === kS ? ' novo' : ''}"><i${t ? ` style="background:${tomDe(t)[0]}"` : ''}>${t ? (t === 'corrida' ? '' : t === LIVRE ? '+' : esc(t)) : ''}</i><small>${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'][i]}</small></span>`;
  }
  const C = 2 * Math.PI * 22, off = v => (C * (1 - Math.min(v, tot) / tot)).toFixed(1);
  const falta = Math.max(0, tot - f);
  const txt = !falta ? 'meta da semana batida ✓' : `${plural(falta, 'falta', 'faltam')} ${falta} ${corrida ? plural(falta, 'corrida', 'corridas') : plural(falta, 'treino', 'treinos')} para bater a meta`;
  return `<div class="cc-sem${anim ? ' anim' : ''}"><div class="hm-dias" aria-hidden="true">${dias}</div>
    <div class="cc-meta"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="22"/><circle class="v" cx="26" cy="26" r="22" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off(f)}" style="--de:${off(antes)};--ate:${off(f)}"/></svg>
    <div><b><span class="cc-num">${anim && antes !== f ? `<span class="a">${antes}</span>` : ''}<span class="d">${f}</span></span>/${tot} ${corrida ? 'corridas na semana' : 'na semana'}</b><small>${txt}</small></div></div></div>`;
}
async function prepararImagem(id){
  if(imgCache && imgCache.id === id) return imgCache;
  const s = db.sessoes.find(x => x.id === id); if(!s) return null;
  const blob = await gerarImagem(s); if(!blob) return null;
  if(imgCache) URL.revokeObjectURL(imgCache.url);
  imgCache = { id, blob, url: URL.createObjectURL(blob) };
  if(concluido === id){
    const box = document.querySelector('.conc-prev');
    if(box) box.innerHTML = `<img src="${imgCache.url}" alt="">`;
  }
  return imgCache;
}
function lembreteBackup(){
  if(db.sessoes.length < 3) return '';
  if(window.nuvemOk && nuvemOk()) return '';     // a nuvem já faz o backup
  if(db.backupAdiadoAte && Date.now() < new Date(db.backupAdiadoAte)) return '';
  const logado = window.nuvemIcone && nuvemIcone() !== 'sem';
  if(logado) return '';                           // tem conta: o ícone do topo mostra o estado
  if(db.ultimoBackup && diasDesde(db.ultimoBackup) < 30) return '';
  return `<section class="card hm-alerta hm-bkp" role="status"><div class="hm-topo"><p class="rot">Seus treinos estão só neste celular</p>
      <button type="button" class="x-btn" data-acao="adiar-backup" aria-label="Lembrar depois">${IC.x}</button></div>
    <p class="cs">Se o celular for trocado ou o navegador limpar os dados, o histórico vai junto.${db.ultimoBackup ? ` Último arquivo de backup há ${diasDesde(db.ultimoBackup)} dias.` : ''}</p>
    <div class="hm-bkp-b"><button type="button" class="mini-btn" data-acao="bv-entrar">Criar conta</button><button type="button" class="lnk lnk-mini" data-acao="exportar">Exportar arquivo</button></div></section>`;
}
let instalarAberto = false;   // aberto pelo botão "Como instalar" em Ajustes
function folhaInstalar(forcar = false){
  if(!forcar && (ehApp() || db.vistoInstalar || !matchMedia('(pointer: coarse)').matches)) return '';
  const passos = soInstalar === 'ios'
    ? ['Abra o site no Safari', 'Toque em Compartilhar (quadrado com seta)', 'Escolha “Adicionar à Tela de Início”']
    : ['Abra o site no Chrome', 'Toque no menu ⋮ no canto superior', 'Escolha “Instalar app”'];
  return `<div class="folha-fundo"><section class="folha" role="dialog" aria-modal="true" aria-labelledby="folha-tit">
    <div class="folha-alca" aria-hidden="true"></div>
    <p class="rot">${forcar ? 'Passo a passo' : 'Primeiro uso'}</p><h2 id="folha-tit">Instale o app</h2>
    <p class="cs" style="font-size:14px;margin-top:8px">Instalado, ele abre em tela cheia, funciona sem internet e o celular não apaga seus registros por falta de uso.</p>
    <div class="seg n2" role="tablist" aria-label="Sistema" style="margin-top:16px">
      <button type="button" role="tab" data-so="ios" aria-selected="${soInstalar === 'ios'}" class="${soInstalar === 'ios' ? 'on' : ''}">iPhone</button>
      <button type="button" role="tab" data-so="android" aria-selected="${soInstalar === 'android'}" class="${soInstalar === 'android' ? 'on' : ''}">Android</button>
    </div>
    <ol class="passos">${passos.map((p, i) => `<li><span>${i + 1}</span>${p}</li>`).join('')}</ol>
    ${pedidoInstalar ? `<button type="button" class="btn" data-acao="instalar" style="margin-top:16px">Instalar agora</button>` : ''}
    <button type="button" class="btn sec-btn" data-acao="fechar-instalar" style="margin-top:10px">${forcar ? 'Fechar' : 'Agora não'}</button>
  </section></div>`;
}

/* =========================================================
   HOME — a aba Hoje sem treino aberto (rodada 11)
   ========================================================= */
function feitasDe(sets){ return (sets || []).filter(x => x && x.reps !== '' && x.reps != null).length; }
/* treino de hoje com alguma série marcada (null se não houver) */
function emAndamento(){
  if(!db.hoje || db.hoje.dia !== diaISO() || !db.hoje.tipo) return null;
  const t = db.hoje.tipo;
  if(t === 'corrida'){
    const r = db.rascunhos.corrida;
    return r && (r.km || r.min) ? { t, corrida: true } : null;
  }
  if(t !== LIVRE && !rotacao().includes(t)) return null;
  const rd = db.rascunhos[rascKey(t)];
  if(!rd || !rd.ex || rascunhoVencido(rd)) return null;
  const lista = montarDia(plano(), t, rd);
  let feitas = 0, total = 0, exFeitos = 0, atual = null;
  lista.forEach(e => {
    const f = Math.min(feitasDe(rd.ex[e.id]), e.series);
    feitas += f; total += e.series; if(f >= e.series) exFeitos++;
    else if(!atual) atual = { e, n: f + 1, ult: (rd.ex[e.id] || []).filter(x => x && x.reps !== '' && x.reps != null).pop() };
  });
  if(!feitas) return null;
  return { t, feitas, total, exFeitos, nEx: lista.length, atual, min: Math.round((Date.now() - (rd.criado || Date.now())) / 6e4) };
}
/* próximo treino da rotação, depois do último feito neste plano */
/* sugestão do dia: o treino do plano que está há mais tempo sem ser feito.
   Assim, se a semana teve B e A, sugere C (e não B só porque vem depois de A).
   Treino nunca feito vem primeiro; empate fica na ordem da rotação, a partir do último feito. */
function proximoRot(){
  const rot = rotacao(), p = plano(), ult = {};
  let ultimo = null, ultData = 0;
  db.sessoes.forEach(s => {
    if(s.tipo === 'corrida' || !rot.includes(s.tipo) || !doPlano(s, p)) return;
    const t = new Date(s.data).getTime();
    if(!(ult[s.tipo] >= t)) ult[s.tipo] = t;
    if(t >= ultData){ ultData = t; ultimo = s.tipo; }
  });
  if(!ultimo) return rot[0];
  const ordem = rot.map((_, i) => rot[(rot.indexOf(ultimo) + 1 + i) % rot.length]);
  return ordem.reduce((m, k) => ((ult[k] || 0) < (ult[m] || 0) ? k : m), ordem[0]);
}
function seriesPrevistas(t){ return plano().treinos[t].ex.reduce((a, e) => a + e.series, 0); }
function saudacao(){ const h = new Date().getHours(); return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }
function cardMetas(){
  const m = db.metas;
  if(metasEditando) return metasInline();
  if(!temMetaSemanal()) return m.ocultarConvite ? '' : metasInline();
  const ini = segunda(new Date()); const { g, c } = contaSemana(ini);
  const ma = metaAcad(ini), mc = m.corrida;
  const anel = (f, t, cls, nome) => { if(!t) return ''; const r = 31, c = 2 * Math.PI * r, v = Math.min(f, t);
    return `<div class="hm-anel ${cls}"><div><svg viewBox="0 0 74 74" aria-hidden="true"><circle cx="37" cy="37" r="${r}"/><circle class="v" cx="37" cy="37" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - v / t)).toFixed(1)}"/></svg>
      <b>${f}<span>/${t}</span></b></div><small>${nome}</small></div>`; };
  /* dias: cor e letra do treino feito; corrida em âmbar; contorno = hoje */
  const porDia = {};
  db.sessoes.forEach(s => { const k = diaISO(new Date(s.data)); if(s.tipo === 'corrida'){ if(!porDia[k]) porDia[k] = 'corrida'; } else porDia[k] = s.tipo; });
  const hoje = diaISO(); let dias = '';
  for(let i = 0; i < 7; i++){
    const d = new Date(ini); d.setDate(d.getDate() + i); const k = diaISO(d), t = porDia[k];
    dias += `<span class="hm-dia${t ? ' f' : ''}${k === hoje ? ' hoje' : ''}"><i${t ? ` style="background:${tomDe(t)[0]}"` : ''}>${t ? (t === 'corrida' ? '' : t === LIVRE ? '+' : esc(t)) : ''}</i><small>${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'][i]}</small></span>`;
  }
  const falta = Math.max(0, ma - g) + Math.max(0, mc - c);
  const idx = (new Date().getDay() + 6) % 7, restam = 7 - idx;
  const [tit, sub] = !falta ? ['Meta batida ✓', 'semana fechada'] : falta > restam ? ['Apertado', `faltam ${falta} em ${restam} ${restam === 1 ? 'dia' : 'dias'}`] : ['No ritmo', `${plural(falta, 'falta', 'faltam')} ${falta} ${plural(falta, 'treino', 'treinos')} em ${restam} ${restam === 1 ? 'dia' : 'dias'}`];
  return `<section class="card hm-metas" aria-label="Metas da semana"><div class="hm-topo"><p class="rot">Sua semana</p><button type="button" class="lnk lnk-mini" data-acao="metas-editar">editar</button></div>
    <div class="hm-aneis">${anel(g, ma, 'g', 'academia')}${anel(c, mc, 'c', 'corrida')}<div class="hm-ritmo"><b>${tit}</b><span>${sub}</span></div></div>
    <div class="hm-dias" aria-hidden="true">${dias}</div></section>`;
}
function cardsRodape(){
  const ult = db.sessoes[db.sessoes.length - 1];
  let a = '';
  if(ult){
    const d = new Date(ult.data); const dd = diasDesde(ult.data);
    const quando = diaISO(d) === diaISO() ? 'hoje' : dd <= 1 && diaISO(new Date(Date.now() - DIA)) === diaISO(d) ? 'ontem' : d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
    let sub;
    if(ult.tipo === 'corrida'){ const r = ult.corrida || {}; sub = [r.km ? fmtNum(num(r.km)) + ' km' : '', r.min ? esc(r.min) + ' min' : ''].filter(Boolean).join(' · ') || 'corrida'; }
    else {
      const feitas = Object.values(ult.ex || {}).reduce((x, v) => x + (v || []).length, 0);
      const prev = ult.previsto ? Object.values(ult.previsto).reduce((x, v) => x + (v.series || 0), 0) : 0;
      sub = prev ? `${feitas}/${prev} séries` : `${feitas} séries`;
    }
    a = `<button type="button" class="card hm-mini" data-ir="historico"><p class="rot">Último treino</p><p class="hm-mt">${ult.tipo === 'corrida' ? 'Corrida' : ult.tipo === LIVRE ? esc(tituloSessao(ult).nome) : esc(ult.tipo)} · ${quando}</p><p class="cs">${sub}</p></button>`;
  }
  let b = '';
  const ids = [...new Set(Object.values(plano().treinos).flatMap(t => t.ex.map(e => e.id)))];
  for(const id of ids){
    const st = statusEx(id);
    if(st.k === 'parado'){ b = `<button type="button" class="card hm-mini hm-alerta" data-ir="historico" data-hex-ir="${id}"><p class="rot">Atenção</p><p class="hm-mt">${esc(nomeEx(id))}</p><p class="cs">parado há ${st.sem} sem.</p></button>`; break; }
  }
  if(!a && !b) return '';
  return `<div class="hm-dupla${a && b ? '' : ' um'}">${a}${b}</div>`;
}

let bvEscolha = 'pronto';        // primeiro acesso: pronto | gerar | zero
let metasEditando = false;       // metas da semana abertas para editar na home
const BV_IC = {
  pronto: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  gerar: '<svg viewBox="0 0 24 24"><path d="M12 3l2.2 5.4L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.6z"/></svg>',
  zero: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg>'
};
function telaBoasVindas(){
  const op = (k, t, d, tag) => `<button type="button" class="bv-op${bvEscolha === k ? ' on' : ''}" data-bv="${k}" role="radio" aria-checked="${bvEscolha === k}"><span class="bv-ic" aria-hidden="true">${BV_IC[k]}</span><span><b>${t}${tag ? ' <em class="bv-tag">' + tag + '</em>' : ''}</b><small>${d}</small></span></button>`;
  const p = PLANO_PADRAO; const n = p.rotacao.length;
  const fig = temFoto('agachamento') ? `<div class="bv-fig" aria-hidden="true">${fotoEx('agachamento')}</div>` : '';
  return `<section class="bv">${fig}
    <h1 class="bv-tit">Vamos montar<br>seu treino</h1>
    <p class="cs bv-sub">Leva 1 minuto. Dá pra mudar tudo depois.</p>
    <div class="bv-ops" role="radiogroup" aria-label="Como você quer começar">
      ${op('pronto', 'Plano pronto · ' + p.rotacao.join(''), `${n === 3 ? 'Três' : n} treinos prontos para começar hoje.`, 'Recomendado')}
      ${op('gerar', 'Gerar pelo meu objetivo', '3 perguntas e o app monta o plano.')}
      ${op('zero', 'Montar do zero', 'Você escolhe os exercícios.')}
    </div>
    <button type="button" class="btn bv-btn" data-acao="bv-continuar">Continuar</button>
    <p class="cs bv-conta">Já usa em outro aparelho? <button type="button" class="lnk lnk-mini hm-verde" data-acao="bv-entrar">Entrar na conta</button></p></section>`;
}
function guiaPrimeiro(){
  if(db.sessoes.length) return '';
  return `<section class="card hm-guia"><p class="rot">Na primeira vez</p>
    <div class="hm-passo agora"><span>1</span><div><b>Anote a carga de cada série</b><small>na próxima, o app sugere a carga</small></div></div>
    <div class="hm-passo"><span>2</span><div><b>Toque em Concluir no fim</b><small>o treino vai pro Histórico</small></div></div></section>`;
}
function metasInline(){
  const m = db.metas;
  const linha = (k, nome, cls) => `<div class="hm-step"><span class="hm-bola ${cls}" aria-hidden="true"></span><span class="hm-sn">${nome}</span>
    <button type="button" class="hm-sb" data-meta="${k}" data-delta="-1" aria-label="Menos ${nome.toLowerCase()}"${m[k] ? '' : ' disabled'}>−</button>
    <b aria-live="polite">${m[k]}×</b>
    <button type="button" class="hm-sb" data-meta="${k}" data-delta="1" aria-label="Mais ${nome.toLowerCase()}"${m[k] >= 7 ? ' disabled' : ''}>+</button></div>`;
  return `<section class="card hm-metas hm-edit" aria-label="Metas da semana"><div class="hm-topo"><p class="rot">Metas da semana</p>${metasEditando ? '<button type="button" class="lnk lnk-mini" data-acao="metas-pronto">Pronto</button>' : ''}</div>
    <p class="cs hm-nota" style="margin:4px 0 2px">Quantas vezes por semana você quer ir?</p>
    ${linha('academia', 'Academia', 'g')}${linha('corrida', 'Corrida', 'c')}
    <p class="cs hm-nota">${metasEditando ? `Zero = sem meta. <button type="button" class="lnk lnk-mini" data-acao="metas">Mais metas (km, cargas)</button>` : `Dá pra mudar quando quiser. <button type="button" class="lnk lnk-mini" data-acao="ocultar-convite">Agora não</button>`}</p></section>`;
}
function avisoInstalar(){
  if(!db.sessoes.length || ehApp() || db.vistoInstalar || !matchMedia('(pointer: coarse)').matches) return '';
  return `<section class="card hm-alerta hm-inst"><p class="rot">Guarde seus treinos</p><p class="hm-mt">Instale na tela de início</p>
    <p class="cs">No navegador, o celular pode apagar dados de sites pouco usados. Instalado, isso não acontece.</p>
    <div class="hm-inst-b"><button type="button" class="mini-btn" data-acao="como-instalar">Mostrar como</button><button type="button" class="lnk lnk-mini" data-acao="fechar-instalar">Depois</button></div></section>`;
}
/* cada treino tem um tom da paleta do app (ordem da rotação); corrida é âmbar */
/* cores dos treinos, na ordem da rotação (A, B, C, D…): 8 tons distintos, sem repetir o âmbar da corrida */
const TONS = [['#c24a37', '#8e2f22'], ['#7d8c47', '#4f5b2a'], ['#557c88', '#30505a'], ['#8a5876', '#5a344e'],
  ['#6a64a8', '#433e75'], ['#3f8a74', '#255a4b'], ['#b0587a', '#7a3552'], ['#8b6a4e', '#5c4532']];
function tomDe(k){
  if(k === 'corrida') return ['#d39a45', '#9c6519'];
  if(k === LIVRE) return ['#5c5953', '#34322e'];
  const ordem = [...new Set([...rotacao(), ...Object.keys(plano().treinos)])], i = ordem.indexOf(k);
  return TONS[(i < 0 ? 0 : i) % TONS.length];
}
const IC_TENIS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16.5c0-2 1-6 2.5-8.5l3.5 1.2c.3 1.6 1.4 2.8 3 3.3l5.5 1.6c2 .6 3.5 1.6 3.5 3.4v1H3z"/><path d="M3 19.5h18M9.5 11l1.5-1.2M11.5 12.5l1.5-1.2"/></svg>';
const HALO = ['#7d8c47', '#6d7a5a', '#3f8a74']; // tons verdes: halo claro atrás da imagem para o músculo verde não sumir
const estiloTom = k => { const [a, b] = tomDe(k); return `--t1:${a};--t2:${b}`; };
function figuraTreino(k){
  if(k === 'corrida' || k === LIVRE) return '';
  const lista = (plano().treinos[k]?.ex || []).filter(e => !ehCardio(e.id));
  const foto = lista.find(e => temFoto(e.id));
  if(foto) return `<div class="hm-fig hm-foto${HALO.includes(tomDe(k)[0]) ? ' halo' : ''}" aria-hidden="true">${fotoEx(foto.id)}</div>`;
  const ex = lista.find(e => POSES && FICHAS[e.id]);
  return ex ? `<div class="hm-fig" aria-hidden="true">${desenhoPose(ex.id, 'B')}</div>` : '';
}
/* R35 · opção B: o exercício ganha um painel próprio dentro do card do treino */
function painelTreino(k, exAtual){
  if(k === 'corrida' || k === LIVRE) return '';
  const lista = (plano().treinos[k]?.ex || []).filter(e => !ehCardio(e.id));
  const e = exAtual && (temFoto(exAtual.id) || (POSES && FICHAS[exAtual.id])) ? exAtual : (lista.find(x => temFoto(x.id)) || lista.find(x => POSES && FICHAS[x.id]));
  if(!e) return '';
  const img = temFoto(e.id) ? fotoEx(e.id) : desenhoPose(e.id, 'B');
  return `<div class="hm-painel" aria-hidden="true"><div class="hm-p-fig">${img}</div></div>`;
}
/* R41 · opção B: fileira com a miniatura de cada exercício do treino */
function previaTreino(k){
  const lista = (plano().treinos[k]?.ex || []).filter(e => temFoto(e.id));
  if(lista.length < 2) return '';
  const max = 7, mostra = lista.length > max ? lista.slice(0, max - 1) : lista, resto = lista.length - mostra.length;
  return `<div class="hm-prev"><p class="hm-prev-t">Hoje no treino</p><div class="hm-prev-l">${mostra.map(e =>
    FICHAS[e.id] ? `<button type="button" class="hm-prev-i" data-ficha="${e.id}" aria-label="Ver ficha de ${esc(e.nome)}">${fotoEx(e.id)}</button>` : `<span class="hm-prev-i">${fotoEx(e.id)}</span>`).join('')}${resto ? `<span class="hm-prev-i hm-prev-mais">+${resto}</span>` : ''}</div></div>`;
}
const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
/* =========================================================
   AVISOS DO INÍCIO (rodada 20): o app percebendo as coisas
   No máximo 1 alerta + 1 coisa boa por vez, na ordem de prioridade.
   ========================================================= */
const AVISO_TIPOS = [
  ['volta', 'Volta da pausa'], ['pausa', 'Dias sem treinar'], ['cansaco', 'Sinal de cansaço'], ['meta', 'Meta em risco'],
  ['musculo', 'Músculo esquecido'], ['pulado', 'Exercício pulado'], ['km', 'Corrida do mês'], ['constancia', 'Constância'], ['recorde', 'Recorde'],
];
const AV_IC = {
  pausa: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9v6M14 9v6"/>',
  volta: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/>',
  meta: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  musculo: '<path d="M4 14c2-6 6-9 10-9 2 0 3 1 3 3s-2 3-4 3c3 0 7 1 7 5 0 3-3 5-8 5-5 0-8-3-8-7z"/>',
  cansaco: '<path d="M4 7l6 6 4-4 6 6"/><path d="M20 11v4h-4"/>',
  pulado: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 14l6 4M15 14l-6 4"/>',
  km: '<circle cx="14" cy="4.5" r="2"/><path d="M10 21l2-6-3-3 3-4 3 3h3M7 13l2-3"/>',
  constancia: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/>',
  recorde: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6"/>',
};
const academia = () => db.sessoes.filter(s => s.tipo !== 'corrida').sort((a, b) => new Date(a.data) - new Date(b.data));
/* dias seguidos de constância: desde a segunda-feira da 1ª semana da sequência atual */
function diasConstancia(){
  const sq = sequencia(); if(!sq) return 0;
  const ini = segunda(new Date()); ini.setDate(ini.getDate() - 7 * (sq - (semanaNaMeta(segunda(new Date())) ? 1 : 0)));
  return diasEntre(ini, new Date()) + 1;
}
/* intervalo normal entre treinos (dias), nos últimos 2 meses */
function intervaloNormal(){
  const dias = [...new Set(academia().filter(s => diasDesde(s.data) <= 60).map(s => diaISO(new Date(s.data))))].sort();
  if(dias.length < 4) return null;
  const gaps = dias.slice(1).map((d, i) => diasEntre(dataDeISO(dias[i]), dataDeISO(d)));
  return { media: gaps.reduce((a, b) => a + b, 0) / gaps.length, maior: Math.max(...gaps) };
}
function voltaAtiva(){ return db.volta && db.volta.dia === diaISO(); }
/* quanto mais tempo parado, mais leve a volta. Força quase não cai nas 3 primeiras semanas
   (o corte ali é para evitar dor muscular); depois disso a perda fica real. */
function fatorVolta(dias){ return dias >= 84 ? 0.7 : dias >= 42 ? 0.8 : dias >= 21 ? 0.85 : 0.9; }
const pctVolta = f => Math.round(f * 100) + '%';
const kgVolta = kg => { const n = num(kg), f = db.volta?.f || 0.9; return n ? String(Math.round(n * f * 2) / 2) : kg; };
function avisosDisponiveis(){
  const out = [], off = db.avisosOff || {}, ac = academia(), ult = ac[ac.length - 1];
  const add = a => { if(!off[a.k]) out.push(a); };
  const sem = ult ? diasEntre(ult.data, new Date()) : 0;
  /* 1 · volta da pausa / dias sem treinar */
  if(ult && ac.length >= 3 && sem >= 10){
    const f = voltaAtiva() ? (db.volta.f || 0.9) : fatorVolta(sem), pc = pctVolta(f);
    const pq = sem >= 42 ? 'Depois de 6 semanas a força cai de verdade; voltar mais leve evita dor e lesão.' : sem >= 21 ? 'Depois de 3 semanas a força começa a cair; pegar leve evita dor e lesão.' : 'A força quase não caiu, mas pegar leve no primeiro treino evita dor forte nos dias seguintes.';
    const menos = voltaAtiva() ? !!db.volta.menos : sem >= 42;
    add({ k: 'volta', id: 'volta:' + ult.id, cor: 'ok', rot: 'Volta da pausa', tit: voltaAtiva() ? `Cargas a ${pc}${menos ? ' e 1 série a menos' : ''} hoje` : `Comece com ${pc} das cargas${menos ? ' e 1 série a menos' : ''}`,
      sub: voltaAtiva() ? `Os campos do treino já vêm com a carga reduzida${menos ? ' e uma série a menos nos exercícios de 3 ou mais' : ''}. Na próxima vez, volta ao normal.` : `${sem} dias parado. ${pq}${menos ? ' Uma série a menos nos exercícios de 3 séries reduz a dor muscular dos dias seguintes.' : ''}`,
      acao: voltaAtiva() ? null : ['volta-90', `Usar cargas a ${pc}`] });
  }
  /* (R36) "dias sem treinar" não é mais um aviso separado: aparece no card do treino (pausaInfo) */
  /* 2 · sinal de cansaço: 3+ exercícios abaixo da última vez */
  if(ult && diasDesde(ult.data) <= 7){
    const cai = mudancasDe(ult).filter(m => m.k === 'cai');
    if(cai.length >= 3){
      const ant = ac.filter(x => x.tipo === ult.tipo && x.id !== ult.id).pop();
      const dePnovo = ant && mudancasDe(ant).filter(m => m.k === 'cai').length >= 3;
      add({ k: 'cansaco', id: 'cans:' + ult.id, cor: 'queda', rot: 'Último treino', tit: `${cai.length} exercícios caíram no Treino ${esc(ult.tipo)}`,
        sub: dePnovo ? 'Pela segunda vez seguida. Vale uma semana leve: mesma rotina com ~70% das cargas.' : `Pode ser cansaço acumulado. Se repetir no próximo ${esc(ult.tipo)}, considere uma semana leve.`,
        acao: ['ver-hist', 'Ver o que caiu'] });
    }
  }
  /* 3 · meta da semana em risco */
  if(db.metas.academia){
    const ini = segunda(new Date()), { g } = contaSemana(ini), ma = metaAcad(ini), restam = 7 - (new Date().getDay() + 6) % 7, falta = ma - g;
    if(falta > 0 && falta > restam - (db.sessoes.some(x => diaISO(new Date(x.data)) === diaISO()) ? 1 : 0) && falta <= restam + 1)
      add({ k: 'meta', id: 'meta:' + diaISO(ini), cor: 'aviso', rot: 'Meta em risco', tit: `Faltam ${falta} ${plural(falta, 'treino', 'treinos')}, ${restam === 1 ? 'resta 1 dia' : `restam ${restam} dias`}`,
        sub: 'Dá para fechar com treinos em dias seguidos, ou ajustar a meta desta semana.', acao: ['metas', 'Ajustar meta'] });
  }
  /* 4 · músculo esquecido: grupo do plano abaixo de 10 séries/semana nas últimas 3 semanas */
  if(ac.length && diasDesde(ac[0].data) >= 21){
    const desde = Date.now() - 21 * DIA, vol = {};
    const doPlanoG = new Set(Object.values(plano().treinos).flatMap(t => t.ex.flatMap(e => FICHAS[e.id] ? FICHAS[e.id].p : [])));
    const GRANDES = ['peito', 'costas', 'ombro', 'pernas', 'posterior', 'gluteos'];   /* core, braços e panturrilha costumam ter pouco volume de propósito */
    doPlanoG.forEach(g => { if(GRANDES.includes(g)) vol[g] = 0; });
    ac.filter(x => new Date(x.data) >= desde).forEach(x => Object.entries(x.ex || {}).forEach(([id, sets]) => { const f = FICHAS[id]; if(!f) return;
      f.p.forEach(g => { if(g in vol) vol[g] += sets.length; }); f.s.forEach(g => { if(g in vol) vol[g] += sets.length / 2; }); }));
    const [g, n] = Object.entries(vol).map(([g, n]) => [g, n / 3]).sort((a, b) => a[1] - b[1])[0] || [];
    if(g && n < 10){
      const ex = Object.values(plano().treinos).flatMap(t => t.ex).find(e => FICHAS[e.id]?.p.includes(g));
      add({ k: 'musculo', id: 'musc:' + g + ':' + diaISO(segunda(new Date())), cor: 'aviso', rot: 'Músculo esquecido', tit: `${GRUPOS[g] || g}: ${fmtNum(Math.round(n * 10) / 10)} séries por semana`,
        sub: `O recomendado é de 10 a 20.${ex ? ` Uma série a mais em ${esc(ex.nome)} já ajuda.` : ''}` });
    }
  }
  /* 5 · exercício pulado em 3 das últimas 4 vezes */
  for(const [t, tr] of Object.entries(plano().treinos)){
    const vezes = ac.filter(x => x.tipo === t && doPlano(x, plano()) && x.previsto).slice(-4);
    if(vezes.length < 4) continue;
    const e = tr.ex.find(e => !ehCardio(e.id) && vezes.filter(x => x.previsto[e.id] && !(x.ex[e.id] || []).length).length >= 3);
    if(e){ add({ k: 'pulado', id: 'pul:' + e.id + ':' + vezes[3].id, cor: 'aviso', rot: 'Exercício pulado', tit: `${esc(e.nome)}: ficou de fora em 3 das últimas 4`,
      sub: `Se não cabe no Treino ${esc(t)}, dá para trocar por outro ou tirar do plano.`, acao: ['editar', 'Editar plano'] }); break; }
  }
  /* 6 · corrida do mês atrás do ritmo */
  if(db.metas.kmMes){
    const h = new Date(), ini = new Date(h.getFullYear(), h.getMonth(), 1), dm = new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate();
    const km = db.sessoes.filter(x => x.tipo === 'corrida' && new Date(x.data) >= ini).reduce((a, x) => a + (num(x.corrida?.km) || 0), 0);
    const falta = db.metas.kmMes - km, restam = dm - h.getDate() + 1;
    if(h.getDate() > dm / 2 && falta > 0 && km < db.metas.kmMes * h.getDate() / dm)
      add({ k: 'km', id: 'km:' + diaISO(ini), cor: 'aviso', rot: 'Corrida do mês', tit: `Faltam ${fmtNum(Math.round(falta * 10) / 10)} km em ${restam} ${restam === 1 ? 'dia' : 'dias'}`,
        sub: `${fmtNum(Math.round(km * 10) / 10)} de ${db.metas.kmMes} km até agora.` });
  }
  /* 7 · constância (só em marcos: 4, 8, 12… semanas) */
  const sq = sequencia();
  if(sq >= 4 && sq % 4 === 0){
    const d = diasConstancia();
    add({ k: 'constancia', id: 'const:' + sq, cor: 'ok', bom: true, rot: 'Constância', tit: `${d} dias de constância`, sub: `${sq} semanas seguidas batendo a meta. Continue assim.` });
  }
  /* 8 · recorde do último treino (no dia seguinte) */
  if(ult && diasEntre(ult.data, new Date()) === 1){
    const rec = mudancasDe(ult).find(m => m.rec);
    if(rec) add({ k: 'recorde', id: 'rec:' + ult.id, cor: 'ok', bom: true, rot: 'Recorde de ontem', tit: `${esc(nomeEx(rec.id))}: ${serieTxt(rec.id, ult.ex[rec.id].reduce((m, z) => forcaEst(num(z.kg) || 0, num(z.reps) || 0) > forcaEst(num(m.kg) || 0, num(m.reps) || 0) ? z : m))}`, sub: 'Sua melhor marca nesse exercício até hoje.' });
  }
  const ordem = AVISO_TIPOS.map(x => x[0]);
  return out.sort((a, b) => ordem.indexOf(a.k) - ordem.indexOf(b.k));
}
function avisosHome(){
  const ocultos = db.avisosOcultos || {};
  const vis = avisosDisponiveis().filter(a => !(ocultos[a.id] && (ocultos[a.id] === 'x' || Date.now() < ocultos[a.id])));
  const ruim = vis.find(a => !a.bom), bom = vis.find(a => a.bom);
  return [ruim, bom].filter(Boolean).map(a => `<section class="av av-${a.cor}" aria-label="${esc(a.rot)}">
    <div class="av-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${AV_IC[a.k]}</svg></div>
    <div class="av-txt"><p class="av-rot">${a.rot}</p><p class="av-tit">${a.tit}</p><p class="av-sub">${a.sub}</p>
      ${a.acao ? `<div class="av-b"><button type="button" class="av-btn" data-acao="${a.acao[0]}">${a.acao[1]}</button><button type="button" class="av-depois" data-av-depois="${esc(a.id)}">Agora não</button></div>` : ''}</div>
    <button type="button" class="av-x" data-av-x="${esc(a.id)}" aria-label="Dispensar aviso">${IC.x}</button></section>`).join('');
}
function avisoPausaRotulo(){
  const ac = academia(), ult = ac[ac.length - 1]; if(!ult) return '';
  const sem = diasEntre(ult.data, new Date()); return sem >= 3 ? ` · ${sem} dias sem treinar` : '';
}
/* R36 · pausa acima do normal: o card do treino diz isso no lugar do aviso separado */
function pausaInfo(){
  if((db.avisosOff || {}).pausa) return null;
  const ac = academia(), ult = ac[ac.length - 1]; if(!ult) return null;
  const sem = diasEntre(ult.data, new Date()); if(sem < 3 || (ac.length >= 3 && sem >= 10)) return null;
  const iv = intervaloNormal();
  if(iv && sem < Math.max(3, Math.round(iv.media) + 1)) return null;
  return { sem, iv, maior: iv && sem > iv.maior };
}
function rotuloPausa(p){
  const extra = p.maior ? 'sua maior pausa em 2 meses' : p.iv ? `você costuma treinar a cada ${fmtNum(Math.round(p.iv.media * 10) / 10)} dias` : '';
  return `<span><span class="hm-pausa">${p.sem} dias sem treinar</span>${extra ? ' · ' + extra : ''}</span>`;
}

/* lançar treino de outro dia: um painel só, com a data e as opções */
function retroPainel(){
  const ok = retroData && retroData !== diaISO();
  const d1 = new Date(); d1.setDate(d1.getDate() - 1);
  const d2 = new Date(); d2.setDate(d2.getDate() - 2);
  const rap = [[diaISO(d1), 'Ontem'], [diaISO(d2), 'Anteontem']].map(([iso, n]) =>
    `<button type="button" class="rt-dia${retroData === iso ? ' on' : ''}" data-acao="retro-dia" data-d="${iso}">${n}<small>${fmtDia(iso)}</small></button>`).join('');
  const keys = [...rotacao(), 'corrida'];
  const opcoes = keys.map(k => {
    const foco = k === 'corrida' ? 'Cardio' : plano().treinos[k].foco;
    const ex = k === 'corrida' ? null : (plano().treinos[k].ex || []).find(e => temFoto(e.id));
    const ico = k === 'corrida' ? IC_TENIS : ex ? fotoEx(ex.id) : `<b>${k}</b>`;
    return `<button type="button" class="escolha" data-tipo="${k}" data-home="1"${ok ? '' : ' disabled'}>
      <span class="e-ico" style="--c:${tomDe(k)[0]}">${ico}${ex ? `<i>${k}</i>` : ''}</span>
      <span class="e-txt"><span class="e-nome">${k === 'corrida' ? 'Corrida' : 'Treino ' + k}</span><span class="e-foco">${esc(foco)}</span></span>
      <span class="e-quando">${quandoFoi(k)}</span></button>`;
  }).join('');
  return `<section class="card rt-pnl">
    <div class="rt-cab"><h2>Treino de outro dia</h2><button type="button" class="lnk lnk-mini" data-acao="retro-fechar">Cancelar</button></div>
    <p class="rt-passo"><b>1</b> Quando foi?</p>
    <div class="rt-dias">${rap}${(() => { const outra = ok && !rap.includes('rt-dia on'); return `<label class="rt-dia rt-outra${outra ? ' on' : ''}">Outra data<input class="inp" type="date" id="retro-data" data-retro="1" value="${outra ? esc(retroData) : ''}"`; })()} min="${limiteRetro()}" max="${diaISO()}"></label></div>
    <p class="rt-passo${ok ? '' : ' off'}"><b>2</b> O que você fez${ok ? ' em <em>' + fmtDia(retroData) + '</em>' : ''}?</p>
    <div class="escolhas rt-op${ok ? '' : ' off'}">${opcoes}</div>
  </section>`;
}
let maisAberto = false;
function retroCaixa(){
  const od = retroAberto && retroData && retroData !== diaISO();
  return `<div class="card retro-box hm-retro"><label class="lb" for="retro-data">Data do treino</label>
    <input class="inp" type="date" id="retro-data" data-retro="1" value="${esc(retroData)}" min="${limiteRetro()}" max="${diaISO()}">
    <p class="cs" style="margin-top:6px">${od ? `Toque no treino acima: ele será registrado em <b>${fmtDia(retroData)}</b>.` : 'Escolha a data e depois o treino acima.'}</p>
    <div class="acoes"><button type="button" class="lnk lnk-mini" data-acao="retro-fechar">Cancelar</button></div></div>`;
}
function folhaMais(){
  const ult = (db.livres || [])[0];
  return `<div class="folha-fundo" data-fundo="mais"><section class="folha mais-f" role="dialog" aria-modal="true" aria-label="Outras opções de treino">
    <div class="folha-alca" aria-hidden="true"></div>
    <button type="button" class="mais-op" data-acao="livre-montar"><span class="mais-ic">+</span><span><b>Treino personalizado</b><small>${ult ? `${esc(ult.nome)} · último em ${fmtData(new Date(ult.em))}` : 'monte com qualquer exercício'}</small></span><i>›</i></button>
    <button type="button" class="mais-op" data-acao="retro-abrir"><span class="mais-ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg></span><span><b>Treino de outro dia</b><small>A, B, C ou corrida em uma data passada</small></span><i>›</i></button>
    <button type="button" class="mais-op" data-acao="peso-novo"><span class="mais-ic"><svg viewBox="0 0 24 24"><rect x="4" y="4.5" width="16" height="15" rx="3.5"/><path d="M8.8 10a3.2 3.2 0 0 1 6.4 0"/><path d="M12 10l1.4-1.5"/></svg></span><span><b>Registrar peso</b><small>${(() => { const u = pesosOrd().pop(); return u ? `último: ${fmtKg(u.kg)} em ${fmtData(dataDeISO(u.data))}` : 'acompanhe o seu peso corporal'; })()}</small></span><i>›</i></button>
  </section></div>`;
}
/* montar o treino personalizado */
let mont = null;                 // { nome, lista: [{ id, series }] }
let montBusca = '', montFiltro = 'tudo';
const CORPO_IDS = ['barra-fixa', 'barra-supinada', 'mergulho', 'triceps-banco', 'elevacao-pernas', 'elevacao-pernas-paralela', 'remada-invertida', 'flexao', 'flexao-inclinada', 'flexao-diamante', 'afundo', 'afundo-reverso', 'passada', 'bulgaro', 'step-up', 'ponte-gluteo', 'agachamento-goblet', 'pular-corda', 'superman'];
const MONT_FILTROS = [['tudo', 'Tudo'], ['corpo', 'Peso do corpo'], ['halter', 'Halteres'], ['barra', 'Barra'], ['cardio', 'Cardio']];
function filtroOk(b){
  const pz = FICHAS[b.id]?.peso;
  if(montFiltro === 'tudo') return true;
  if(montFiltro === 'cardio') return b.g === 'cardio';
  if(montFiltro === 'corpo') return b.g !== 'cardio' && (CORPO_IDS.includes(b.id) || !pz) || b.id === 'pular-corda';
  return pz === montFiltro;
}
function montResultados(){
  const ja = new Set(mont.lista.map(x => x.id));
  const base = montBusca.trim() ? buscarBib(montBusca, []) : BIB;
  const itens = base.filter(filtroOk).slice(0, 30);
  if(!itens.length) return '<p class="cs" style="padding:12px 0">Nada encontrado.</p>';
  return itens.map(b => `<button type="button" class="mt-res${ja.has(b.id) ? ' on' : ''}" data-mont-add="${b.id}" aria-pressed="${ja.has(b.id)}"><span><b>${esc(b.nome)}</b><small>${GRUPOS[b.g] || b.g}</small></span><i aria-hidden="true">${ja.has(b.id) ? '✓' : '+'}</i></button>`).join('');
}
function telaMontar(){
  if(!mont) mont = { nome: '', lista: [] };
  const recentes = (db.livres || []).filter(l => l.nome !== mont.nome || !mont.lista.length);
  const sel = mont.lista.map((x, i) => { const b = BIB_ID[x.id]; if(!b) return '';
    return `<div class="mt-sel"><span class="mt-n"><b>${esc(b.nome)}</b><small>${x.series} ${b.g === 'cardio' ? plural(x.series, 'rodada', 'rodadas') : plural(x.series, 'série', 'séries')}</small></span>
      <button type="button" class="mt-b" data-mont-ser="${i}" data-d="-1" aria-label="Menos uma série"${x.series <= 1 ? ' disabled' : ''}>−</button><b class="mt-c">${x.series}</b>
      <button type="button" class="mt-b" data-mont-ser="${i}" data-d="1" aria-label="Mais uma série"${x.series >= 10 ? ' disabled' : ''}>+</button>
      <button type="button" class="mt-x" data-mont-tirar="${i}" aria-label="Tirar ${esc(b.nome)}">${IC.x}</button></div>`; }).join('');
  return `<div class="mt-topo"><button type="button" class="lnk" data-acao="mont-cancelar">Cancelar</button><span>Treino personalizado</span><span></span></div>
    <input class="mt-nome" id="mont-nome" type="text" maxlength="30" placeholder="Nome (ex.: Praia)" value="${esc(mont.nome)}" aria-label="Nome do treino" autocomplete="off">
    ${!mont.lista.length && recentes.length ? `<div class="sec"><span>Recentes</span></div><div class="mt-rec">${recentes.map((l, i) => `<button type="button" class="chip" data-mont-rec="${i}">${esc(l.nome)} · ${l.lista.length}</button>`).join('')}</div>` : ''}
    ${mont.lista.length ? `<section class="card mt-lista"><p class="rot">No treino · ${mont.lista.length}</p>${sel}</section>` : ''}
    <label class="busca mt-busca">${ICON_LUPA}<input type="search" placeholder="Buscar exercício" data-busca="mont" value="${esc(montBusca)}" aria-label="Buscar exercício" autocomplete="off"></label>
    <div class="mt-filtros" role="group" aria-label="Filtrar">${MONT_FILTROS.map(([k, n]) => `<button type="button" class="${montFiltro === k ? 'on' : ''}" data-mont-filtro="${k}" aria-pressed="${montFiltro === k}">${n}</button>`).join('')}</div>
    <div id="mont-res" class="mt-resultados">${montResultados()}</div>
    <div class="mt-rodape"><button type="button" class="btn" data-acao="mont-comecar"${mont.lista.length ? '' : ' disabled'}>${mont.lista.length ? `Começar · ${mont.lista.length} ${plural(mont.lista.length, 'exercício', 'exercícios')}` : 'Escolha os exercícios'}</button></div>`;
}
function montarComecar(){
  const rk = rascKey(LIVRE); const velho = db.rascunhos[rk];
  const rd = velho && !rascunhoVencido(velho) ? velho : { ex: {}, trocas: {}, criado: Date.now() };
  rd.nome = mont.nome.trim(); rd.avulsos = mont.lista.map(x => x.id); rd.extras = {};
  mont.lista.forEach(x => { rd.extras[x.id] = x.series - exDaBib(x.id).series; });
  db.rascunhos[rk] = rd;
  /* guarda a montagem para reusar (as 6 mais recentes, uma por nome) */
  const nome = nomeLivre(rd);
  db.livres = [{ nome, lista: mont.lista.map(x => ({ ...x })), em: Date.now() }, ...(db.livres || []).filter(l => l.nome !== nome)].slice(0, 6);
  escolherTipo(LIVRE, retroAberto && retroData ? retroData : null);
  mont = null; montBusca = ''; montFiltro = 'tudo'; aba = 'hoje'; save(); render(); window.scrollTo(0, 0);
}
/* R44 · aviso de sumiço: de brincadeira, piora conforme os dias sem treinar */
const SUMICO = [[31, 4, 'Você está sendo procurado.', 'Me entregar'], [21, 3, 'Quase um mês. Tá de brincadeira?', 'Treinar hoje'], [14, 2, 'Duas semanas. Sério?', 'Treinar hoje'], [7, 1, 'Ué. O que houve?', 'Treinar hoje']];
function sumicoInfo(){
  const ac = academia(), ult = ac[ac.length - 1]; if(!ult) return null;   // só musculação conta: corrida não zera
  const d = diasEntre(ult.data, new Date()), n = SUMICO.find(x => d >= x[0]); if(!n) return null;
  const id = ult.id + ':' + n[1];
  return db.sumicoOff === id ? null : { d, nivel: n[1], tit: n[2], bt: n[3], id };
}
function cardSumico(s, prox){
  return `<section class="sm sm${s.nivel}" role="status">${s.nivel === 3 ? '<i class="sm-fita" aria-hidden="true"></i>' : ''}
    <p class="sm-d">${s.d} dias sem treinar</p><h2 class="sm-t">${s.tit}</h2>
    <div class="sm-bts"><button type="button" class="sm-p" data-tipo="${prox}" data-home="1">${s.bt}</button><button type="button" class="sm-s" data-acao="sumico-off" data-id="${esc(s.id)}">Me deixa</button></div></section>`;
}
function telaHome(){
  if(!db.configurado) return telaBoasVindas();
  const rot = rotacao();
  const and = emAndamento();
  const topo = bannerSalvo();
  const outroDia = retroAberto && retroData && retroData !== diaISO();
  let principal;
  const hojeTxt = 'Hoje · ' + DIAS_LONGOS[new Date().getDay()];
  if(and){
    const pct = and.corrida ? 0 : Math.round(and.feitas / and.total * 100);
    const pnA = painelTreino(and.t, and.atual?.e);
    const agora = and.atual ? `<p class="hm-h-info">Agora: <b>${esc(and.atual.e.nome)}</b> · ${and.atual.n}ª série${and.atual.ult ? '<br>Última: ' + serieTxt(and.atual.e.id, and.atual.ult) : ''}</p>` : '';
    principal = `<section class="hm-hero${pnA ? ' com-painel' : ''}" style="${estiloTom(and.t)}">${pnA}<div class="hm-h-txt">
      <p class="hm-h-rot">Em andamento</p>
      <h1 class="hm-h-tit">${and.corrida ? 'Corrida' : and.t === LIVRE ? esc(nomeLivre(db.rascunhos[rascKey(LIVRE)])) : 'Treino ' + esc(and.t)}</h1>
      ${and.corrida ? '' : `<p class="hm-h-foco">${and.exFeitos} de ${and.nEx} exercícios · ${and.feitas}/${and.total} séries</p>
      <div class="hm-h-prog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Séries feitas"><i style="width:${pct}%"></i></div>`}
      ${agora}</div>
      <button type="button" class="hm-h-btn" data-tipo="${and.t}" data-home="1">Continuar treino</button></section>
      <div class="hm-chips">${[...rot, 'corrida'].filter(k => k !== and.t).map(k => `<button type="button" class="hm-chip" data-tipo="${k}" data-home="1"><i style="background:${tomDe(k)[0]}"></i>${k === 'corrida' ? 'Corrida' : k}</button>`).join('')}<button type="button" class="hm-chip hm-mais" data-acao="mais" aria-label="Treino personalizado ou de outro dia" aria-haspopup="dialog">+</button></div>`;
  } else if(retroAberto){
    principal = retroPainel();
  } else {
    const prox = proximoRot();
    const feitoHoje = db.sessoes.some(s => diaISO(new Date(s.data)) === diaISO() && s.tipo !== 'corrida');
    const tr = plano().treinos[prox];
    const outros = [...rot.filter(k => k !== prox), 'corrida'];
    const alts = outros.map(k => {
      const ex = k === 'corrida' ? null : (plano().treinos[k]?.ex || []).find(e => temFoto(e.id));
      return `<button type="button" class="hm-alt" data-tipo="${k}" data-home="1" style="--c:${tomDe(k)[0]}"><span class="hm-alt-img">${k === 'corrida' ? IC_TENIS : ex ? fotoEx(ex.id) : `<b>${esc(k)}</b>`}</span><b>${k === 'corrida' ? 'Corrida' : 'Treino ' + esc(k)}</b><small>${quandoFoi(k)}</small></button>`;
    }).join('') +
      `<button type="button" class="hm-alt hm-alt-mais${retroAberto ? ' on' : ''}" data-acao="mais" aria-label="Treino personalizado ou de outro dia" aria-haspopup="dialog">${IC.mais || '+'}</button>`;
    const sm = !outroDia && !feitoHoje ? sumicoInfo() : null;
    const pz = !sm && !outroDia && !feitoHoje && db.sessoes.length ? pausaInfo() : null;
    const rotulo = outroDia ? 'Lançar treino de ' + fmtDia(retroData) : feitoHoje ? 'Treino de hoje feito ✓ · próximo' : !db.sessoes.length ? 'Primeiro treino' : pz ? rotuloPausa(pz) : hojeTxt + (sm ? '' : avisoPausaRotulo());
    const q = quandoFoi(prox);
    const pnP = painelTreino(prox);
    principal = (sm ? cardSumico(sm, prox) : '') + `<section class="hm-hero${feitoHoje && !outroDia ? ' feito' : ''}${pnP ? ' com-painel' : ''}" style="${estiloTom(prox)}">${pnP}<div class="hm-h-txt">
      <p class="hm-h-rot${pz ? ' pausa' : ''}">${rotulo}</p>
      <h1 class="hm-h-tit">Treino ${esc(prox)}</h1>
      ${tr.foco ? `<p class="hm-h-foco">${esc(tr.foco)}</p>` : ''}
      </div>${previaTreino(prox)}
      <button type="button" class="hm-h-btn" data-tipo="${prox}" data-home="1">${outroDia ? 'Lançar' : 'Começar'} Treino ${esc(prox)}</button></section>
      <p class="hm-alt-rot">Ou faça outro</p><div class="hm-alts">${alts}</div>`;
  }
  return topo + principal + (retroAberto && and ? retroCaixa() : '') + (maisAberto ? folhaMais() : '') + (retroAberto ? '' : avisosHome()) + lembreteBackup() + guiaPrimeiro() + cardMetas() + avisoInstalar() + cardsRodape();
}

function telaHoje(){
  const rot = rotacao();
  const t = tipoAtual();
  const keys = [...rot, 'corrida'];
  const topo = bannerSalvo();
  const tt = tipoAtual(); if(tt === LIVRE) keys.push(LIVRE);
  if(!t){
    const sug = !(retroAberto && retroData && retroData !== diaISO()) && db.sessoes.length ? proximoRot() : null;
    const opcoes = keys.map(k => {
      const foco = k === 'corrida' ? 'Cardio' : plano().treinos[k].foco;
      const ex = k === 'corrida' ? null : (plano().treinos[k].ex || []).find(e => temFoto(e.id));
      const ico = k === 'corrida' ? IC_TENIS : ex ? fotoEx(ex.id) : `<b>${k}</b>`;
      return `<button type="button" class="escolha${k === sug ? ' sug' : ''}" data-tipo="${k}">
        <span class="e-ico" style="--c:${tomDe(k)[0]}">${ico}${ex ? `<i>${k}</i>` : ''}</span>
        <span class="e-txt"><span class="e-nome">${k === 'corrida' ? 'Corrida' : 'Treino ' + k}</span><span class="e-foco">${esc(foco)}</span></span>
        <span class="e-quando">${quandoFoi(k)}${k === sug ? '<em>sugerido</em>' : ''}</span></button>`;
    }).join('');
    const outroDia = retroAberto && retroData && retroData !== diaISO();
    const retroBox = retroAberto
      ? `<div class="retro-box"><label class="lb" for="retro-data">Data do treino</label>
          <input class="inp" type="date" id="retro-data" data-retro="1" value="${esc(retroData)}" min="${limiteRetro()}" max="${diaISO()}">
          <p class="cs" style="margin-top:6px">${outroDia ? `Escolha o treino acima: ele será registrado em <b>${fmtDia(retroData)}</b>.` : 'Escolha a data e depois o treino acima.'}</p>
          <div class="acoes"><button type="button" class="lnk" data-acao="retro-fechar">Voltar para hoje</button></div></div>`
      : `<div class="acoes" style="margin-top:12px"><button type="button" class="lnk" data-acao="retro-abrir">Esqueceu de registrar? Lançar treino de outro dia</button></div>`;
    return topo + cab(outroDia ? 'Outro dia' : 'Hoje', 'Qual treino?', '', calendario(outroDia ? dataDeISO(retroData) : new Date())) +
      `<div class="sec"><span>${outroDia ? 'Escolha o do dia ' + fmtDia(retroData) : 'Escolha o de hoje'}</span><span>${esc(plano().nome)}</span></div><div class="escolhas">${opcoes}</div>` + retroBox;
  }
  const seg = keys.map(k =>
    `<button type="button" role="tab" aria-selected="${k === t}" data-tipo="${k}" class="${k === t ? 'on' : ''}">${k === 'corrida' ? 'Corrida' : k === LIVRE ? 'Personalizado' : k}</button>`
  ).join('');
  const rt = dataRetro();
  let cont = '', fixo = '';
  if(t !== 'corrida'){
    const rd = db.rascunhos[rascKey(t)], lista = montarDia(plano(), t, rd).filter(e => !ehCardio(e.id));
    const tot = lista.reduce((a, e) => a + e.series, 0), feitas = lista.reduce((a, e) => a + Math.min(e.series, feitasDe(rd?.ex?.[e.id])), 0);
    const pct = tot ? Math.round(feitas / tot * 100) : 0;
    cont = `<div class="tr-cont"><b>${feitas}<span>/${tot}</span></b><small>séries</small></div><div class="tr-prog" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
    if(t !== LIVRE && tot) fixo = `<div class="tr-fixo" aria-hidden="true" style="${estiloTom(t)}"><div class="tr-fixo-l"><b>Treino ${esc(t)}</b><span>${feitas}/${tot} séries</span></div><div class="tr-fixo-p"><i style="width:${pct}%"></i></div></div>`;
  }
  const banda = `<section class="tr-banda" style="${estiloTom(t)}">
    <div class="tr-pilulas" role="tablist" aria-label="Treino">${seg}</div>
    <div class="tr-cab"><div><p class="tr-rot${rt ? ' retro' : ''}">${rt ? `<span>Registrando em <b>${fmtDia(rt)}</b></span><button type="button" class="lnk lnk-mini" data-acao="retro-hoje">mudar para hoje</button>` : t === 'corrida' ? 'Cardio' : t === LIVRE ? 'Personalizado' : 'Treino de hoje'}</p>
      <h1>${t === 'corrida' ? 'Corrida' : t === LIVRE ? `<input class="tr-nome" id="livre-nome" type="text" maxlength="30" value="${esc(db.rascunhos[rascKey(LIVRE)]?.nome || '')}" placeholder="Treino personalizado" aria-label="Nome do treino">` : 'Treino ' + esc(t)}</h1><p class="tr-foco">${t === 'corrida' ? 'Ritmo confortável' : t === LIVRE ? 'fora do plano' : esc(plano().treinos[t].foco || '')}</p></div>${cont}</div></section>`;
  return topo + banda + fixo + (t === 'corrida' ? telaCorrida() : telaTreino(t));
}

function rascKey(t){ return db.planoAtivo + ':' + t; }
function rascunhoVencido(rd){
  const ult = rd.editado || rd.criado || Date.now(); const parado = Date.now() - ult;
  return parado > 16 * 3600e3 || (diaISO(new Date(ult)) !== diaISO() && parado > 3 * 3600e3);
}
/* treino feito mas sem tocar em Concluir: nunca é descartado, é salvo sozinho com a data em que foi feito */
function previstoDe(lista){
  const p = {};
  lista.forEach(e => { p[e.id] = { series: e.series, ...(e.trocado ? { trocadoDe: e.orig } : {}), ...(e.avulso ? { soHoje: true } : {}) }; });
  return p;
}
function salvarEsquecidos(){
  let n = 0;
  for(const [rk, rd] of Object.entries(db.rascunhos)){
    if(rk === 'corrida' || !rd || !rd.ex || !rascunhoVencido(rd)) continue;
    const ex = {};
    for(const [id, sets] of Object.entries(rd.ex)){
      const feitos = (sets || []).filter(s => s && s.reps !== '' && s.reps != null).map(s => ({ kg: s.kg, reps: s.reps }));
      if(feitos.length) ex[id] = feitos;
    }
    delete db.rascunhos[rk];
    if(!Object.keys(ex).length) continue;
    const i = rk.lastIndexOf(':'); const pid = rk.slice(0, i), t = rk.slice(i + 1);
    const tr = t === LIVRE ? { foco: 'Personalizado' } : db.planos[pid]?.treinos?.[t];
    const previsto = tr ? previstoDe(montarDia(db.planos[pid], t, rd)) : null;
    db.sessoes.push({ id: Date.now() + n, data: (rd.dataReg ? dataDeISO(rd.dataReg) : new Date(rd.editado || rd.criado)).toISOString(), tipo: t, planoId: pid, nome: t === LIVRE ? nomeLivre(rd) : 'Treino ' + t, foco: tr ? tr.foco : '', ex, ...(previsto ? { previsto } : {}), auto: true });
    n++;
  }
  if(n){ ordenarSessoes(); save(); }
  return n;
}
function rascunho(t){
  const rk = rascKey(t);
  let rd = db.rascunhos[rk];
  /* rascunho parado há mais de 16 h não vaza para o próximo treino; se tinha séries feitas, vira registro no Histórico */
  if(rd && rascunhoVencido(rd)){ salvarEsquecidos(); rd = null; }
  if(!rd) rd = db.rascunhos[rk] = { ex: {}, trocas: {}, extras: {}, criado: Date.now() };
  if(!rd.trocas) rd.trocas = {};
  if(!rd.extras) rd.extras = {};
  if(!rd.avulsos) rd.avulsos = [];
  if(!rd.criado) rd.criado = Date.now();
  return rd;
}
/* exercícios do treino com as trocas e séries extras do dia aplicadas (o plano não muda) */
function exerciciosDoDia(t){ return montarDia(plano(), t, rascunho(t)); }
function montarDia(pl, t, rd){
  const tr = t === LIVRE ? { ex: [] } : pl && pl.treinos && pl.treinos[t]; if(!tr) return [];
  rd = { trocas: {}, extras: {}, avulsos: [], ...rd };
  return tr.ex.map(e => {
    const extra = rd.extras[e.id] || 0;
    const corte = pl === plano() && voltaAtiva() && db.volta.menos && e.series >= 3 ? 1 : 0;   // volta de pausa longa: 1 série a menos onde há 3+
    const base = { ...e, orig: e.id, base: e.series - corte, series: e.series - corte + extra, extra };
    const alt = rd.trocas[e.id] && BIB_ID[rd.trocas[e.id]];
    return alt ? { ...base, id: alt.id, nome: alt.nome, obs: '', trocado: true } : { ...base, trocado: false };
  }).concat((rd.avulsos || []).filter(id => BIB_ID[id]).map(id => {
    const b = exDaBib(id); const extra = rd.extras[id] || 0;
    return { ...b, orig: id, base: b.series, series: b.series + extra, extra, trocado: false, avulso: true };
  }));
}
let addHoje = false;            // painel de adicionar exercício aberto
let addPlano = false;           // ao adicionar, salvar também no plano
function resultadosHoje(t, q){
  const excluir = exerciciosDoDia(t).map(x => x.id);
  const itens = q.trim() ? buscarBib(q, excluir) : BIB.filter(b => b.g === 'cardio' && !excluir.includes(b.id));
  return itens.map(b => `<button type="button" class="chip" data-avulso="${b.id}">+ ${esc(b.nome)}</button>`).join('') || '<span class="cs">Nada encontrado com esse nome.</span>';
}
/* ---------- busca por nome (troca e editor) ---------- */
const normTxt = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
let buscaTxt = '';
const ICON_LUPA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
/* erro de digitação: até 1 letra trocada, faltando, sobrando ou invertida (2 em termos de 9+ letras),
   comparando com a palavra inteira ou com o começo dela ("agachameto" acha Agachamento) */
function distOSA(a, b){
  const m = a.length, n = b.length; if(Math.abs(m - n) > 2) return 9;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for(let j = 1; j <= n; j++) d[0][j] = j;
  for(let i = 1; i <= m; i++) for(let j = 1; j <= n; j++){
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if(i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
function quase(t, w){
  if(w.length < 3) return false;
  const lim = t.length >= 9 ? 2 : 1;
  if(distOSA(t, w) <= lim) return true;
  for(let L = t.length - 1; L <= t.length + 1; L++) if(L >= 3 && L < w.length && distOSA(t, w.slice(0, L)) <= lim) return true;
  return false;
}
function buscarBib(q, excluir = []){
  const termos = normTxt(q).split(/\s+/).filter(Boolean);
  if(!termos.length) return [];
  /* ordem: início do grupo muscular > início de palavra no nome > pedaço no meio de uma palavra ("ant" acha Antebraço antes de Panturrilha) */
  const pontos = b => {
    const nome = normTxt(b.nome + ' ' + (APELIDOS[b.id] || '')), grupo = normTxt(GRUPOS[b.g] || ''), palavras = nome.split(/[^a-z0-9]+/);
    let s = 0;
    for(const t of termos){
      if(grupo.startsWith(t)) s += 3;
      else if(palavras.some(w => w.startsWith(t))) s += 2;
      else if(nome.includes(t) || grupo.includes(t)) s += 1;
      else if(t.length >= 4 && [...palavras, ...grupo.split(/[^a-z0-9]+/)].some(w => quase(t, w))) s += 0.5;
      else return 0;
    }
    return s;
  };
  return BIB.filter(b => !excluir.includes(b.id)).map((b, i) => ({ b, s: pontos(b), i }))
    .filter(x => x.s).sort((x, y) => y.s - x.s || x.i - y.i).slice(0, 12).map(x => x.b);
}
function resultadosTroca(e, lista, q){
  const voltar = e.trocado ? `<button type="button" class="chip" data-alt="" data-orig="${e.orig}">Voltar: ${esc(nomeEx(e.orig))}</button>` : '';
  const excluir = lista.map(x => x.id).concat(e.orig);
  const itens = q.trim() ? buscarBib(q, excluir) : alternativas(e, lista);
  const vazio = q.trim() ? '<span class="cs">Nada encontrado com esse nome.</span>' : (e.trocado ? '' : '<span class="cs">Busque pelo nome acima.</span>');
  return voltar + (itens.map(a => `<button type="button" class="chip" data-alt="${a.id}" data-orig="${e.orig}">${esc(a.nome)}</button>`).join('') || vazio);
}
function resultadosEditor(ti, q){
  if(!q.trim()) return '';
  const itens = buscarBib(q, ed.treinos[ti].ex.map(x => x.id));
  const criar = `<button type="button" class="chip chip-criar" data-ed="criar" data-ti="${ti}">+ Criar “${esc(q.trim())}”</button>`;
  return itens.map(b => `<button type="button" class="chip" data-addbusca="${b.id}" data-ti="${ti}">+ ${esc(b.nome)}</button>`).join('') + criar || '<span class="cs">Nada encontrado. Use “+ Outro” na lista abaixo para criar.</span>';
}
function setsDe(rd, e){
  let sets = rd.ex[e.id];
  if(!sets || sets.length !== e.series){
    const old = sets || [];
    sets = rd.ex[e.id] = Array.from({ length: e.series }, (_, i) => old[i] || { kg: '', reps: '' });
  }
  return sets;
}
const completo = sets => sets.length && sets.every(s => s.reps !== '');
/* trocas sugeridas: mesmo movimento primeiro (remada por remada), depois o resto do grupo.
   Dentro disso: outro equipamento antes (o aparelho pode estar ocupado) e o que já foi feito antes. */
function alternativas(e, lista){
  const ref = BIB_ID[e.orig] || BIB_ID[e.id]; if(!ref) return [];
  const mv = MOV[ref.id] || {};
  const usados = {};
  db.sessoes.forEach(s => Object.keys(s.ex || {}).forEach(id => { usados[id] = (usados[id] || 0) + 1; }));
  const nota = b => {
    const m = MOV[b.id] || {};
    let n = 0;
    if(mv.m && m.m === mv.m) n += 100;
    if(mv.m && m.m === mv.m && m.v === mv.v) n += 20;
    if(b.eq !== ref.eq) n += 5;
    if(usados[b.id]) n += Math.min(usados[b.id], 3);
    return n;
  };
  return BIB.filter(b => b.g === ref.g && b.id !== e.id && b.id !== e.orig && !lista.some(x => x.id === b.id))
    .map((b, i) => ({ b, n: nota(b), i })).sort((x, y) => y.n - x.n || x.i - y.i).slice(0, 6).map(x => x.b);
}

function telaTreino(t){
  const p = treinoDe(t);
  const rd = rascunho(t);
  const lista = exerciciosDoDia(t);
  const totalSeries = lista.reduce((a, e) => a + e.series, 0);
  const cards = lista.map(e => {
    const sets = setsDe(rd, e);
    const feitas = sets.filter(s => s.reps !== '').length;
    if(completo(sets) && !abertos.has(e.id)){
      const resumo = sets.map(s => serieTxt(e.id, s)).join(' · ');
      return `<button type="button" class="ex-feito ${recemFechado === e.id ? 'novo' : ''}" data-abrir="${e.id}" aria-label="Editar ${esc(e.nome)}">
        <span class="ef-ok" aria-hidden="true">✓</span>
        <span class="ef-txt"><span class="ef-nome">${esc(e.nome)}</span><span class="ef-res">${resumo}</span></span>
        <span class="ef-ed">editar</span></button>`;
    }
    const last0 = ultimo(e.id), last = last0 && voltaAtiva() ? { ...last0, sets: last0.sets.map(z => ({ ...z, kg: kgVolta(z.kg) })) } : last0;
    const cardio = ehCardio(e.id);
    let ult = 'Sem registro anterior', hint = '';
    if(last && cardio){
      ult = `Última · ${fmtData(last.data)} · ` + last.sets.map(s => serieTxt(e.id, s)).join(', ');
    } else if(last){
      const kgs = last.sets.map(s => s.kg).filter(Boolean);
      const mesmoKg = kgs.length && kgs.every(k => k === kgs[0]);
      ult = `Última · ${fmtData(last.data)} · ` + (mesmoKg
        ? `${kgTxt(kgs[0])} kg × ${last.sets.map(s => esc(s.reps)).join(', ')}`
        : last.sets.map(s => `${s.kg ? kgTxt(s.kg) + '×' : ''}${esc(s.reps)}`).join(', '));
      if(last.sets.length >= e.series && last.sets.every(s => (num(s.reps) ?? 0) >= e.reps[1]))
        hint = `<p class="hint">${IC.up}Topo da faixa: suba a carga</p>`;
    }
    const alts = alternativas(e, lista);
    const painel = trocando === e.orig ? `<div class="troca"><p class="troca-t">Aparelho ocupado? Troque só hoje</p>
        <label class="busca">${ICON_LUPA}<input type="search" placeholder="Buscar pelo nome" data-busca="troca" data-orig="${e.orig}" value="${esc(buscaTxt)}" aria-label="Buscar exercício pelo nome" autocomplete="off"></label>
        <div class="chips" id="troca-res">${resultadosTroca(e, lista, buscaTxt)}</div></div>` : '';
    const linhas = sets.map((s, i) => {
      const ls = last && last.sets[i];
      const rot = `${esc(e.nome)}, série ${i + 1}`;
      const ok = s.reps !== '';
      const anima = recemMarcado === e.id + ':' + i ? 'pop' : '';
      const chk = `<button type="button" class="chk ${anima}" data-ok="${e.id}" data-i="${i}" aria-pressed="${ok}" aria-label="${ok ? `Série ${i + 1} feita` : (ls ? `Repetir ${serieTxt(e.id, ls)}` : `Marcar série ${i + 1}`)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>`;
      if(cardio) return `<div class="set ${ok ? 'ok' : ''}" data-row="${e.id}:${i}"><span class="n">${String(i + 1).padStart(2, '0')}</span>
        <label class="field"><input inputmode="decimal" aria-label="${esc(e.nome)}, tempo em minutos" data-ex="${e.id}" data-i="${i}" data-f="reps" value="${esc(s.reps)}" placeholder="${ls ? esc(ls.reps) : e.reps[0] + '–' + e.reps[1]}"><small>min</small></label>
        <label class="field"><input inputmode="decimal" aria-label="${esc(e.nome)}, distância em km (opcional)" data-ex="${e.id}" data-i="${i}" data-f="kg" value="${esc(s.kg)}" placeholder="${ls && ls.kg ? kgTxt(ls.kg) : 'opc.'}"><small>km</small></label>
        ${chk}</div>`;
      return `<div class="set ${ok ? 'ok' : ''}" data-row="${e.id}:${i}"><span class="n">${String(i + 1).padStart(2, '0')}</span>
        <label class="field"><input inputmode="decimal" aria-label="${rot}, carga" data-ex="${e.id}" data-i="${i}" data-f="kg" value="${esc(s.kg)}" placeholder="${ls && ls.kg ? kgTxt(ls.kg) : '—'}"><small>kg</small></label>
        <label class="field"><input inputmode="numeric" aria-label="${rot}, repetições" data-ex="${e.id}" data-i="${i}" data-f="reps" value="${esc(s.reps)}" placeholder="${ls ? esc(ls.reps) : e.reps[0] + '–' + e.reps[1]}"><small>reps</small></label>
        ${chk}
      </div>`;
    }).join('');
    return `<section class="card">
      <div class="ex-head"><div class="nome-i"><h2>${esc(e.nome)}</h2>${FICHAS[e.id] ? `<button type="button" class="info" data-ficha="${e.id}" aria-label="Ver ficha de ${esc(e.nome)}"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="8.6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="6.2" r="1.2" fill="currentColor"/><path d="M10 9.2v5.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>` : ''}</div><span class="ex-meta">${feitas}/${e.series} · ${cardio ? `${e.reps[0]}–${e.reps[1]} min` : `${e.base}${e.extra ? '+' + e.extra : ''} × ${e.reps[0]}–${e.reps[1]}`}</span></div>
      <div class="ex-sub"><p class="ultima">${ult}${e.obs ? ' · ' + esc(e.obs) : ''}</p>
        ${e.avulso ? `<button type="button" class="trocar" data-tirar="${e.orig}" aria-label="Tirar ${esc(e.nome)} do treino de hoje">Tirar</button>` : `<button type="button" class="trocar" data-trocar="${e.orig}" aria-expanded="${trocando === e.orig}">${trocando === e.orig ? 'Fechar' : (e.trocado ? 'Trocado' : 'Trocar')}</button>`}</div>
      ${e.avulso ? '' : ''}
      ${e.trocado ? `<p class="troca-info">Trocado só hoje · no plano: ${esc(nomeEx(e.orig))} · <button type="button" class="lnk lnk-mini" data-fixar="${e.orig}">Salvar no plano</button></p>` : ''}
      ${hint}${painel}
      <div class="sets">${linhas}</div>
      <div class="ex-acoes">${e.extra ? `<button type="button" class="serie-btn" data-menos="${e.orig}" aria-label="Remover série extra de ${esc(e.nome)}">−</button>` : ''}<button type="button" class="serie-btn" data-mais="${e.orig}" aria-label="Adicionar uma série hoje em ${esc(e.nome)}">+</button></div></section>`;
  }).join('');
  recemFechado = null; recemMarcado = null;
  const rt = dataRetro();
  return `<div class="sec"><span>Exercícios</span><span>${lista.length} · ${lista.filter(e => !ehCardio(e.id)).reduce((a, e) => a + e.series, 0)} séries · 1–2 da falha</span></div>
    ${db.sessoes.filter(s => s.tipo !== 'corrida').length < 6 ? '<p class="dica">Toque no ✓ para repetir a última série. Digite só quando mudar.</p>' : ''}
    <div class="lista-ex">${cards}</div>
    ${addHoje ? `<section class="card add-painel"><div class="troca" style="margin-top:0"><p class="troca-t">Adicionar exercício</p>
        <label class="busca">${ICON_LUPA}<input type="search" placeholder="Buscar pelo nome" data-busca="hoje" value="${esc(buscaTxt)}" aria-label="Buscar exercício para adicionar" autocomplete="off"></label>
        <div class="chips" id="hoje-res">${resultadosHoje(t, buscaTxt)}</div></div>
        <div class="add-rodape">${t === LIVRE ? '<span></span>' : `<button type="button" class="chip chip-mini ${addPlano ? 'on' : ''}" aria-pressed="${addPlano}" data-acao="add-plano">${addPlano ? '✓ ' : ''}Salvar no plano</button>`}
          <button type="button" class="lnk lnk-mini" data-acao="add-hoje">Fechar</button></div></section>`
      : `<button type="button" class="add-ex-btn" data-acao="add-hoje" aria-label="Adicionar exercício ao treino">+</button>`}
    <div class="barra-fixa">${barraProgresso(t)}<button type="button" class="btn-fixo" data-acao="concluir" data-t="${t}">Concluir</button></div>`;
}
function barraProgresso(t){
  const rd = rascunho(t);
  const lista = exerciciosDoDia(t);
  const ok = lista.filter(e => completo(setsDe(rd, e))).length;
  return `<div class="bf-info" id="bf-info"><p>${ok} de ${lista.length} exercícios</p>
    <div class="bf-segs" style="grid-template-columns:repeat(${lista.length},minmax(0,1fr))">${lista.map(e => `<i class="${completo(setsDe(rd, e)) ? 'on' : ''}"></i>`).join('')}</div></div>`;
}
function atualizarBarra(t){
  const el = $('#bf-info'); if(!el) return;
  const tmp = document.createElement('div'); tmp.innerHTML = barraProgresso(t);
  el.replaceWith(tmp.firstElementChild);
}

/* ---------- tela acesa durante o treino ---------- */
let wakeLock = null;
async function gerirTela(){
  const quer = aba === 'hoje' && !!tipoAtual() && !document.hidden;
  try{
    if(quer && !wakeLock && 'wakeLock' in navigator){
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if(!quer && wakeLock){
      const w = wakeLock; wakeLock = null; await w.release();
    }
  }catch(e){ wakeLock = null; }
}

function telaCorrida(){
  const rd = db.rascunhos.corrida || (db.rascunhos.corrida = { km: '', min: '', sens: '' });
  const p = pace(num(rd.km), num(rd.min));
  const sens = ['Leve', 'Moderada', 'Puxada'].map(s => `<button type="button" class="chip ${rd.sens === s ? 'on' : ''}" aria-pressed="${rd.sens === s}" data-sens="${s}">${s}</button>`).join('');
  const rt = dataRetro();
  return `<div class="sec"><span>Registro</span></div>
    <section class="card">
      <div class="grid2">
        <div><label class="lb" for="run-km">Distância</label><span class="field"><input id="run-km" inputmode="decimal" data-run="km" value="${esc(rd.km)}" placeholder="0"><small>km</small></span></div>
        <div><label class="lb" for="run-min">Tempo</label><span class="field"><input id="run-min" inputmode="decimal" data-run="min" value="${esc(rd.min)}" placeholder="0"><small>min</small></span></div>
      </div>
      <p class="pace" id="pace">Pace <b>${p ? p + ' /km' : '—'}</b></p>
      <p class="lb" style="margin-top:16px">Esforço</p><div class="chips">${sens}</div>
    </section>
    <button type="button" class="btn" data-acao="concluir-corrida">Salvar corrida</button>`;
}

/* =========================================================
   SEMANA / MÊS
   ========================================================= */



/* =========================================================
   HISTÓRICO + DASHBOARD
   ========================================================= */
function graficoLinha(pts){
  const W = 600, H = 240, L = 46, R = 18, T = 34, B = 34;
  const vs = pts.map(p => p.v);
  let mn = Math.min(...vs), mx = Math.max(...vs);
  if(mn === mx){ mn -= 5; mx += 5; }
  const pad = (mx - mn) * .15; mn = Math.max(0, mn - pad); mx += pad;
  const x = i => L + (pts.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (pts.length - 1));
  const y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
  let g = '';
  for(let k = 0; k <= 3; k++){
    const v = mn + (mx - mn) * k / 3, yy = y(v);
    g += `<line class="grade" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text x="${L - 8}" y="${yy + 4}" text-anchor="end">${Math.round(v)}</text>`;
  }
  const linha = pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
  const ptsSvg = pts.map((p, i) => `<circle class="pt" cx="${x(i)}" cy="${y(p.v)}" r="5"><title>${fmtData(p.d)}: ${fmtNum(p.v)} kg</title></circle>`).join('');
  const ult = pts[pts.length - 1];
  const lab = `<text class="val" x="${x(pts.length - 1)}" y="${y(ult.v) - 16}" text-anchor="end">${fmtNum(ult.v)} kg</text>`;
  const xs = `<text x="${L}" y="${H - 8}">${fmtData(pts[0].d)}</text><text x="${W - R}" y="${H - 8}" text-anchor="end">${fmtData(ult.d)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução por treino, de ${fmtNum(pts[0].v)} a ${fmtNum(ult.v)} kg">${g}<polyline class="linha" points="${linha}"/>${ptsSvg}${lab}${xs}</svg>`;
}

/* ---------- força estimada (Epley) e carga máxima ---------- */
let dashModo = 'forca';
const forcaEst = (kg, r) => kg * (1 + r / 30);

/* ---------- séries por músculo ---------- */
let volModo = 'semana';

/* ---------- backup: no celular abre o menu de compartilhar (Drive, e-mail…), no PC baixa o arquivo ---------- */
async function exportarBackup(){
  const nome = `treinohoje-backup-${diaISO()}.json`;
  const conteudo = JSON.stringify({ sessoes: db.sessoes, planos: db.planos, planoAtivo: db.planoAtivo, metas: db.metas }, null, 2);
  const marcar = msg => { db.ultimoBackup = new Date().toISOString(); db.backupAdiadoAte = null; save(); render(); toast(msg); };
  let arquivo = null;
  try{ arquivo = new File([conteudo], nome, { type: 'application/json' }); }catch(e){}
  if(arquivo && matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [arquivo] })){
    try{
      await navigator.share({ files: [arquivo], title: 'Backup TreinoHoje' });
      marcar('Backup enviado');
      return;
    }catch(e){
      if(e && e.name === 'AbortError') return;      // cancelou no menu: não conta como backup
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }));
  a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  marcar('Backup salvo');
}

/* ---------- exportar para análise (texto para mandar a uma IA) ---------- */
let analiseAberta = false;
function blocoAnalise(){
  const ops = [['semana', 'Esta semana'], ['semana-1', 'Semana passada'], ['mes', 'Este mês'], ['mes-1', 'Mês passado']];
  return `<div class="card"><div class="st-linha"><div><p class="m-nome">Análise com IA</p>
      <p class="cs">Gera um resumo em texto do período: previsto × feito, cargas e corrida. Mande para a IA que você usa analisar.</p></div>
      <button type="button" class="mini-btn" data-acao="analise" aria-expanded="${analiseAberta}">${analiseAberta ? 'Fechar' : 'Exportar'}</button></div>
    ${analiseAberta ? `<div class="chips" style="margin-top:12px">${ops.map(([k, n]) => `<button type="button" class="chip" data-analise="${k}">${n}</button>`).join('')}</div>` : ''}</div>`;
}
function periodoAnalise(k){
  const hoje = new Date(); let a, b;
  if(k.startsWith('semana')){ a = segunda(hoje); if(k === 'semana-1') a.setDate(a.getDate() - 7); b = new Date(a); b.setDate(b.getDate() + 7); }
  else { a = new Date(hoje.getFullYear(), hoje.getMonth() - (k === 'mes-1' ? 1 : 0), 1); b = new Date(a.getFullYear(), a.getMonth() + 1, 1); }
  return [a, b];
}
const rm1 = sets => Math.max(0, ...sets.map(z => (num(z.kg) || 0) * (1 + (num(z.reps) || 0) / 30)));
function textoAnalise(k){
  const [a, b] = periodoAnalise(k);
  const fim = new Date(b); fim.setDate(fim.getDate() - 1);
  const dt = d => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const ss = db.sessoes.filter(s => { const d = new Date(s.data); return d >= a && d < b; });
  const gym = ss.filter(s => s.tipo !== 'corrida'), runs = ss.filter(s => s.tipo === 'corrida');
  const semanas = Math.max(1, Math.round((b - a) / (7 * 864e5)));
  const L = [];
  L.push(`# TreinoHoje · ${dt(a)} a ${dt(fim)}/${fim.getFullYear()}`, '');
  L.push('Analise meus treinos deste período como um treinador baseado em evidências: frequência e consistência, treinos incompletos (previsto × feito), progressão de carga, volume por músculo e o que ajustar nas próximas semanas. Seja direto e crítico.', '');
  const p = plano();
  L.push('## Contexto', `- Plano ativo: ${p.nome} (rotação ${p.rotacao.join(' → ')})`);
  p.rotacao.forEach(t => L.push(`  - Treino ${t} · ${p.treinos[t].foco}: ` + p.treinos[t].ex.map(e => `${e.nome} ${e.series}×${e.reps[0]}–${e.reps[1]}${ehCardio(e.id) ? ' min' : ''}`).join('; ')));
  L.push('- Método: séries de trabalho a 1–2 repetições da falha, progressão dupla (completa o topo da faixa em todas as séries → sobe a carga).');
  const m = db.metas, mt = [];
  if(m.academia) mt.push(`${m.academia}× academia/semana`); if(m.corrida) mt.push(`${m.corrida}× corrida/semana`); if(m.kmMes) mt.push(`${m.kmMes} km/mês`);
  (m.cargas || []).forEach(c => mt.push(`${c.nome}: ${fmtNum(c.kg)} kg${c.prazo ? ' até ' + c.prazo.split('-').reverse().join('/') : ''}`));
  L.push(`- Metas: ${mt.length ? mt.join(' · ') : 'nenhuma definida'}`, '');
  // resumo
  let feitas = 0, previstas = 0, comPrev = 0;
  gym.forEach(s => { if(s.previsto){ comPrev++; previstas += Object.values(s.previsto).reduce((x, q) => x + q.series, 0); feitas += Object.values(s.ex || {}).reduce((x, l) => x + l.length, 0); } });
  const km = runs.reduce((x, s) => x + (num(s.corrida?.km) || 0), 0);
  L.push('## Resumo', `- Academia: ${gym.length} ${plural(gym.length, 'treino', 'treinos')}${m.academia ? ` (meta: ${m.academia * semanas} no período)` : ''}`);
  L.push(`- Corrida: ${runs.length}${km ? ` · ${fmtNum(km)} km` : ''}${m.corrida ? ` (meta: ${m.corrida * semanas})` : ''}`);
  if(comPrev) L.push(`- Séries feitas × previstas: ${feitas}/${previstas} (${Math.round(feitas / previstas * 100)}%)${comPrev < gym.length ? ` · em ${comPrev} de ${gym.length} treinos; os outros são de antes do app guardar o previsto` : ''}`);
  else if(gym.length) L.push('- Previsto × feito: estes treinos são de antes do app guardar o previsto; compare com o plano acima.');
  // volume por músculo
  const vol = {};
  gym.forEach(s => Object.entries(s.ex || {}).forEach(([id, sets]) => {
    if(ehCardio(id)) return;
    const f = FICHAS[id];
    if(f){ f.p.forEach(g => vol[g] = (vol[g] || 0) + sets.length); f.s.forEach(g => vol[g] = (vol[g] || 0) + sets.length / 2); }
    else { const g = BIB_ID[id]?.g; if(g) vol[g] = (vol[g] || 0) + sets.length; }
  }));
  const vl = Object.entries(vol).sort((x, y) => y[1] - x[1]).map(([g, n]) => `${GRUPOS[g] || g} ${fmtNum(n / semanas)}`);
  if(vl.length) L.push(`- Séries por músculo por semana (secundários contam ½): ${vl.join(' · ')}`);
  L.push('');
  // treinos
  L.push('## Treinos');
  if(!ss.length) L.push('Nenhum registro no período.');
  ss.forEach(s => {
    const d = new Date(s.data); const dia = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
    if(s.tipo === 'corrida'){
      const c = s.corrida || {}; const pc = pace(num(c.km), num(c.min));
      L.push('', `### ${dia} · Corrida`, `- ${c.km ? fmtNum(num(c.km)) + ' km' : '—'}${c.min ? ' · ' + fmtNum(num(c.min)) + ' min' : ''}${pc ? ' · pace ' + pc + '/km' : ''}${c.sens ? ' · esforço: ' + c.sens.toLowerCase() : ''}`);
      return;
    }
    const ts = tituloSessao(s); const ex = s.ex || {};
    const nS = Object.values(ex).reduce((x, l) => x + l.length, 0);
    const prevS = s.previsto ? Object.values(s.previsto).reduce((x, q) => x + q.series, 0) : 0;
    L.push('', `### ${dia} · ${ts.nome} · ${ts.foco} — ${prevS ? `${nS}/${prevS}` : nS} séries${s.auto ? ' (salvo sozinho: não tocou em Concluir)' : ''}`);
    const ids = s.previsto ? Object.keys(s.previsto).concat(Object.keys(ex).filter(id => !s.previsto[id])) : Object.keys(ex);
    ids.forEach(id => {
      const sets = ex[id] || []; const pv = s.previsto && s.previsto[id];
      const tag = [pv && pv.soHoje ? 'só nesse dia' : '', pv && pv.trocadoDe ? 'no lugar de ' + nomeEx(pv.trocadoDe) : ''].filter(Boolean).join(', ');
      if(!sets.length){ L.push(`- ${nomeEx(id)}: NÃO FEITO (previsto ${pv ? pv.series : '?'} séries)`); return; }
      const ant = (() => { for(let i = db.sessoes.indexOf(s) - 1; i >= 0; i--){ const l = db.sessoes[i].ex && db.sessoes[i].ex[id]; if(l && l.length) return l; } return null; })();
      L.push(`- ${nomeEx(id)}${tag ? ` (${tag})` : ''}: ${sets.map(z => serieTxt(id, z)).join(', ')}${pv ? ` · ${sets.length}/${pv.series} séries` : ''}${ant ? ` · anterior: ${ant.map(z => serieTxt(id, z)).join(', ')}` : ' · primeira vez'}`);
    });
  });
  // progressão
  const prog = [];
  const exPer = new Set(gym.flatMap(s => Object.keys(s.ex || {})).filter(id => !ehCardio(id)));
  exPer.forEach(id => {
    const depois = Math.max(0, ...gym.filter(s => s.ex[id]).map(s => rm1(s.ex[id])));
    const antes = Math.max(0, ...db.sessoes.filter(s => new Date(s.data) < a && s.ex && s.ex[id]).map(s => rm1(s.ex[id])));
    if(depois && antes) prog.push(`- ${nomeEx(id)}: ${fmtNum(antes)} → ${fmtNum(depois)} kg (${depois >= antes ? '+' : ''}${fmtNum(depois - antes)})`);
  });
  if(prog.length) L.push('', '## Força estimada (1RM pela melhor série: antes do período → no período)', ...prog);
  return L.join('\n').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}
async function exportarAnalise(k){
  const txt = textoAnalise(k);
  const nome = `treinohoje-analise-${k}-${diaISO()}.md`;
  if(navigator.share && matchMedia('(pointer: coarse)').matches){
    try{ await navigator.share({ title: 'Análise TreinoHoje', text: txt }); return; }
    catch(e){ if(e && e.name === 'AbortError') return; }
  }
  try{ await navigator.clipboard.writeText(txt); toast('Texto copiado: cole na sua IA'); }
  catch(e){
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/markdown' })); a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Arquivo salvo');
  }
}

/* ---------- editar um registro do histórico ---------- */
let edReg = null;
function abrirEdicao(s){
  edReg = { id: s.id, dia: diaISO(new Date(s.data)) };
  if(s.tipo === 'corrida') edReg.corrida = { km: s.corrida?.km || '', min: s.corrida?.min || '', sens: s.corrida?.sens || '' };
  else edReg.ex = clone(s.ex || {});
}
function formRegistro(s){
  const campoData = `<label class="lb" for="er-dia">Data</label><input class="inp" type="date" id="er-dia" data-er="dia" value="${esc(edReg.dia)}" max="${diaISO()}">`;
  let campos;
  if(s.tipo === 'corrida'){
    const c = edReg.corrida;
    campos = `<div class="grid2" style="margin-top:12px">
        <div><label class="lb" for="er-km">Distância</label><span class="field"><input id="er-km" inputmode="decimal" data-er="km" value="${esc(c.km)}"><small>km</small></span></div>
        <div><label class="lb" for="er-min">Tempo</label><span class="field"><input id="er-min" inputmode="decimal" data-er="min" value="${esc(c.min)}"><small>min</small></span></div></div>
      <p class="lb" style="margin-top:12px">Esforço</p><div class="chips">${['Leve', 'Moderada', 'Puxada'].map(x => `<button type="button" class="chip ${c.sens === x ? 'on' : ''}" aria-pressed="${c.sens === x}" data-ersens="${x}">${x}</button>`).join('')}</div>`;
  } else {
    campos = Object.entries(edReg.ex).map(([id, sets]) => `<div class="er-ex"><p class="m-nome">${esc(nomeEx(id))}</p>
      ${sets.map((z, i) => `<div class="er-linha"><span class="n">${pad2(i + 1)}</span>
        <label class="field"><input inputmode="decimal" aria-label="${esc(nomeEx(id))}, série ${i + 1}, carga" data-er="kg" data-ex="${id}" data-i="${i}" value="${esc(String(z.kg ?? '').replace('.', ','))}"><small>${ehCardio(id) ? 'km' : 'kg'}</small></label>
        <label class="field"><input inputmode="numeric" aria-label="${esc(nomeEx(id))}, série ${i + 1}, repetições" data-er="reps" data-ex="${id}" data-i="${i}" value="${esc(z.reps)}"><small>${ehCardio(id) ? 'min' : 'reps'}</small></label></div>`).join('')}
      <div class="ex-acoes"><button type="button" class="serie-btn" data-erserie="${id}" aria-label="Adicionar série em ${esc(nomeEx(id))}">+</button></div></div>`).join('');
    campos += `<p class="cs" style="margin-top:8px">Para tirar uma série, apague as repetições dela.</p>`;
  }
  return campoData + campos + `<div class="acoes" style="align-items:center;gap:16px;margin-top:14px">
    <button type="button" class="mini-btn" data-acao="er-salvar">Salvar</button><button type="button" class="lnk" data-acao="er-cancelar">Cancelar</button></div>`;
}
function salvarRegistro(){
  const s = db.sessoes.find(x => x.id === edReg.id); if(!s) { edReg = null; render(); return; }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(edReg.dia) || edReg.dia > diaISO()){ toast('Data inválida'); return; }
  const antiga = new Date(s.data), nova = dataDeISO(edReg.dia);
  nova.setHours(antiga.getHours(), antiga.getMinutes(), 0, 0);
  if(s.tipo === 'corrida'){
    if(!num(edReg.corrida.km)){ toast('Informe a distância'); return; }
    s.corrida = { ...edReg.corrida };
  } else {
    const ex = {};
    for(const [id, sets] of Object.entries(edReg.ex)){
      const ok = sets.filter(z => String(z.reps).trim() !== '').map(z => ({ kg: String(z.kg ?? '').trim(), reps: String(z.reps).trim() }));
      if(ok.length) ex[id] = ok;
    }
    if(!Object.keys(ex).length){ toast('Sem séries. Para apagar o treino, use Excluir'); return; }
    s.ex = ex;
  }
  s.data = nova.toISOString();
  ordenarSessoes(); edReg = null; save(); render(); toast('Registro atualizado');
}

/* ---------- histórico: resumo (destaques, músculos, consistência) + exercícios com detalhe ---------- */
let histPer = 'p8', histEx = null, histModo = 'forca';
const PERIODOS = { p4: ['4 semanas', 28], p8: ['8 semanas', 56], p3m: ['3 meses', 91], tudo: ['Tudo', Infinity] };
const DIA = 864e5;
function pontosEx(id, modo, desde){
  return db.sessoes.filter(s => s.ex && s.ex[id] && (!desde || new Date(s.data) >= desde)).map(s => {
    let v = 0;
    for(const z of s.ex[id]){
      const kg = num(z.kg) || 0, r = num(z.reps) || 0;
      if(modo === 'volume') v += kg * r;
      else if(kg) v = Math.max(v, modo === 'forca' ? forcaEst(kg, r) : kg);
    }
    return { d: s.data, v, sets: s.ex[id] };
  }).filter(p => p.v > 0);
}
function statusEx(id){
  const pts = pontosEx(id, 'forca'); const agora = Date.now();
  if(pts.length < 2 || agora - new Date(pts[0].d) < 21 * DIA) return { k: 'novo', t: 'poucos dados', o: 4 };
  const corte = agora - 21 * DIA;
  const rec = pts.filter(p => new Date(p.d) >= corte), ant = pts.filter(p => new Date(p.d) < corte);
  if(!rec.length) return { k: 'pausa', t: 'sem treinar há 3+ sem.', o: 3 };
  const bR = Math.max(...rec.map(p => p.v)), bA = Math.max(...ant.map(p => p.v));
  if(bR > bA * 1.01) return { k: 'sobe', t: '↑ subindo', o: 2 };
  if(bR < bA * 0.97) return { k: 'cai', t: '↓ caiu', o: 0 };
  let max = 0, dRec = pts[0].d; pts.forEach(p => { if(p.v > max){ max = p.v; dRec = p.d; } });
  const sem = Math.max(3, Math.floor((agora - new Date(dRec)) / (7 * DIA)));
  return { k: 'parado', t: `→ parado há ${sem} sem.`, o: 1, sem };
}
function sparkSvg(vs, k){
  if(vs.length < 2) return '<span class="hp-sp-vazio">—</span>';
  const W = 110, H = 30, mn = Math.min(...vs), mx = Math.max(...vs), rg = (mx - mn) || 1;
  const p = vs.map((v, i) => [W * i / (vs.length - 1), H - 4 - (H - 8) * (v - mn) / rg]);
  return `<svg class="hp-sp ${k}" viewBox="-4 0 ${W + 8} ${H}" aria-hidden="true"><polyline points="${p.map(q => q.map(n => n.toFixed(1)).join(',')).join(' ')}"/><circle cx="${p[p.length - 1][0].toFixed(1)}" cy="${p[p.length - 1][1].toFixed(1)}" r="3"/></svg>`;
}
const melhorTxt = sets => { let b = null; sets.forEach(z => { const kg = num(z.kg) || 0, r = num(z.reps) || 0; if(kg && (!b || forcaEst(kg, r) > forcaEst(b.kg, b.r))) b = { kg, r }; }); return b ? `${fmtNum(b.kg)} kg × ${b.r}` : '—'; };
function letraDe(id){ const p = plano(); for(const t of p.rotacao) if(p.treinos[t].ex.some(e => e.id === id)) return t; return null; }
function faixaDe(id){ for(const p of Object.values(db.planos)) for(const t of Object.values(p.treinos)){ const e = t.ex.find(x => x.id === id); if(e) return e.reps; } return BIB_ID[id] ? BIB_ID[id].r : null; }
function proximoPasso(id, sets){
  const fx = faixaDe(id); if(!fx || !sets || !sets.length) return '';
  const falta = sets.reduce((a, z) => a + Math.max(0, fx[1] - (num(z.reps) || 0)), 0);
  if(!falta) return `<b class="ok">Pode subir a carga</b> na próxima: bateu ${fx[1]} reps em todas as séries.`;
  return `Faltam <b>${falta} ${plural(falta, 'rep', 'reps')}</b> para bater ${fx[1]} em todas as séries e subir a carga.`;
}
function painelHist(soDet){
  const [nomeP, dias] = PERIODOS[histPer];
  const agora = new Date(), desde = dias === Infinity ? null : new Date(agora - dias * DIA);
  const noPer = db.sessoes.filter(s => !desde || new Date(s.data) >= desde);
  const primeira = db.sessoes.length ? new Date(db.sessoes[0].data) : agora;
  const semanas = Math.max(1, ((agora - (desde && desde > primeira ? desde : primeira)) / DIA) / 7);
  const filtros = `<div class="hp-per" role="group" aria-label="Período">${Object.entries(PERIODOS).map(([k, [n]]) => `<button type="button" data-hper="${k}" class="${k === histPer ? 'on' : ''}" aria-pressed="${k === histPer}">${n}</button>`).join('')}</div>`;
  /* exercícios com força no período */
  const ids = [...new Set(noPer.flatMap(s => Object.keys(s.ex || {})))].filter(id => !ehCardio(id) && pontosEx(id, 'forca', desde).length);
  const info = ids.map(id => { const pts = pontosEx(id, 'forca', desde); return { id, pts, st: statusEx(id), d: pts.length >= 2 ? pts[pts.length - 1].v - pts[0].v : null }; });
  /* destaques */
  const dest = [];
  const evol = info.filter(x => x.d > 0).sort((a, b) => b.d - a.d)[0];
  if(evol) dest.push(['ok', 'Maior evolução', `${esc(nomeEx(evol.id))} +${fmtNum(evol.d)} kg`, `força estimada · ${nomeP.toLowerCase()}`, evol.id]);
  const par = info.filter(x => x.st.k === 'parado' || x.st.k === 'cai').sort((a, b) => (b.st.sem || 9) - (a.st.sem || 9))[0];
  if(par){ const u = par.pts[par.pts.length - 1]; dest.push(['aviso', par.st.k === 'cai' ? 'Caiu nas últimas semanas' : `Parado há ${par.st.sem} semanas`, `${esc(nomeEx(par.id))} · ${melhorTxt(u.sets)}`, 'tente subir a carga, mudar a faixa de reps ou trocar a variação', par.id]); }
  let rec = null;
  ids.forEach(id => { const pts = pontosEx(id, 'forca'); for(let i = pts.length - 1; i > 0; i--){ if(agora - new Date(pts[i].d) > 7 * DIA) break; const antes = Math.max(...pts.slice(0, i).map(p => p.v)); if(pts[i].v > antes && (!rec || pts[i].v / antes > rec.g)) rec = { id, g: pts[i].v / antes, sets: pts[i].sets }; } });
  if(rec) dest.push(['ok', 'Recorde da semana', `${esc(nomeEx(rec.id))} · ${melhorTxt(rec.sets)}`, 'melhor série desde que começou', rec.id]);
  const evoHtml = evol ? (() => { const vs = evol.pts.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs);
      const xy = vs.map((v, i) => [vs.length > 1 ? i / (vs.length - 1) * 300 : 300, 52 - (mx > mn ? (v - mn) / (mx - mn) * 46 : 23)]);
      return `<button type="button" class="hp-evo" data-hex="${evol.id}" style="${estiloTom('A')}">
        ${temFoto(evol.id) ? `<div class="hm-fig hm-foto" aria-hidden="true">${fotoEx(evol.id)}</div>` : FICHAS[evol.id] ? `<div class="hm-fig" aria-hidden="true">${desenhoPose(evol.id, 'B')}</div>` : ''}
        <span class="hp-evo-rot">Maior evolução · ${nomeP.toLowerCase()}</span><span class="hp-evo-nome">${esc(nomeEx(evol.id))}</span>
        <span class="hp-evo-n">+${fmtNum(evol.d)}<small> kg</small></span>
        <svg viewBox="-6 -6 312 64" preserveAspectRatio="none" aria-hidden="true"><polyline points="${xy.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}"/><circle cx="${xy[xy.length - 1][0]}" cy="${xy[xy.length - 1][1].toFixed(1)}" r="5"/></svg>
        <span class="hp-evo-sub">força estimada da melhor série</span></button>`; })() : '';
  const resto = dest.filter(x => x[1] !== 'Maior evolução');
  const destHtml = dest.length ? evoHtml + (resto.length ? `<div class="hp-dest">${resto.map(([c, t, x, s, id]) => `<button type="button" class="card hp-d ${c}" data-hex="${id}"><span class="rot">${t}</span><b>${x}</b><span class="cs">${s}</span></button>`).join('')}</div>` : '')
    : `<div class="card hp-poucos"><p class="cs">Os destaques (maior evolução, o que está parado e os recordes) aparecem com algumas semanas de registros.</p></div>`;
  /* volume por músculo */
  const vol = {};
  noPer.forEach(s => Object.entries(s.ex || {}).forEach(([id, sets]) => {
    if(ehCardio(id)) return; const f = FICHAS[id], n = sets.length;
    if(f){ f.p.forEach(g => vol[g] = (vol[g] || 0) + n); f.s.forEach(g => vol[g] = (vol[g] || 0) + n / 2); }
    else if(BIB_ID[id]) vol[BIB_ID[id].g] = (vol[BIB_ID[id].g] || 0) + n;
  }));
  const vl = Object.entries(vol).map(([g, n]) => [g, n / semanas]).sort((a, b) => b[1] - a[1]);
  const volHtml = vl.length ? vl.map(([g, n]) => { const ok = n >= 10 && n <= 20; return `<div class="hp-vl"><span>${GRUPOS[g] || g}</span><div class="hp-bar"><i class="faixa"></i><i class="v ${ok ? 'ok' : 'aviso'}" style="width:${Math.min(100, n / 22 * 100).toFixed(0)}%"></i></div><b class="${ok ? 'ok' : 'aviso'}">${fmtNum(Math.round(n * 10) / 10)}</b></div>`; }).join('') + `<p class="cs hp-nota">Séries por semana · a faixa tracejada é 10–20, o que a ciência indica para crescer (secundários contam ½)</p>`
    : '<p class="cs">Registre treinos de musculação para ver o volume por músculo.</p>';
  /* semana a semana (o que era a aba Semana) */
  const gym = noPer.filter(s => s.tipo !== 'corrida'), km = noPer.filter(s => s.tipo === 'corrida').reduce((a, s) => a + (num(s.corrida?.km) || 0), 0);
  let feitas = 0, prev = 0; gym.forEach(s => { if(s.previsto){ prev += Object.values(s.previsto).reduce((a, p) => a + p.series, 0); feitas += Object.values(s.ex || {}).reduce((a, l) => a + l.length, 0); } });
  const iniSem = segunda(agora); let semLinhas = '';
  for(let w = 0; w < 6; w++){
    const a = new Date(iniSem); a.setDate(a.getDate() - 7 * w); const b = new Date(a); b.setDate(b.getDate() + 7);
    const ss = db.sessoes.filter(s => { const d = new Date(s.data); return d >= a && d < b; });
    const g = ss.filter(s => s.tipo !== 'corrida').length, k = ss.filter(s => s.tipo === 'corrida').reduce((x, s) => x + (num(s.corrida?.km) || 0), 0);
    const meta = db.metas.academia ? metaAcad(a) : 0, n = Math.max(meta || 3, g);
    semLinhas += `<div class="hs-l${w ? '' : ' atual'}"><span>${fmtData(a)}</span><span class="hm-seg g" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < g ? 'on' : ''}"></i>`).join('')}</span>
      <b>${meta ? g + '/' + meta : g}</b><span class="hs-km${k ? ' c' : ''}">${k ? fmtNum(k) + ' km' : '—'}</span></div>`;
  }
  const semHtml = `<div class="hs-cab"><span>semana</span><span>academia</span><span></span><span>corrida</span></div>${semLinhas}`;
  const nums = [];
  if(temMetaSemanal()){ const dc = diasConstancia(); nums.push([dc, plural(dc, 'dia de constância', 'dias de constância')]); }
  nums.push([fmtNum(Math.round(gym.length / semanas * 10) / 10), 'treinos/semana']);
  if(db.metas.kmMes){ const ref = new Date(agora.getFullYear(), agora.getMonth(), 1);
    const kmM = db.sessoes.filter(s => s.tipo === 'corrida' && new Date(s.data) >= ref).reduce((a, s) => a + (num(s.corrida?.km) || 0), 0);
    nums.push([`${fmtNum(kmM)}<small>/${db.metas.kmMes} km</small>`, 'corrida no mês']); }
  else if(km) nums.push([fmtNum(km) + '<small> km</small>', 'de corrida']);
  if(nums.length < 3 && prev) nums.push([Math.round(feitas / prev * 100) + '%', 'séries feitas']);
  const numsHtml = `<div class="hs-nums n${nums.length}">${nums.map(([n, t]) => `<div class="card"><b>${n}</b><span>${t}</span></div>`).join('')}</div>`;
  /* metas de carga */
  const cargasHtml = db.metas.cargas.map(cg => {
    const atual = melhorCarga(cg.exId), span = cg.kg - cg.inicio;
    const pct = span <= 0 ? (atual >= cg.kg ? 100 : 0) : Math.max(0, Math.min(100, (atual - cg.inicio) / span * 100));
    const falta = Math.max(0, cg.kg - atual), prazo = cg.prazo ? 'até ' + cg.prazo.split('-').reverse().slice(0, 2).join('/') : 'sem prazo';
    return `<section class="card"><div class="card-head"><span class="t">Meta de carga</span><span class="t">${prazo}</span></div>
      <div class="m-top"><span class="m-nome">${esc(cg.nome)}</span><span class="m-kg">${fmtNum(atual)} <span>→ ${fmtNum(cg.kg)} kg</span></span></div>
      <div class="prog"><i style="width:${pct}%"></i></div>
      <p class="m-frase">${falta ? `${cg.inicio ? `Partiu de ${fmtNum(cg.inicio)} kg · ` : ''}faltam ${fmtNum(falta)} kg` : 'Meta batida.'}</p></section>`; }).join('');
  /* lista + detalhe */
  info.sort((a, b) => a.st.o - b.st.o || nomeEx(a.id).localeCompare(nomeEx(b.id)));
  const sel = info.find(x => x.id === histEx) || (soDet ? null : info[0]);
  const LIM = 6, corta = telaEstreita() && !histTodos && info.length > LIM + 1;
  const lista = (corta ? info.slice(0, LIM) : info).map(x => { const t = letraDe(x.id), g = BIB_ID[x.id] ? GRUPOS[BIB_ID[x.id].g] : '';
    return `<button type="button" class="hp-ex ${sel && x.id === sel.id ? 'on' : ''}" data-hex="${x.id}" aria-pressed="${sel && x.id === sel.id}"${t ? ` style="--tc:${tomDe(t)[0]}"` : ''}>
      <span class="hp-ex-n"><b>${esc(nomeEx(x.id))}</b><small>${t ? 'Treino ' + t + ' · ' : ''}${g}</small></span>
      ${sparkSvg(x.pts.slice(-12).map(p => p.v), x.st.k)}
      <span class="hp-ex-v"><b>${fmtNum(x.pts[x.pts.length - 1].v)} kg</b><small class="${x.st.k}">${x.d == null ? x.st.t : (x.d >= 0 ? '+' : '') + fmtNum(x.d) + ' kg'}</small></span></button>`; }).join('');
  let det = '';
  if(sel){
    const pts = pontosEx(sel.id, histModo, desde), todos = pontosEx(sel.id, 'forca');
    const u = pts[pts.length - 1], dlt = pts.length >= 2 ? u.v - pts[0].v : null;
    const recorde = todos.length >= 2 && todos[todos.length - 1].v > Math.max(...todos.slice(0, -1).map(p => p.v));
    const ultSets = todos[todos.length - 1].sets;
    const g = BIB_ID[sel.id] ? GRUPOS[BIB_ID[sel.id].g] : '', t = letraDe(sel.id);
    const legenda = { forca: 'força estimada (1RM) da melhor série', carga: 'maior peso usado em cada treino', volume: 'kg levantados no treino (peso × reps)' }[histModo];
    det = `<button type="button" class="lnk hp-voltar" data-hvoltar="1">‹ Histórico</button>
      <p class="rot">${t ? 'Treino ' + t + ' · ' : ''}${g}</p><h2 class="hp-t">${esc(nomeEx(sel.id))}</h2>
      <div class="hp-modo" role="group" aria-label="Medida">${[['forca', 'Força'], ['carga', 'Carga'], ['volume', 'Volume']].map(([k, n]) => `<button type="button" data-hmodo="${k}" class="${k === histModo ? 'on' : ''}" aria-pressed="${k === histModo}">${n}</button>`).join('')}</div>
      ${u ? `<div class="hp-big"><b>${fmtNum(Math.round(u.v * 10) / 10)}</b><span>kg</span>${dlt != null ? `<em class="${dlt >= 0 ? 'ok' : 'cai'}">${dlt >= 0 ? '+' : ''}${fmtNum(Math.round(dlt * 10) / 10)} kg · ${nomeP.toLowerCase()}</em>` : ''}${recorde ? `<em class="rec">recorde ${fmtData(todos[todos.length - 1].d)}</em>` : ''}</div>
      <p class="cs">${legenda}</p>
      ${pts.length >= 2 ? `<div class="chart" style="margin-top:6px">${graficoLinha(pts)}</div>` : `<p class="chart-vazio">Mais um treino com esse exercício e a linha aparece aqui.</p>`}` : '<p class="chart-vazio">Sem registros nesse período.</p>'}
      <div class="hp-info">
        <div><span class="rot">Melhor série</span><b>${melhorTxt(todos.flatMap(p => p.sets))}</b></div>
        <div class="hp-prox"><span class="rot">Próximo passo</span><p>${proximoPasso(sel.id, ultSets)}</p></div></div>
      <div class="hp-vezes"><p class="rot">Últimas vezes</p>${todos.slice(-5).reverse().map(p => `<div><span>${fmtData(p.d)}</span><b>${p.sets.map(z => serieTxt(sel.id, z)).join(' · ')}</b></div>`).join('')}</div>`;
  }
  const exHtml = info.length ? `<div class="hp-split ${histEx ? 'sel' : ''}">
      <div class="card hp-lista"><p class="rot" style="margin-bottom:6px">Exercícios · os que precisam de atenção primeiro</p>${lista}
        ${corta ? `<button type="button" class="hp-mais" data-htodos="1">Ver todos os ${info.length}</button>` : telaEstreita() && histTodos && info.length > LIM + 1 ? '<button type="button" class="hp-mais" data-htodos="0">Mostrar menos</button>' : ''}</div>
      <div class="card hp-det ${histEx ? '' : 'auto'}">${det}</div></div>`
    : '<div class="card"><p class="chart-vazio">Registre cargas para ver a evolução dos exercícios.</p></div>';
  if(soDet) return det ? `<div class="hp-tela">${det}</div>` : '';
  return `${painelPC()}${painelCel()}${cardPeso()}<div class="hp-topo">${filtros}</div>${numsHtml}${destHtml}
    <div class="hp-duo"><div class="card"><p class="rot">Semana a semana</p>${semHtml}</div>
      <div class="card"><p class="rot">Séries por músculo · média por semana</p>${volHtml}</div></div>
    ${cargasHtml ? `<div class="metas-grid">${cargasHtml}</div>` : ''}
    <div class="sec"><span>Exercícios</span><span>${info.length}</span></div>${exHtml}`;
}

/* ===== só no computador: painel de dados (oculto no celular via CSS) ===== */
function painelPC(){
  const agora = new Date(), hojeISO = diaISO(agora);
  const gymS = academia(), runs = db.sessoes.filter(s => s.tipo === 'corrida').sort((a, b) => new Date(a.data) - new Date(b.data));
  const card = (rot, n, sub) => `<div class="card pc-kpi"><p class="rot">${rot}</p><b>${n}</b><span>${sub}</span></div>`;
  /* 1 · números de consulta */
  const ult = gymS[gymS.length - 1];
  const dU = ult ? diasEntre(new Date(ult.data), agora) : null;
  const iN = intervaloNormal();
  const k1 = card('Último treino', dU === null ? '—' : dU === 0 ? 'hoje' : dU === 1 ? 'ontem' : `há ${dU} dias`,
    iN ? `você costuma treinar a cada ${fmtNum(Math.round(iN.media * 10) / 10)} dias` : ult ? fmtData(ult.data) : 'nenhum treino ainda');
  let k2 = '';
  if(temMetaSemanal()){
    const sq = sequencia(); let rec = 0, run = 0;
    if(gymS.length || runs.length){ const d = segunda(new Date(db.sessoes[0].data)), fim = segunda(agora);
      for(; d <= fim; d.setDate(d.getDate() + 7)){ if(semanaNaMeta(d)) { run++; rec = Math.max(rec, run); } else if(d < fim) run = 0; } }
    k2 = card('Sequência', `${sq} ${plural(sq, 'semana', 'semanas')}`, sq && sq >= rec ? 'batendo a meta · é o seu recorde' : `batendo a meta · recorde: ${rec} ${plural(rec, 'semana', 'semanas')}`);
  }
  const iniAno = new Date(agora.getFullYear(), 0, 1);
  const gAno = gymS.filter(s => new Date(s.data) >= iniAno), rAno = runs.filter(s => new Date(s.data) >= iniAno);
  const semAno = Math.max(1, (agora - Math.max(iniAno, new Date(db.sessoes[0].data))) / (7 * DIA));
  const k3 = card(`Treinos em ${agora.getFullYear()}`, gAno.length, `média de ${fmtNum(Math.round(gAno.length / semAno * 10) / 10)} por semana`);
  const kmAno = rAno.reduce((a, s) => a + (num(s.corrida?.km) || 0), 0);
  const k4 = card(`Corrida em ${agora.getFullYear()}`, `${fmtNum(Math.round(kmAno * 10) / 10)}<small> km</small>`, `${rAno.length} ${plural(rAno.length, 'corrida', 'corridas')}`);
  /* 2 · calendário dos últimos 6 meses */
  const SEM = 26, porDia = {};
  db.sessoes.forEach(s => { const k = diaISO(new Date(s.data)); (porDia[k] = porDia[k] || []).push(s.tipo); });
  const ini = segunda(agora); ini.setDate(ini.getDate() - 7 * (SEM - 1));
  const C = 15, G = 4, X0 = 30, Y0 = 20;
  let cel = '', meses = '', mesAnt = -1, nDias = 0;
  for(let w = 0; w < SEM; w++) for(let r = 0; r < 7; r++){
    const d = new Date(ini); d.setDate(d.getDate() + w * 7 + r); if(d > agora) continue;
    const k = diaISO(d), ts = porDia[k] || [], x = X0 + w * (C + G), y = Y0 + r * (C + G);
    if(r === 0 && d.getMonth() !== mesAnt){ mesAnt = d.getMonth(); meses += `<text x="${x}" y="12">${d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</text>`; }
    const gym = ts.find(t => t !== 'corrida'), cor = ts.includes('corrida');
    if(ts.length) nDias++;
    const tit = `${fmtData(d)}${ts.length ? ' · ' + ts.map(t => t === 'corrida' ? 'corrida' : t === LIVRE ? 'livre' : 'treino ' + t).join(' + ') : ''}`;
    cel += `<rect x="${x}" y="${y}" width="${C}" height="${C}" rx="4" class="${ts.length ? '' : 'v'}${k === hojeISO ? ' hj' : ''}"${gym ? ` style="fill:${tomDe(gym)[0]}"` : cor ? ` style="fill:${tomDe('corrida')[0]}"` : ''}><title>${tit}</title></rect>`;
    if(gym && cor) cel += `<circle cx="${x + C - 3.5}" cy="${y + 3.5}" r="2.6" style="fill:${tomDe('corrida')[0]}"/>`;
  }
  const rotDia = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((t, r) => `<text x="0" y="${Y0 + r * (C + G) + 11}">${t}</text>`).join('');
  const W = X0 + SEM * (C + G), H = Y0 + 7 * (C + G);
  const tipos = [...new Set(gymS.filter(s => new Date(s.data) >= ini).map(s => s.tipo))].sort();
  const leg = [...tipos.map(t => [t === LIVRE ? 'Livre' : 'Treino ' + t, tomDe(t)[0]]), ['Corrida', tomDe('corrida')[0]]].map(([t, c]) => `<span><i style="background:${c}"></i>${esc(t)}</span>`).join('');
  const cal = `<div class="card pc-cal"><div class="pc-cab"><p class="rot">Últimos 6 meses</p><span class="cs">${nDias} dias com treino</span></div>
    <svg viewBox="0 0 ${W} ${H}" class="pc-heat">${meses}${rotDia}${cel}</svg><div class="pc-leg">${leg}</div></div>`;
  /* 3 · dias da semana em que você treina (6 meses) */
  const porSem = [0, 0, 0, 0, 0, 0, 0];
  Object.entries(porDia).forEach(([k, ts]) => { const d = dataDeISO(k); if(d >= ini) porSem[(d.getDay() + 6) % 7]++; });
  const mxS = Math.max(1, ...porSem);
  const dsem = `<div class="card pc-dsem"><p class="rot">Dias em que você treina</p><div class="pc-barras">${porSem.map((n, i) =>
    `<div><b>${n}</b><i style="height:${Math.round(n / mxS * 100)}%"></i><span>${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'][i]}</span></div>`).join('')}</div><span class="cs">últimos 6 meses, academia e corrida</span></div>`;
  /* 4 · corrida: km por semana, pace e recordes */
  let corr = '';
  if(runs.length){
    const NS = 16, iniS = segunda(agora); iniS.setDate(iniS.getDate() - 7 * (NS - 1));
    const kmS = Array.from({ length: NS }, (_, i) => { const a = new Date(iniS); a.setDate(a.getDate() + 7 * i); const b = new Date(a); b.setDate(b.getDate() + 7);
      return { a, km: runs.filter(s => new Date(s.data) >= a && new Date(s.data) < b).reduce((t, s) => t + (num(s.corrida?.km) || 0), 0) }; });
    const mxK = Math.max(1, ...kmS.map(x => x.km));
    const BW = 22, BG = 8, BH = 170, bW = NS * (BW + BG);
    const barras = kmS.map((x, i) => { const h = x.km / mxK * BH; return `<rect x="${i * (BW + BG)}" y="${BH - h + 16}" width="${BW}" height="${Math.max(h, x.km ? 2 : 0)}" rx="4"><title>semana de ${fmtData(x.a)} · ${fmtNum(Math.round(x.km * 10) / 10)} km</title></rect>${x.km ? `<text x="${i * (BW + BG) + BW / 2}" y="${BH - h + 11}">${fmtNum(Math.round(x.km))}</text>` : ''}`; }).join('')
      + `<text class="ax ini" x="0" y="${BH + 32}">${fmtData(kmS[0].a)}</text><text class="ax fim" x="${bW - BG}" y="${BH + 32}">esta semana</text>`;
    const pts = runs.filter(s => num(s.corrida?.km) && num(s.corrida?.min)).slice(-12).map(s => ({ d: s.data, p: num(s.corrida.min) / num(s.corrida.km), km: num(s.corrida.km) }));
    let paceSvg = '<p class="cs">Registre tempo e distância para ver o pace.</p>';
    if(pts.length >= 2){
      const PW = 360, PH = 170, mn = Math.min(...pts.map(p => p.p)), mx = Math.max(...pts.map(p => p.p)), rg = (mx - mn) || 1;
      const xy = pts.map((p, i) => [i / (pts.length - 1) * PW, 14 + (p.p - mn) / rg * (PH - 28)]);
      const fp = v => `${Math.floor(v)}:${pad2(Math.round(v % 1 * 60))}`;
      paceSvg = `<svg viewBox="-40 0 ${PW + 48} ${PH + 22}" class="pc-pace"><polyline points="${xy.map(q => q.map(n => n.toFixed(1)).join(',')).join(' ')}"/>${xy.map((q, i) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${i === xy.length - 1 ? 5 : 3.2}"><title>${fmtData(pts[i].d)} · ${fmtNum(pts[i].km)} km · ${fp(pts[i].p)} /km</title></circle>`).join('')}
        <text x="0" y="${PH + 18}">${fmtData(pts[0].d)}</text><text x="${PW}" y="${PH + 18}" text-anchor="end">${fmtData(pts[pts.length - 1].d)}</text><text x="-6" y="10" class="ax">${fp(mn)}</text><text x="-6" y="${PH - 4}" class="ax">${fp(mx)}</text></svg>`;
    }
    const comP = runs.filter(s => num(s.corrida?.km) >= 3 && num(s.corrida?.min));
    const melhorP = comP.length ? comP.reduce((a, s) => num(s.corrida.min) / num(s.corrida.km) < num(a.corrida.min) / num(a.corrida.km) ? s : a) : null;
    const maior = runs.reduce((a, s) => num(s.corrida?.km) > num(a.corrida?.km) ? s : a, runs[0]);
    const kmTot = runs.reduce((a, s) => a + (num(s.corrida?.km) || 0), 0);
    const ultR = runs[runs.length - 1], dR = diasEntre(new Date(ultR.data), agora);
    const rec = (r, n, s) => `<div><span class="rot">${r}</span><b>${n}</b><span class="cs">${s}</span></div>`;
    corr = `<div class="card pc-corr"><div class="pc-cab"><p class="rot">Corrida</p><span class="cs">última ${dR === 0 ? 'hoje' : dR === 1 ? 'ontem' : `há ${dR} dias`}</span></div>
      <div class="pc-corr-g"><div><p class="pc-sub">Km por semana · 16 semanas</p><svg viewBox="0 0 ${bW} ${BH + 36}" class="pc-km">${barras}</svg></div>
      <div><p class="pc-sub">Pace · últimas ${pts.length} corridas <span class="cs">(mais alto é mais rápido)</span></p>${paceSvg}</div>
      <div class="pc-recs">${rec('Maior distância', `${fmtNum(num(maior.corrida?.km))} km`, fmtData(maior.data))}${melhorP ? rec('Melhor pace', `${pace(num(melhorP.corrida.km), num(melhorP.corrida.min))} /km`, `${fmtNum(num(melhorP.corrida.km))} km · ${fmtData(melhorP.data)}`) : ''}${rec('Total', `${fmtNum(Math.round(kmTot))} km`, `${runs.length} ${plural(runs.length, 'corrida', 'corridas')} registradas`)}</div></div></div>`;
  }
  return `<div class="so-pc"><div class="pc-kpis n${k2 ? 4 : 3}">${k1}${k2}${k3}${k4}</div><div class="pc-linha">${cal}${dsem}</div>${corr}</div>`;
}

/* ===== só no celular: status no topo do Histórico (R34 · opção A) ===== */
function painelCel(){
  if(!db.sessoes.length) return '';
  const agora = new Date(), hojeISO = diaISO(agora);
  const gymS = academia();
  const ult = gymS[gymS.length - 1], dU = ult ? diasEntre(new Date(ult.data), agora) : null, iN = intervaloNormal();
  const um = v => fmtNum(Math.round(v * 10) / 10);
  const quando = dU === null ? '—' : dU === 0 ? 'hoje' : dU === 1 ? 'ontem' : `há ${dU} dias`;
  const lim = iN ? Math.ceil(iN.media) : null;
  const selo = dU === null || lim === null ? '' : dU <= lim ? '<em class="cel-selo ok">no ritmo</em>' : `<em class="cel-selo al">${dU <= lim + 2 ? 'um pouco acima do normal' : 'acima do normal'}</em>`;
  const iniAno = new Date(agora.getFullYear(), 0, 1), gAno = gymS.filter(s => new Date(s.data) >= iniAno).length;
  let nums = '';
  if(temMetaSemanal()){
    const sq = sequencia(); let rec = 0, run = 0;
    const d = segunda(new Date(db.sessoes[0].data)), fim = segunda(agora);
    for(; d <= fim; d.setDate(d.getDate() + 7)){ if(semanaNaMeta(d)) { run++; rec = Math.max(rec, run); } else if(d < fim) run = 0; }
    nums = `<div><b>${sq}</b><span>${plural(sq, 'semana seguida', 'semanas seguidas')} na meta</span></div><div><b>${Math.max(rec, sq)}</b><span>seu recorde</span></div>`;
  }
  nums += `<div><b>${gAno}</b><span>treinos em ${agora.getFullYear()}</span></div>`;
  /* calendário · 12 semanas, todos os dias */
  const porDia = {}; db.sessoes.forEach(s => { const k = diaISO(new Date(s.data)); (porDia[k] = porDia[k] || []).push(s.tipo); });
  const SEM = 12, C = 22, G = 5, X0 = 30, Y0 = 16, ini = segunda(agora); ini.setDate(ini.getDate() - 7 * (SEM - 1));
  let cel = '', meses = '', mesAnt = -1, n = 0;
  for(let w = 0; w < SEM; w++) for(let r = 0; r < 7; r++){
    const d = new Date(ini); d.setDate(d.getDate() + w * 7 + r); if(d > agora) continue;
    const k = diaISO(d), ts = porDia[k] || [], x = X0 + w * (C + G), y = Y0 + r * (C + G);
    if(r === 0 && d.getMonth() !== mesAnt){ mesAnt = d.getMonth(); meses += `<text x="${x}" y="10">${d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</text>`; }
    const gym = ts.find(t => t !== 'corrida'), cor = ts.includes('corrida'); if(ts.length) n++;
    cel += `<rect x="${x}" y="${y}" width="${C}" height="${C}" rx="4" class="${ts.length ? '' : 'v'}${k === hojeISO ? ' hj' : ''}"${gym ? ` style="fill:${tomDe(gym)[0]}"` : cor ? ` style="fill:${tomDe('corrida')[0]}"` : ''}/>`;
    if(gym && cor) cel += `<circle cx="${x + C - 5}" cy="${y + 5}" r="3.6" style="fill:${tomDe('corrida')[0]}"/>`;
  }
  const dias = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((t, r) => `<text x="0" y="${Y0 + r * (C + G) + 15}">${t}</text>`).join('');
  const tipos = [...new Set(gymS.filter(s => new Date(s.data) >= ini).map(s => s.tipo))].sort();
  const leg = [...tipos.map(t => [t === LIVRE ? 'Livre' : 'Treino ' + t, tomDe(t)[0]]), ['Corrida', tomDe('corrida')[0]]].map(([t, c]) => `<span><i style="background:${c}"></i>${esc(t)}</span>`).join('');
  return `<div class="so-cel"><div class="card cel-st">
    <p class="rot">Último treino</p><div class="cel-l"><b>${quando}</b>${selo}</div>${iN ? `<span class="cs">você costuma treinar a cada ${um(iN.media)} dias</span>` : ''}
    <div class="cel-nums">${nums}</div>
    <div class="pc-cab"><p class="rot">Últimas 12 semanas</p><span class="cs">${n} ${plural(n, 'dia', 'dias')} com treino</span></div>
    <svg viewBox="0 0 ${X0 + SEM * (C + G) - G} ${Y0 + 7 * (C + G) - G}" class="pc-heat">${meses}${dias}${cel}</svg><div class="pc-leg">${leg}</div></div></div>`;
}

/* ===== R40 · peso corporal: registro pelo + do Início, gráfico no Histórico ===== */
let pesoAberto = null;   // { id?, data: 'aaaa-mm-dd', kg: '' }
let pesoTodos = false;
const pesosOrd = () => [...(db.pesos || [])].sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : 0);
const fmtKg = v => fmtNum(Math.round(v * 10) / 10) + ' kg';
function abrirPeso(id){
  const p = id && (db.pesos || []).find(x => String(x.id) === String(id));
  pesoAberto = p ? { id: p.id, data: p.data, kg: fmtNum(p.kg) } : { data: diaISO(), kg: '' };
  maisAberto = false; render(); setTimeout(() => $('#peso-kg')?.focus(), 30);
}
function folhaPeso(){
  const p = pesoAberto, ps = pesosOrd(), ant = [...ps].reverse().find(x => x.data !== p.data && String(x.id) !== String(p.id));
  return `<div class="folha-fundo" data-fundo="peso"><section class="folha peso-f" role="dialog" aria-modal="true" aria-label="Registrar peso">
    <div class="folha-alca" aria-hidden="true"></div>
    <p class="peso-tit">${p.id ? 'Editar pesagem' : 'Registrar peso'}</p>
    <div class="peso-campos">
      <label><span class="lb">Data</span><input class="inp" type="date" id="peso-data" data-peso="data" value="${esc(p.data)}" max="${diaISO()}"></label>
      <label><span class="lb">Peso (kg)</span><input class="inp peso-kg" id="peso-kg" data-peso="kg" inputmode="decimal" placeholder="${ant ? fmtNum(ant.kg) : '0,0'}" value="${esc(p.kg)}" autocomplete="off"></label>
    </div>
    ${ant ? `<p class="cs">Anterior: ${fmtKg(ant.kg)} em ${fmtData(dataDeISO(ant.data))}</p>` : ''}
    <button type="button" class="btn peso-salvar" data-acao="peso-salvar">Salvar</button>
    ${p.id ? '<button type="button" class="lnk peso-apagar" data-acao="peso-apagar">Apagar esta pesagem</button>' : ''}
  </section></div>`;
}
function salvarPeso(){
  const p = pesoAberto, kg = num(p.kg);
  if(!p.data || p.data > diaISO()){ toast('Escolha uma data até hoje.'); return; }
  if(kg === null || kg < 25 || kg > 350){ toast('Digite o peso em kg, por exemplo 82,4.'); $('#peso-kg')?.focus(); return; }
  db.pesos = db.pesos || [];
  /* uma pesagem por dia: registrar de novo no mesmo dia substitui */
  const mesmoDia = db.pesos.find(x => x.data === p.data && String(x.id) !== String(p.id));
  if(mesmoDia){ db.pesos = db.pesos.filter(x => x !== mesmoDia); (db.apagados = db.apagados || []).push('peso:' + mesmoDia.id); }
  const ex = p.id && db.pesos.find(x => String(x.id) === String(p.id));
  if(ex){ ex.data = p.data; ex.kg = Math.round(kg * 10) / 10; ex.em = Date.now(); }
  else db.pesos.push({ id: Date.now(), data: p.data, kg: Math.round(kg * 10) / 10, em: Date.now() });
  pesoAberto = null; save(); render(); toast('Peso salvo');
}
function apagarPeso(){
  const id = pesoAberto && pesoAberto.id; if(!id || !confirm('Apagar esta pesagem?')) return;
  db.pesos = (db.pesos || []).filter(x => String(x.id) !== String(id)); (db.apagados = db.apagados || []).push('peso:' + id);
  pesoAberto = null; save(); render();
}
function graficoPeso(ps){
  const W = 330, H = 110, d = x => dataDeISO(x.data).getTime();
  const t1 = Date.now(), t0 = Math.min(d(ps[0]), t1 - 14 * DIA);
  const mn = Math.min(...ps.map(p => p.kg)) - .4, mx = Math.max(...ps.map(p => p.kg)) + .4;
  const X = t => 4 + (t - t0) / Math.max(1, t1 - t0) * (W - 8), Y = v => 6 + (mx - v) / Math.max(.1, mx - mn) * (H - 12);
  /* linha: média dos últimos 7 dias em cada pesagem (o peso oscila de um dia para o outro) */
  const mm = ps.map(p => { const j = ps.filter(q => d(q) <= d(p) && d(q) > d(p) - 7 * DIA); return [X(d(p)), Y(j.reduce((a, b) => a + b.kg, 0) / j.length)]; });
  const u = ps[ps.length - 1];
  return `<svg viewBox="0 0 ${W} ${H + 16}" class="peso-g" role="img" aria-label="Gráfico do peso">${ps.map(p => `<circle cx="${X(d(p)).toFixed(1)}" cy="${Y(p.kg).toFixed(1)}" r="2.3" class="pt"><title>${fmtData(dataDeISO(p.data))} · ${fmtKg(p.kg)}</title></circle>`).join('')}
    ${mm.length > 1 ? `<polyline points="${mm.map(q => q.map(n => n.toFixed(1)).join(',')).join(' ')}"/>` : ''}<circle cx="${X(d(u)).toFixed(1)}" cy="${Y(u.kg).toFixed(1)}" r="4.5" class="ul"/>
    <text x="2" y="${H + 13}">${fmtData(new Date(t0))}</text><text x="${W - 2}" y="${H + 13}" class="e">hoje</text></svg>`;
}
function cardPeso(){
  const todos = pesosOrd(); if(!todos.length) return '';
  const desde = diaISO(new Date(Date.now() - 90 * DIA)), ps = todos.filter(p => p.data >= desde);
  const u = todos[todos.length - 1], base = ps.length > 1 ? ps[0] : null;
  const dif = base ? Math.round((u.kg - base.kg) * 10) / 10 : null;
  const dias = base ? diasEntre(dataDeISO(base.data), dataDeISO(u.data)) : 0;
  const quando = dias >= 80 ? 'em 3 meses' : dias >= 28 ? `em ${Math.round(dias / 30)} ${plural(Math.round(dias / 30), 'mês', 'meses')}` : `desde ${fmtData(dataDeISO(base?.data || u.data))}`;
  const lista = [...todos].reverse(), N = pesoTodos ? lista.length : 4;
  return `<section class="card peso-card"><div class="peso-cab"><p class="rot">Peso corporal</p><button type="button" class="mini-btn" data-acao="peso-novo">+ Registrar</button></div>
    <div class="peso-res"><b>${fmtKg(u.kg)}</b>${dif !== null ? `<span class="${dif < 0 ? 'neg' : ''}">${dif > 0 ? '+' : ''}${fmtNum(dif)} kg ${quando}</span>` : `<span>${fmtData(dataDeISO(u.data))}</span>`}</div>
    <div class="peso-corpo"><div class="peso-gw">${ps.length >= 2 ? graficoPeso(ps) + '<p class="cs peso-leg">Pontos: cada pesagem · linha: média da semana</p>' : ''}</div>
    <div class="peso-lw"><ul class="peso-lista">${lista.slice(0, N).map((p, i) => { const pr = lista[i + 1], dd = pr ? Math.round((p.kg - pr.kg) * 10) / 10 : null;
      return `<li><button type="button" data-peso-edit="${p.id}"><span>${fmtData(dataDeISO(p.data))}</span><b>${fmtKg(p.kg)}</b><em class="${dd < 0 ? 'neg' : ''}">${dd === null ? '' : (dd > 0 ? '+' : dd === 0 ? '±' : '') + fmtNum(dd)}</em></button></li>`; }).join('')}</ul>
    ${lista.length > 4 ? `<button type="button" class="hp-mais" data-acao="peso-todos">${pesoTodos ? 'Mostrar menos' : `Ver todas as ${lista.length}`}</button>` : ''}</div></div></section>`;
}

let histRolagem = 0, histTodos = false, histRegs = 8;
const telaEstreita = () => matchMedia('(max-width: 899px)').matches;
function telaHistorico(){
  const topo = cab(`${db.sessoes.length} registros`, 'Histórico');
  if(!db.sessoes.length) return topo + `<p class="vazio">Nenhum treino registrado ainda.</p>`;
  /* no celular, o detalhe do exercício é uma tela própria */
  if(histEx && telaEstreita()){ const d = painelHist(true); if(d) return d; histEx = null; }
  const mesDe = s => { const d = new Date(s.data); return d.getFullYear() + '-' + d.getMonth(); };
  let mesAtual = null;
  const totalReg = db.sessoes.length, mostra = Math.min(totalReg, histRegs);
  const itens = db.sessoes.slice().reverse().slice(0, mostra).map(s => {
    let cabMes = '';
    if(mesDe(s) !== mesAtual){
      mesAtual = mesDe(s);
      const doM = db.sessoes.filter(x => mesDe(x) === mesAtual);
      const g = doM.filter(x => x.tipo !== 'corrida').length, kmM = doM.filter(x => x.tipo === 'corrida').reduce((a, x) => a + (num(x.corrida?.km) || 0), 0);
      const nomeMes = new Date(s.data).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      cabMes = `<div class="sec"><span>${nomeMes}</span><span>${g} ${plural(g, 'treino', 'treinos')}${kmM ? ' · ' + fmtNum(kmM) + ' km' : ''}</span></div>`;
    }
    return cabMes + itemHist(s);
  }).join('');
  function itemHist(s){
    const data = fmtData(s.data, { weekday: 'short', day: '2-digit', month: '2-digit' });
    const ts = tituloSessao(s);
    let tit, corpo;
    if(s.tipo === 'corrida'){
      const c = s.corrida || {};
      const p = pace(num(c.km), num(c.min));
      tit = `Corrida · ${c.km ? esc(c.km) + ' km' : ''}${c.min ? `<small class="h-res">${esc(c.min)} min${p ? ' · ' + p + ' /km' : ''}</small>` : ''}`;
      corpo = `<p><span>Tempo</span> ${c.min ? esc(c.min) + ' min' : '—'}</p><p><span>Pace</span> ${p ? p + ' /km' : '—'}</p><p><span>Esforço</span> ${esc(c.sens) || '—'}</p>`;
    } else {
      const nEx = Object.keys(s.ex || {}).length, nS = Object.values(s.ex || {}).reduce((a, l) => a + l.length, 0);
      const prev = s.previsto ? Object.values(s.previsto).reduce((a, p) => a + p.series, 0) : 0;
      tit = `${esc(ts.nome)} · ${esc(ts.foco)}<small class="h-res">${nEx} ${plural(nEx, 'exercício', 'exercícios')} · ${prev ? `${nS}/${prev}` : nS} séries</small>`;
      corpo = Object.entries(s.ex || {}).map(([id, sets]) =>
        `<p>${esc(nomeEx(id))}<br><span>${sets.map(x => serieTxt(id, x)).join(' · ')}</span></p>`).join('');
    }
    if(edReg && edReg.id === s.id) return `<details class="card" open><summary><span class="h-tit">${tit}</span><span class="h-data">${data}</span></summary><div class="h-body">${formRegistro(s)}</div></details>`;
    return `<details class="card"><summary><span class="h-tit">${tit}</span><span class="h-data">${data}</span></summary>
      <div class="h-body">${corpo}<div class="h-acoes">
        <button type="button" class="lnk" data-edreg="${s.id}">Editar</button>
        <button type="button" class="lnk" data-share="${s.id}">${IC.share}Compartilhar</button>
        <button type="button" class="del" data-del="${s.id}">Excluir</button></div></div></details>`;
  }

  return topo + painelHist() + `
    ${blocoAnalise()}
    ${itens}
    ${mostra < totalReg ? `<button type="button" class="hp-mais" data-hregs="1">Ver registros mais antigos (${totalReg - mostra})</button>` : ''}`;
}

/* =========================================================
   PLANO + EDITOR + GERADOR
   ========================================================= */
const VERSAO = 'v101 · dez/2026';
let planoSecao = 'plano';      // plano | ajustes
let planoVista = (()=>{ try{ return localStorage.getItem('th-plano-vista') === 'galeria' ? 'galeria' : 'lista'; }catch(e){ return 'lista'; } })();
function telaPlano(){
  const p = plano();
  const lista = Object.values(db.planos);
  const abas = `<div class="seg n2" role="group" aria-label="Seção" style="margin-top:16px">
    <button type="button" data-secao="plano" class="${planoSecao === 'plano' ? 'on' : ''}" aria-pressed="${planoSecao === 'plano'}">Meu plano</button>
    <button type="button" data-secao="ajustes" class="${planoSecao === 'ajustes' ? 'on' : ''}" aria-pressed="${planoSecao === 'ajustes'}">Ajustes</button></div>`;
  const topo = cab(planoSecao === 'plano' ? `Rotação ${p.rotacao.join(' → ')}` : 'Metas, dados e app', 'Plano') + abas;

  if(planoSecao === 'ajustes'){
    const resumoMetas = temAlgumaMeta()
      ? [db.metas.academia ? db.metas.academia + '× academia' : '', db.metas.corrida ? db.metas.corrida + '× corrida' : '', db.metas.kmMes ? db.metas.kmMes + ' km/mês' : '', db.metas.cargas.length ? db.metas.cargas.length + ' de carga' : ''].filter(Boolean).join(' · ')
      : 'Nenhuma meta definida';
    const backup = db.ultimoBackup ? (diasDesde(db.ultimoBackup) ? 'há ' + diasDesde(db.ultimoBackup) + ' dias' : 'hoje') : 'nunca';
    return topo + `<div class="plano-grid ajustes">
      <div><div class="sec"><span>Metas</span></div>
        <div class="card"><div class="st-linha"><div><p class="m-nome">${resumoMetas}</p><p class="cs">Frequência semanal, carga e corrida. Tudo opcional.</p></div>
          <button type="button" class="mini-btn" data-acao="metas">${temAlgumaMeta() ? 'Editar' : 'Definir'}</button></div></div></div>
      ${window.blocoNuvem ? blocoNuvem() : ''}
      <div><div class="sec"><span>Avisos no Início</span></div>
        <div class="card av-cfg">${AVISO_TIPOS.map(([k, n]) => `<label><input type="checkbox" data-av-off="${k}" ${(db.avisosOff || {})[k] ? '' : 'checked'}><span>${n}</span></label>`).join('')}
          <p class="cs" style="margin-top:8px">No máximo um alerta e uma coisa boa por vez.</p></div></div>
      <div><div class="sec"><span>Aparência</span></div>
        <div class="card"><div class="tema" role="group" aria-label="Aparência">${[['claro', 'Claro'], ['escuro', 'Escuro'], ['auto', 'Automático']].map(([k, n]) => `<button type="button" data-tema="${k}" aria-pressed="${tema() === k}">${n}</button>`).join('')}</div>
          <p class="cs" style="margin-top:10px">Automático segue o tema do celular.</p></div></div>
      <div><div class="sec"><span>Seus dados</span></div>
        <div class="card txt">
          <div class="backup-st"><span>Proteção contra limpeza</span><span class="${db.persistido || ehApp() ? 'st-ok' : ''}">${db.persistido ? '✓ ativa' : (ehApp() ? '✓ app instalado' : 'comum')}</span></div>
          <div class="backup-st"><span>Último backup</span><span class="${db.ultimoBackup && diasDesde(db.ultimoBackup) < 30 ? 'st-ok' : 'st-alerta'}">${backup}</span></div>
          <p class="cs">${window.nuvemOk && nuvemOk() ? 'Com a conta conectada, a nuvem já guarda uma cópia. O arquivo de backup é uma segunda garantia.' : 'Sem conta conectada, seus registros ficam só neste aparelho. Se o navegador apagar os dados do site, eles somem, então exporte um backup de vez em quando. No iPhone, Exportar abre o menu de compartilhar: salve em Arquivos ou no Drive.'}</p>
          <div class="acoes" style="align-items:center;gap:16px">
            <button type="button" class="mini-btn" data-acao="exportar">Exportar backup</button>
            <button type="button" class="lnk" data-acao="importar">Importar</button>
          </div>
          <input type="file" id="arq" accept="application/json,.json" hidden>
        </div></div>
      <div><div class="sec"><span>App</span></div>
        <div class="card txt">
          <div class="backup-st"><span>Instalado na tela inicial</span><span class="${ehApp() ? 'st-ok' : ''}">${ehApp() ? '✓ sim' : 'não'}</span></div>
          <div class="backup-st"><span>Versão</span><span>${VERSAO}</span></div>
          ${ehApp() ? '' : `<p class="cs" style="margin-top:10px">Instalado, ele abre em tela cheia, funciona sem internet e o celular não apaga seus registros por falta de uso.</p>
          <div class="acoes"><button type="button" class="mini-btn" data-acao="como-instalar">Como instalar</button>
          <span class="instalar" id="instalarBox"><button type="button" class="mini-btn" data-acao="instalar">Instalar agora</button></span></div>`}
        </div></div>
    </div>`;
  }

  const seletor = lista.length > 1
    ? `<label class="lb" for="plano-ativo">Plano ativo</label><select class="inp" id="plano-ativo">${lista.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>`
    : `<p class="lb">Plano ativo</p><p style="font-weight:600;font-size:18px">${esc(p.nome)}</p>`;
  const series = p.rotacao.map(k => p.treinos[k].ex.reduce((a, e) => a + e.series, 0));
  const blocos = p.rotacao.map(k => {
    const t = p.treinos[k];
    return `<div><div class="sec"><span><i class="pl-dot" style="background:${tomDe(k)[0]}"></i>Treino ${k}</span><span>${esc(t.foco)}</span></div><div class="card"><ul class="plano pl-mini">${
      t.ex.map(e => { const img = temFoto(e.id) ? fotoEx(e.id) : '';
        const th = FICHAS[e.id] ? `<button type="button" class="pl-th" data-ficha="${e.id}" aria-label="Ver ficha de ${esc(e.nome)}">${img}</button>` : `<span class="pl-th">${img}</span>`;
        return `<li>${th}<span class="pl-n">${esc(e.nome)}</span><span class="pl-s">${ehCardio(e.id) ? `${e.reps[0]}–${e.reps[1]} min` : `${e.series} × ${e.reps[0]}–${e.reps[1]}`}</span></li>`; }).join('')}</ul></div></div>`;
  }).join('');
  return topo + `<div class="sec"><span>Seus planos</span><span>${lista.length} ${lista.length === 1 ? 'plano' : 'planos'}</span></div>
    <div class="card">${seletor}
      <p class="cs" style="margin-top:4px">Rotação ${p.rotacao.join(' → ')} · ${Math.min(...series) === Math.max(...series) ? Math.min(...series) : Math.min(...series) + '–' + Math.max(...series)} séries por treino</p>
      <div class="acoes">
        <button type="button" class="mini-btn" data-acao="editar">Editar</button>
        <button type="button" class="mini-btn" data-acao="novo">Novo</button>
        <button type="button" class="mini-btn" data-acao="gerador">Gerar</button>
      </div></div>
    <div class="pl-vista pc-only" role="group" aria-label="Visualização do plano"><span>Ver como</span>
      <button type="button" data-acao="pl-vista" data-v="lista" class="${planoVista === 'lista' ? 'on' : ''}" aria-pressed="${planoVista === 'lista'}">Lista</button>
      <button type="button" data-acao="pl-vista" data-v="galeria" class="${planoVista === 'galeria' ? 'on' : ''}" aria-pressed="${planoVista === 'galeria'}">Galeria</button></div>
    <div class="plano-grid${planoVista === 'galeria' ? ' pl-gal' : ''}">${blocos}</div>
    <div class="sec"><span>Método</span></div>
    <div class="card txt">
      <p><b>Séries de trabalho:</b> 2–3 por exercício, até 1–2 repetições da falha. Aquecimento não conta.</p>
      <p><b>Progressão dupla:</b> ao completar o topo da faixa em todas as séries, suba a carga (~2,5–5%) e volte ao início da faixa.</p>
      <p><b>Descanso:</b> 2–3 min nos compostos, 1–2 min nos isolados.</p>
    </div>`;
}

/* ---------- editor ---------- */
function abrirEditor(p){
  ed = p ? { id: p.id, nome: p.nome, novo: false, treinos: p.rotacao.map(k => clone(p.treinos[k])) }
         : { id: null, nome: '', novo: true, treinos: [{ foco: '', ex: [] }] };
  aba = 'editor';
}
function exDaBib(id){
  const b = BIB_ID[id];
  return { id: b.id, nome: b.nome, series: b.g === 'cardio' ? 1 : b.k === 'c' ? 3 : 2, reps: [...b.r] };
}
function opcoesBib(){
  let html = '<option value="">Adicionar exercício…</option>';
  for(const [g, nomeG] of Object.entries(GRUPOS)){
    html += `<optgroup label="${nomeG}">` + BIB.filter(e => e.g === g).map(e => `<option value="${e.id}">${esc(e.nome)}</option>`).join('') + '</optgroup>';
  }
  return html + '<option value="__outro">Outro (digitar nome)…</option>';
}
function telaEditor(){
  const treinos = ed.treinos.map((t, ti) => {
    const linhas = t.ex.map((e, ei) => `<div class="ed-ex">
        <div class="ed-top"><span class="nome">${esc(e.nome)}</span>
          <button type="button" class="ico" data-ed="up" data-ti="${ti}" data-ei="${ei}" aria-label="Subir ${esc(e.nome)}" ${ei === 0 ? 'disabled' : ''}>${IC.cima}</button>
          <button type="button" class="ico" data-ed="down" data-ti="${ti}" data-ei="${ei}" aria-label="Descer ${esc(e.nome)}" ${ei === t.ex.length - 1 ? 'disabled' : ''}>${IC.baixo}</button>
          <button type="button" class="ico" data-ed="del" data-ti="${ti}" data-ei="${ei}" aria-label="Remover ${esc(e.nome)}">${IC.lixo}</button>
        </div>
        <div class="ed-nums">
          <label>Séries<input inputmode="numeric" data-pe="series" data-ti="${ti}" data-ei="${ei}" value="${e.series}"></label>
          <label>${ehCardio(e.id) ? 'Min' : 'Reps'} mín.<input inputmode="numeric" data-pe="rmin" data-ti="${ti}" data-ei="${ei}" value="${e.reps[0]}"></label>
          <label>${ehCardio(e.id) ? 'Min' : 'Reps'} máx.<input inputmode="numeric" data-pe="rmax" data-ti="${ti}" data-ei="${ei}" value="${e.reps[1]}"></label>
        </div></div>`).join('');
    return `<div><div class="sec"><span>Treino ${LETRAS[ti]}</span>${ed.treinos.length > 1 ? `<button type="button" class="del-treino" data-ed="del-treino" data-ti="${ti}">Remover treino</button>` : ''}</div>
      <div class="card">
        <label class="lb" for="foco-${ti}">Foco</label>
        <input class="inp" id="foco-${ti}" data-pe="foco" data-ti="${ti}" value="${esc(t.foco)}" placeholder="Ex.: Peito, ombro e tríceps">
        <div style="margin-top:14px">${linhas || '<p class="chart-vazio" style="padding:4px 0 0">Nenhum exercício ainda.</p>'}</div>
        <label class="busca" style="margin-top:12px">${ICON_LUPA}<input type="search" placeholder="Buscar exercício para adicionar" data-busca="ed" data-ti="${ti}" aria-label="Buscar exercício para adicionar ao treino ${LETRAS[ti]}" autocomplete="off"></label>
        <div class="chips" id="ed-res-${ti}" style="margin-top:8px"></div>
        ${ed.outro === ti ? `<div class="outro-box"><label class="lb" for="outro-nome">Nome do exercício</label>
          <input class="inp" id="outro-nome" data-pe="outroNome" value="${esc(ed.outroNome || '')}" placeholder="Ex.: Supino na máquina articulada">
          <p class="cs" style="margin-top:6px">Exercícios próprios entram sem ficha ilustrada.</p>
          <div class="acoes" style="align-items:center;gap:16px"><button type="button" class="mini-btn" data-ed="add-outro" data-ti="${ti}">Adicionar</button><button type="button" class="lnk" data-ed="cancel-outro">Cancelar</button></div></div>` : ''}
      </div></div>`;
  }).join('');
  return cab(ed.novo ? 'Novo plano' : 'Editando plano', 'Editor') +
    `<div class="sec"><span>Nome</span></div>
    <div class="card"><label class="lb" for="ed-nome">Nome do plano</label>
      <input class="inp" id="ed-nome" data-pe="nome" value="${esc(ed.nome)}" placeholder="Ex.: ABC · mestrado"></div>
    <div class="plano-grid">${treinos}</div>
    ${ed.treinos.length < LETRAS.length ? `<button type="button" class="btn sec-btn" data-ed="add-treino" style="margin-top:12px">+ Adicionar treino ${LETRAS[ed.treinos.length]}</button>` : ''}
    <button type="button" class="btn" data-ed="salvar">Salvar plano</button>
    <div class="acoes" style="justify-content:space-between">
      <button type="button" class="lnk" data-ed="cancelar">Cancelar</button>
      ${!ed.novo && Object.keys(db.planos).length > 1 ? `<button type="button" class="del" data-ed="excluir">Excluir plano</button>` : ''}
    </div>`;
}
function salvarEditor(){
  const nome = ed.nome.trim();
  if(!nome){ toast('Dê um nome ao plano'); return; }
  if(ed.treinos.some(t => !t.ex.length)){ toast('Cada treino precisa de ao menos um exercício'); return; }
  const id = ed.id || ('p' + Date.now().toString(36));
  const rot = ed.treinos.map((_, i) => LETRAS[i]);
  const treinos = {};
  ed.treinos.forEach((t, i) => {
    treinos[rot[i]] = { foco: t.foco.trim() || 'Treino ' + rot[i], ex: t.ex.map(e => {
      const a = Math.max(1, parseInt(e.reps[0]) || 1), b = Math.max(a, parseInt(e.reps[1]) || a);
      return { ...e, series: Math.min(10, Math.max(1, parseInt(e.series) || 1)), reps: [a, b] };
    })};
  });
  db.planos[id] = { id, nome, rotacao: rot, treinos };
  const eraPrimeiro = !db.configurado; db.configurado = true;
  db.planoAtivo = id; limparEscolha(); ed = null; aba = eraPrimeiro ? 'inicio' : 'plano';
  save(); render(); window.scrollTo(0, 0); toast('Plano salvo e ativado');
}

/* ---------- gerador ---------- */
const SLOTS = {
  peitoC: ['supino-reto', 'supino-reto-halteres', 'supino-maquina'], peitoInc: ['supino-inclinado', 'supino-inclinado-barra'], peitoIso: ['voador', 'crossover', 'crucifixo-halteres'],
  ombroC: ['desenvolvimento', 'desenvolvimento-barra', 'desenvolvimento-maquina'], ombroIso: ['elevacao-lateral', 'elevacao-lateral-polia'],
  triceps: ['triceps-overhead-polia', 'triceps-pulley', 'triceps-frances', 'triceps-testa', 'mergulho'],
  costasV: ['barra-fixa', 'puxada-alta', 'puxada-neutra'], costasH: ['remada', 'remada-cavalinho', 'remada-maquina', 'remada-baixa'], postOmbro: ['crucifixo-inverso', 'face-pull'],
  biceps: ['rosca-direta', 'rosca-inclinada', 'rosca-martelo', 'rosca-alternada', 'rosca-scott'],
  quadC: ['agachamento', 'hack-smith', 'leg-press', 'bulgaro'], postC: ['stiff', 'stiff-unilateral'], gluteo: ['elevacao-pelvica'],
  quadIso: ['extensora', 'afundo'], postIso: ['flexora-sentada', 'flexora', 'stiff-unilateral'], pant: ['panturrilha', 'panturrilha-leg-press', 'panturrilha-sentado'],
  core: ['abdominal', 'elevacao-pernas', 'prancha', 'pallof'],
};
const SESSOES = {
  push:  { foco: 'Peito, ombro e tríceps', s: ['peitoC', 'ombroC', 'peitoInc', 'ombroIso', 'triceps', 'triceps', 'peitoIso'] },
  pull:  { foco: 'Costas e bíceps',        s: ['costasV', 'costasH', 'costasH', 'postOmbro', 'biceps', 'biceps', 'core'] },
  legs:  { foco: 'Pernas e core',          s: ['quadC', 'postC', 'quadIso', 'postIso', 'pant', 'core', 'gluteo'] },
  upper: { foco: 'Superiores',             s: ['peitoC', 'costasH', 'ombroC', 'costasV', 'ombroIso', 'biceps', 'triceps'] },
  lower: { foco: 'Inferiores e core',      s: ['quadC', 'postC', 'gluteo', 'quadIso', 'postIso', 'pant', 'core'] },
  full:  { foco: 'Corpo inteiro',          s: ['quadC', 'peitoC', 'costasH', 'postC', 'ombroC', 'costasV', 'core'] },
};
const DIVISOES = {
  2: { nome: 'AB · corpo inteiro', s: ['full', 'full'], txt: 'Dois treinos de corpo inteiro, alternando exercícios.' },
  3: { nome: 'ABC · empurrar, puxar, pernas', s: ['push', 'pull', 'legs'], txt: 'Empurrar (peito, ombro, tríceps), puxar (costas, bíceps) e pernas.' },
  4: { nome: 'ABCD · superiores e inferiores', s: ['upper', 'lower', 'upper', 'lower'], txt: 'Superiores e inferiores, duas vezes cada, com variações.' },
  5: { nome: 'ABCDE · híbrido', s: ['push', 'pull', 'legs', 'upper', 'lower'], txt: 'Empurrar, puxar, pernas, depois superiores e inferiores.' },
};
const EX_POR_TEMPO = { 35: 4, 50: 6, 65: 7 };
function gerarPlano(){
  const div = DIVISOES[gen.dias];
  const n = EX_POR_TEMPO[gen.tempo];
  const usadosPlano = new Set();
  const treinos = div.s.map(tipo => {
    const sess = SESSOES[tipo];
    const usados = new Set(); const ex = [];
    for(const slot of sess.s){
      if(ex.length >= n) break;
      const cands = SLOTS[slot].filter(id => gen.eq === 'completa' || BIB_ID[id].eq === 'b').filter(id => !usados.has(id));
      if(!cands.length) continue;
      const id = cands.find(c => !usadosPlano.has(c)) || cands[0];
      usados.add(id); usadosPlano.add(id);
      const e = exDaBib(id);
      if(gen.tempo === 35 && BIB_ID[id].k === 'i') e.series = 2;
      ex.push(e);
    }
    return { foco: sess.foco, ex };
  });
  ed = { id: null, nome: div.nome, novo: true, treinos };
  aba = 'editor';
}
function telaGerador(){
  const op = (campo, vals, rot) => `<div class="gen-bloco"><p class="lb">${rot}</p><div class="chips">${
    vals.map(([v, t]) => `<button type="button" class="chip ${gen[campo] === v ? 'on' : ''}" aria-pressed="${gen[campo] === v}" data-gen="${campo}" data-v="${v}">${t}</button>`).join('')}</div></div>`;
  const div = DIVISOES[gen.dias];
  return cab('Novo plano automático', 'Gerador') +
    `<div class="sec"><span>Sua rotina</span></div>
    <div class="card">
      ${op('dias', [[2, '2 dias'], [3, '3 dias'], [4, '4 dias'], [5, '5 dias']], 'Dias de academia por semana')}
      <div style="height:14px"></div>
      ${op('tempo', [[35, '~35 min'], [50, '~50 min'], [65, '~65 min']], 'Tempo por treino')}
      <div style="height:14px"></div>
      ${op('eq', [['completa', 'Completa'], ['basica', 'Básica (pesos livres)']], 'Academia')}
    </div>
    <div class="sec"><span>Divisão</span><span>${EX_POR_TEMPO[gen.tempo]} exercícios por treino</span></div>
    <div class="card"><p style="font-weight:600">${div.nome}</p><p class="split">${div.txt} Compostos primeiro, 2–3 séries perto da falha.</p></div>
    <button type="button" class="btn" data-acao="gerar">Gerar e revisar</button>
    <div class="acoes"><button type="button" class="lnk" data-acao="voltar-plano">Cancelar</button></div>`;
}

/* =========================================================
   COMPARTILHAR (imagem 1080×1920, formato story)
   ========================================================= */
async function gerarImagem(s){
  const W = 1080, H = 1920, P = 96;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const cs = getComputedStyle(document.documentElement);
  const v = n => cs.getPropertyValue(n).trim();
  const D = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, Arial, sans-serif', M = D, I = D;
  const esp = px => { if('letterSpacing' in x) x.letterSpacing = px + 'px'; };
  const rr = (X, Y, w, h, r) => { x.beginPath(); if(x.roundRect) x.roundRect(X, Y, w, h, r); else x.rect(X, Y, w, h); };
  const caber = (txt, peso, tam, max, fam) => { let t = tam; do{ x.font = `${peso} ${t}px ${fam}`; t -= 4; } while(x.measureText(txt).width > max && t > 40); };
  const cortar = (txt, max) => { if(x.measureText(txt).width <= max) return txt; while(txt.length && x.measureText(txt + '…').width > max) txt = txt.slice(0, -1); return txt + '…'; };

  x.fillStyle = v('--bg'); x.fillRect(0, 0, W, H);
  // moldura
  x.strokeStyle = v('--rule'); x.lineWidth = 2; rr(40, 40, W - 80, H - 80, 28); x.stroke();

  // marca
  x.textBaseline = 'alphabetic'; esp(1);
  esp(-3); x.font = `800 92px ${D}`; x.fillStyle = v('--ink'); x.fillText('Treino', P, 230);
  const w1 = x.measureText('Treino').width; x.fillStyle = v('--brand'); x.fillText('Hoje', P + w1, 230);

  // carimbo da data
  const d = new Date(s.data);
  const cx = W - P - 168, cy = 110, cw = 168, ch = 200;
  x.fillStyle = v('--surface'); rr(cx, cy, cw, ch, 16); x.fill();
  x.strokeStyle = v('--line'); x.lineWidth = 2; x.stroke();
  x.save(); rr(cx, cy, cw, ch, 16); x.clip();
  x.fillStyle = v('--ink'); x.fillRect(cx, cy, cw, 52); x.restore();
  x.textAlign = 'center'; esp(6);
  x.font = `600 26px ${M}`; x.fillStyle = v('--bg'); x.fillText(d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase(), cx + cw / 2, cy + 37);
  esp(-3); x.font = `700 96px ${D}`; x.fillStyle = v('--ink'); x.fillText(String(d.getDate()), cx + cw / 2, cy + 150);
  esp(3); x.font = `500 24px ${M}`; x.fillStyle = v('--muted'); x.fillText(d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').toUpperCase(), cx + cw / 2, cy + 186);
  x.textAlign = 'left';

  // linha tracejada
  x.strokeStyle = v('--rule'); x.lineWidth = 2; x.setLineDash([10, 10]);
  x.beginPath(); x.moveTo(P, 380); x.lineTo(W - P, 380); x.stroke(); x.setLineDash([]);

  const ts = tituloSessao(s);
  const corrida = s.tipo === 'corrida';
  esp(3); x.font = `600 30px ${M}`; x.fillStyle = v('--brand');
  x.fillText(corrida ? 'CORRIDA CONCLUÍDA' : 'TREINO CONCLUÍDO', P, 480);
  esp(-6); caber(ts.nome, 800, 200, W - 2 * P, D); x.fillStyle = v('--ink'); x.fillText(ts.nome, P, 690);
  esp(-1); caber(corrida ? 'Cardio' : ts.foco, 600, 60, W - 2 * P, D); x.fillStyle = v('--muted'); x.fillText(corrida ? 'Cardio' : ts.foco, P, 790);

  // números
  let stats;
  if(corrida){
    const cr = s.corrida || {}; const p = pace(num(cr.km), num(cr.min));
    stats = [[cr.km ? fmtNum(num(cr.km)) : '—', 'KM'], [cr.min ? fmtNum(num(cr.min)) : '—', 'MINUTOS'], [p || '—', 'PACE /KM']];
  } else {
    const sets = Object.values(s.ex || {}).flat();
    const vol = sets.reduce((a, z) => a + (num(z.kg) || 0) * (num(z.reps) || 0), 0);
    stats = [[String(Object.keys(s.ex || {}).length), 'EXERCÍCIOS'], [String(sets.length), 'SÉRIES'], [vol ? fmtMil(vol) : '—', 'KG DE VOLUME']];
  }
  const gap = 24, bw = (W - 2 * P - 2 * gap) / 3, by = 880, bh = 230;
  stats.forEach(([val, lab], i) => {
    const bx = P + i * (bw + gap);
    x.fillStyle = v('--surface'); rr(bx, by, bw, bh, 20); x.fill(); x.strokeStyle = v('--line'); x.lineWidth = 2; x.stroke();
    esp(-3); caber(val, 700, 100, bw - 48, D); x.fillStyle = v('--ink'); x.fillText(val, bx + 28, by + 138);
    esp(3); x.font = `500 24px ${M}`; x.fillStyle = v('--muted'); x.fillText(lab, bx + 28, by + 192);
  });

  // lista
  let y = 1210;
  if(corrida){
    esp(4); x.font = `500 26px ${M}`; x.fillStyle = v('--muted'); x.fillText('ESFORÇO', P, y);
    esp(-3); x.font = `800 88px ${D}`; x.fillStyle = v('--brand'); x.fillText((s.corrida || {}).sens || '—', P, y + 110);
  } else {
    esp(4); x.font = `500 26px ${M}`; x.fillStyle = v('--muted');
    x.fillText('EXERCÍCIO', P, y); x.textAlign = 'right'; x.fillText('MELHOR SÉRIE', W - P, y); x.textAlign = 'left';
    y += 30;
    const entradas = Object.entries(s.ex || {});
    const caberN = Math.floor((H - 220 - y) / 88);
    const mostrar = entradas.length > caberN ? entradas.slice(0, caberN - 1) : entradas;
    for(const [id, sets] of mostrar){
      x.strokeStyle = v('--line'); x.lineWidth = 2; x.beginPath(); x.moveTo(P, y); x.lineTo(W - P, y); x.stroke();
      const b = melhorSerie(sets);
      const txt = ehCardio(id) ? sets.map(z => `${z.reps} min` + (num(z.kg) ? ` · ${fmtNum(num(z.kg))} km` : '')).join(' + ') : b ? (b.kg ? `${fmtNum(b.kg)} kg × ${b.r}` : `${b.r} reps`) : '—';
      esp(0); x.font = `600 34px ${M}`; x.fillStyle = v('--brand'); x.textAlign = 'right'; x.fillText(txt, W - P, y + 58);
      const wTxt = x.measureText(txt).width; x.textAlign = 'left';
      x.font = `600 38px ${I}`; x.fillStyle = v('--ink'); x.fillText(cortar(nomeEx(id), W - 2 * P - wTxt - 40), P, y + 58);
      y += 88;
    }
    if(mostrar.length < entradas.length){
      x.font = `500 30px ${M}`; x.fillStyle = v('--muted'); x.fillText(`+ ${entradas.length - mostrar.length} exercícios`, P, y + 54);
    }
  }

  // rodapé
  esp(4); x.font = `500 24px ${M}`; x.fillStyle = v('--muted');
  x.fillText('TREINOHOJE', P, H - 110);
  x.textAlign = 'right'; x.fillText(d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/\./g, '').toUpperCase(), W - P, H - 110);
  x.textAlign = 'left';

  return new Promise(r => c.toBlob(r, 'image/png'));
}
async function compartilhar(id){
  const s = db.sessoes.find(x => String(x.id) === String(id)); if(!s) return;
  let blob = imgCache && imgCache.id === s.id ? imgCache.blob : null;
  if(!blob){ toast('Gerando imagem…'); blob = await gerarImagem(s); }
  if(!blob){ toast('Não deu para gerar a imagem'); return; }
  const file = new File([blob], `treinohoje-${s.data.slice(0, 10)}.png`, { type: 'image/png' });
  if(navigator.canShare && navigator.canShare({ files: [file] })){
    try{ await navigator.share({ files: [file], title: 'TreinoHoje' }); }catch(e){ if(e && e.name === 'NotAllowedError'){ toast('Toque de novo para compartilhar'); } }
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Imagem salva');
  }
}

/* =========================================================
   RENDER + EVENTOS
   ========================================================= */
const NV_IC = {
  ok:  ['Sincronizado', '<path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/><path d="M9.5 13.5l2 2 3.5-3.5"/>'],
  env: ['Enviando…', '<path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/><path d="M12 16v-5m-2 2l2-2 2 2"/>'],
  off: ['Sem internet: salvo neste aparelho, envia quando voltar', '<path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/><path d="M5 5l14 14"/>'],
  erro:['Não sincronizou: toque para ver', '<path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/><path d="M12 10.5v3.5M12 16.2v.1"/>'],
  sem: ['Só neste aparelho: toque para criar conta', '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>'],
};
window.atualizarNuvemIcone = function(){
  const b = document.getElementById('nv-ic'); if(!b) return;
  const k = window.nuvemIcone ? nuvemIcone() : 'sem';
  b.className = 'nv-ic ' + k; b.setAttribute('aria-label', NV_IC[k][0]); b.title = NV_IC[k][0];
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${NV_IC[k][1]}</svg>`;
};
document.getElementById('nv-ic')?.addEventListener('click', () => {
  const sem = !window.nuvemIcone || nuvemIcone() === 'sem';
  aba = 'plano'; planoSecao = 'ajustes'; ed = null; me = null; render(); window.scrollTo(0, 0);
  setTimeout(() => { if(sem) document.querySelector('[data-nuvem="abrir"]')?.click(); setTimeout(() => document.getElementById('nuvem-box')?.scrollIntoView({ block: 'start' }), 50); }, 0);
});
addEventListener('online', () => atualizarNuvemIcone()); addEventListener('offline', () => atualizarNuvemIcone());
/* barra fina de progresso presa no topo depois que a faixa do treino sai da tela */
function checarFixo(){ const b = document.querySelector('.tr-banda'); document.body.classList.toggle('tr-rolou', !!(b && document.querySelector('.tr-fixo') && b.getBoundingClientRect().bottom < 0)); }
addEventListener('scroll', checarFixo, { passive: true });
function render(){
  atualizarNuvemIcone();
  const telas = { inicio: telaHome, hoje: telaHoje, montar: telaMontar, historico: telaHistorico, plano: telaPlano, editor: telaEditor, gerador: telaGerador, metas: telaMetas };
  let html = telas[aba]() + (fichaAberta ? folhaFicha(fichaAberta) : '');
  if(pesoAberto && !html.includes('folha-fundo')) html += folhaPeso();
  if(concluido && !html.includes('folha-fundo')) html += folhaConcluido(concluido);
  if(instalarAberto && !html.includes('folha-fundo')) html += folhaInstalar(true);
  $('#app').innerHTML = html;
  /* na aba Treino, o topo do app pega a cor do treino do dia (no celular) */
  const tb = aba === 'hoje' && tipoAtual(); document.body.classList.toggle('banda', !!tb);
  document.body.classList.toggle('sem-menu', !db.configurado && aba === 'inicio');
  if(tb){ const [a1, a2] = tomDe(tb); document.body.style.setProperty('--t1', a1); document.body.style.setProperty('--t2', a2); }
  const navAba = (aba === 'editor' || aba === 'gerador' || aba === 'metas') ? 'plano' : aba === 'montar' ? 'inicio' : aba;
  document.querySelectorAll('nav.menu button').forEach(b => {
    const on = b.dataset.aba === navAba;
    b.classList.toggle('on', on);
    if(on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const ib = $('#instalarBox'); if(ib) ib.style.display = pedidoInstalar ? 'inline-flex' : 'none';
  gerirTela();
  checarFixo();
}

/* tema */
const TEMA_ESCOLHIDO = 'treinohoje:temaEscolhido';
function tema(){
  try{
    const t = localStorage.getItem(TEMA_KEY);
    if(localStorage.getItem(TEMA_ESCOLHIDO) && ['claro', 'escuro', 'auto'].includes(t)) return t;
  }catch(e){}
  return 'escuro';
}
const mqEscuro = matchMedia('(prefers-color-scheme: dark)');
function aplicarTema(t){
  const real = t === 'auto' ? (mqEscuro.matches ? 'escuro' : 'claro') : t;
  document.documentElement.dataset.theme = real;
  $('#themeColor').setAttribute('content', real === 'escuro' ? '#0f0f0e' : '#f4f3ef');
  document.querySelectorAll('.tema button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tema === t)));
}
mqEscuro.addEventListener?.('change', () => { if(tema() === 'auto') aplicarTema('auto'); });
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-tema]');
  if(b){ aplicarTema(b.dataset.tema); try{ localStorage.setItem(TEMA_KEY, b.dataset.tema); localStorage.setItem(TEMA_ESCOLHIDO, '1'); }catch(e){} }
});

document.querySelector('nav.menu').addEventListener('click', e => {
  const b = e.target.closest('button[data-aba]'); if(!b) return;
  if((aba === 'editor') && !confirm('Sair do editor sem salvar?')) return;
  metasEditando = false; maisAberto = false; if(aba === 'montar') mont = null; if(b.dataset.aba === 'historico'){ histEx = null; histTodos = false; histRegs = 8; }
  aba = b.dataset.aba; ed = null; me = null; trocando = null; fichaAberta = null; edReg = null; render(); window.scrollTo(0, 0);
});

$('#app').addEventListener('input', e => {
  const el = e.target;
  if(el.dataset.peso && pesoAberto){ pesoAberto[el.dataset.peso] = el.value.trim(); return; }
  if(el.dataset.ex && !el.dataset.er){
    const t = tipoAtual();
    const rd = rascunho(t);
    const e = exerciciosDoDia(t).find(x => x.id === el.dataset.ex);
    const sets = setsDe(rd, e);
    sets[+el.dataset.i][el.dataset.f] = el.value.trim();
    digitado[e.id + ':' + el.dataset.i] = true;
    rd.editado = Date.now(); rd.dataReg = dataRetro();
    save();
    const row = el.closest('.set');
    if(row){
      const ok = sets[+el.dataset.i].reps !== '';
      row.classList.toggle('ok', ok);
      row.querySelector('.chk')?.setAttribute('aria-pressed', String(ok));
    }
    atualizarBarra(t);
  } else if(el.dataset.run){
    db.rascunhos.corrida[el.dataset.run] = el.value.trim(); save();
    const p = pace(num(db.rascunhos.corrida.km), num(db.rascunhos.corrida.min));
    $('#pace').innerHTML = `Pace <b>${p ? p + ' /km' : '—'}</b>`;
  } else if(el.dataset.busca === 'troca'){
    buscaTxt = el.value;
    const lista = exerciciosDoDia(tipoAtual()); const e = lista.find(x => x.orig === el.dataset.orig);
    const box = $('#troca-res'); if(box && e) box.innerHTML = resultadosTroca(e, lista, buscaTxt);
  } else if(el.dataset.busca === 'mont' && mont){
    montBusca = el.value; const box = $('#mont-res'); if(box) box.innerHTML = montResultados();
  } else if(el.id === 'mont-nome' && mont){
    mont.nome = el.value;
  } else if(el.id === 'livre-nome'){
    const rd = db.rascunhos[rascKey(LIVRE)]; if(rd){ rd.nome = el.value; rd.editado = Date.now(); save(); }
  } else if(el.dataset.busca === 'hoje'){
    buscaTxt = el.value;
    const box = $('#hoje-res'); if(box) box.innerHTML = resultadosHoje(tipoAtual(), buscaTxt);
  } else if(el.dataset.busca === 'ed' && ed){
    const box = $('#ed-res-' + el.dataset.ti); if(box) box.innerHTML = resultadosEditor(+el.dataset.ti, el.value);
  } else if(el.dataset.er && edReg){
    const f = el.dataset.er;
    if(f === 'dia') edReg.dia = el.value;
    else if(f === 'km' || f === 'min') edReg.corrida[f] = el.value.trim();
    else edReg.ex[el.dataset.ex][+el.dataset.i][f] = el.value.trim();
  } else if(el.dataset.retro){
    retroData = el.value;
    if(retroData > diaISO()) retroData = diaISO();
    const p = el.parentElement.querySelector('.cs');
    if(p) p.innerHTML = retroData && retroData !== diaISO() ? `Escolha o treino acima: ele será registrado em <b>${fmtDia(retroData)}</b>.` : 'Escolha a data e depois o treino acima.';
  } else if(el.dataset.mf && me){
    me.form[el.dataset.mf] = el.value;
  } else if(el.dataset.pe && ed){
    const f = el.dataset.pe, ti = +el.dataset.ti, ei = +el.dataset.ei;
    if(f === 'nome') ed.nome = el.value;
    else if(f === 'foco') ed.treinos[ti].foco = el.value;
    else if(f === 'series') ed.treinos[ti].ex[ei].series = el.value;
    else if(f === 'rmin') ed.treinos[ti].ex[ei].reps[0] = el.value;
    else if(f === 'rmax') ed.treinos[ti].ex[ei].reps[1] = el.value;
    else if(f === 'outroNome') ed.outroNome = el.value;
  }
});

$('#app').addEventListener('change', e => {
  const avOff = e.target.dataset?.avOff;
  if(avOff){ db.avisosOff = db.avisosOff || {}; if(e.target.checked) delete db.avisosOff[avOff]; else db.avisosOff[avOff] = true; save(); return; }
  const el = e.target;
  if(el.id === 'plano-ativo'){ db.planoAtivo = el.value; db.configurado = true; limparEscolha(); save(); render(); toast('Plano ativado'); return; }
  if(el.id === 'dash-ex'){ dashEx = el.value; render(); return; }
  if(el.dataset.retro){ retroData = el.value > diaISO() ? diaISO() : el.value; render(); return; }
  if(el.dataset.mf && me){ me.form[el.dataset.mf] = el.value; return; }
  if(el.dataset.addEx != null && ed){
    const ti = +el.dataset.addEx; const v = el.value;
    if(!v) return;
    if(v === '__outro'){ ed.outro = ti; ed.outroNome = ''; render(); setTimeout(() => $('#outro-nome')?.focus(), 0); return; }
    ed.treinos[ti].ex.push(exDaBib(v));
    render(); return;
  }
  if(el.id === 'arq' && el.files[0]){
    const r = new FileReader();
    r.onload = () => {
      try{
        const d = JSON.parse(r.result);
        if(!Array.isArray(d.sessoes)) throw 0;
        const okSessao = s => s && (typeof s.id === 'number' || typeof s.id === 'string') && !isNaN(new Date(s.data)) && typeof s.tipo === 'string' && /^[a-z0-9-]{1,12}$/i.test(s.tipo) &&
          (!s.ex || Object.keys(s.ex).every(k => /^[a-z0-9-]{1,60}$/i.test(k)));
        if(!d.sessoes.every(okSessao)) throw 0;
        if(d.planos){
          const okPlano = p => p && typeof p.nome === 'string' && Array.isArray(p.rotacao) && p.rotacao.length && p.treinos &&
            p.rotacao.every(k => p.treinos[k] && Array.isArray(p.treinos[k].ex) && p.treinos[k].ex.every(e => e && /^[a-z0-9-]{1,60}$/i.test(e.id) && e.nome && Array.isArray(e.reps)) && /^[a-z0-9-]{1,12}$/i.test(k));
          if(!Object.values(d.planos).every(okPlano)) throw 0;
        }
        if(!confirm(`Substituir os dados atuais por ${d.sessoes.length} registros do backup?`)) return;
        db.sessoes = d.sessoes.sort((a, b) => new Date(a.data) - new Date(b.data));
        if(d.metas) db.metas = Object.assign({ academia: 0, corrida: 0, kmMes: 0, cargas: [], leveSemanas: [], ocultarConvite: false }, d.metas);
        if(d.planos && Object.keys(d.planos).length){ db.planos = d.planos; db.planoAtivo = d.planos[d.planoAtivo] ? d.planoAtivo : Object.keys(d.planos)[0]; }
        save(); render(); toast('Backup importado');
      }catch(err){ toast('Arquivo inválido'); }
    };
    r.readAsText(el.files[0]);
  }
});

$('#app').addEventListener('click', e => {
  const pe = e.target.closest('[data-peso-edit]'); if(pe){ abrirPeso(pe.dataset.pesoEdit); return; }
  if(e.target.dataset && e.target.dataset.fecharFicha){ fichaAberta = null; render(); return; }
  const el = e.target.closest('button'); if(!el || el.disabled) return;
  if(el.dataset.ficha){ fichaAberta = el.dataset.ficha; render(); return; }
  if(el.dataset.acao === 'fechar-ficha'){ fichaAberta = null; render(); return; }
  if(el.dataset.avX || el.dataset.avDepois){
    db.avisosOcultos = db.avisosOcultos || {};
    if(el.dataset.avX) db.avisosOcultos[el.dataset.avX] = 'x'; else db.avisosOcultos[el.dataset.avDepois] = Date.now() + 3 * DIA;
    /* limpa ocultos antigos */
    const ks = Object.keys(db.avisosOcultos); if(ks.length > 60) ks.slice(0, ks.length - 60).forEach(k => delete db.avisosOcultos[k]);
    save(); render(); return;
  }
  if(el.dataset.montAdd && mont){
    const id = el.dataset.montAdd, i = mont.lista.findIndex(x => x.id === id);
    if(i >= 0) mont.lista.splice(i, 1); else mont.lista.push({ id, series: exDaBib(id).series === 1 ? 3 : exDaBib(id).series });
    render(); return;
  }
  if(el.dataset.montSer && mont){ const x = mont.lista[+el.dataset.montSer]; x.series = Math.max(1, Math.min(10, x.series + +el.dataset.d)); render(); return; }
  if(el.dataset.montTirar && mont){ mont.lista.splice(+el.dataset.montTirar, 1); render(); return; }
  if(el.dataset.montFiltro && mont){ montFiltro = el.dataset.montFiltro; const box = $('#mont-res'); if(box) box.innerHTML = montResultados();
    document.querySelectorAll('[data-mont-filtro]').forEach(b => { const on = b.dataset.montFiltro === montFiltro; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); return; }
  if(el.dataset.montRec && mont){ const l = (db.livres || []).filter(l => l.nome !== mont.nome || !mont.lista.length)[+el.dataset.montRec]; if(l){ mont.nome = l.nome; mont.lista = l.lista.map(x => ({ ...x })); } render(); return; }
  if(el.dataset.bv){ bvEscolha = el.dataset.bv; render(); return; }
  if(el.dataset.meta){
    const k = el.dataset.meta; db.metas[k] = Math.max(0, Math.min(7, (db.metas[k] || 0) + Number(el.dataset.delta)));
    metasEditando = true; save(); render(); document.querySelector(`[data-meta="${k}"][data-delta="${el.dataset.delta}"]`)?.focus(); return;
  }
  if(el.dataset.tipo){
    const continuar = el.dataset.home && emAndamento() && emAndamento().t === el.dataset.tipo;
    const novo = !continuar && (el.classList.contains('escolha') || el.dataset.home);
    escolherTipo(el.dataset.tipo, novo ? (retroAberto && retroData ? retroData : null) : undefined);
    aba = 'hoje'; render(); window.scrollTo(0, 0); return;
  }
  if(el.dataset.sens){ db.rascunhos.corrida.sens = db.rascunhos.corrida.sens === el.dataset.sens ? '' : el.dataset.sens; save(); render(); return; }
  if(el.dataset.visao){ visao = el.dataset.visao; mesOffset = 0; render(); return; }
  if(el.dataset.mes){ mesOffset = Math.min(0, mesOffset + +el.dataset.mes); render(); return; }
  if(el.dataset.share){ compartilhar(el.dataset.share); return; }
  if(el.dataset.analise){ exportarAnalise(el.dataset.analise); return; }
  if(el.dataset.ok){
    const t = tipoAtual(); if(!t) return;
    const rd = rascunho(t);
    const e = exerciciosDoDia(t).find(x => x.id === el.dataset.ok);
    const sets = setsDe(rd, e); const i = +el.dataset.i; const s = sets[i];
    const chave = e.id + ':' + i;
    /* no iPhone um toque às vezes chega duas vezes: ignora o segundo logo depois de marcar */
    if(marcadoEm[chave] && Date.now() - marcadoEm[chave] < 900) return;
    /* reps digitadas à mão: o ✓ confirma (não desmarca) */
    if(s.reps !== '' && digitado[chave]){
      delete digitado[chave]; recemMarcado = chave; marcadoEm[chave] = Date.now(); vibrar(12);
      if(completo(sets)){ abertos.delete(e.id); recemFechado = e.id; recemMarcado = null; }
      save(); render(); return;
    }
    if(s.reps !== ''){
      const antes = { ...s };
      sets[i] = { kg: s.kg, reps: '' }; rd.editado = Date.now(); save();
      desfazer = () => { const ss = setsDe(rascunho(t), exerciciosDoDia(t).find(x => x.id === e.id)); ss[i] = antes; rascunho(t).editado = Date.now(); save(); render(); };
      const row = el.closest('.set'); const ri = row?.querySelector('[data-f="reps"]');
      if(ri){ ri.value = ''; row.classList.remove('ok'); el.setAttribute('aria-pressed', 'false'); atualizarBarra(t); }
      else render();
      toast('Série desmarcada', 'Desfazer'); return;
    }
    {
      const ls = ultimo(e.id)?.sets[i] || (i > 0 && sets[i - 1].reps !== '' ? sets[i - 1] : null);
      const kg = s.kg || (ls ? String((voltaAtiva() && ultimo(e.id)?.sets[i] ? kgVolta(ls.kg) : ls.kg) || '').replace('.', ',') : '');
      const reps = ls ? ls.reps : '';
      if(!reps){ const inp = el.closest('.set').querySelector('[data-f="reps"]'); inp?.focus(); toast(ehCardio(e.id) ? 'Digite os minutos' : 'Digite as repetições'); return; }
      sets[i] = { kg, reps };
      rd.editado = Date.now(); rd.dataReg = dataRetro();
      recemMarcado = chave; marcadoEm[chave] = Date.now();
      vibrar(12);
      if(completo(sets)){ abertos.delete(e.id); recemFechado = e.id; recemMarcado = null; }
    }
    save(); render(); return;
  }
  if(el.dataset.abrir){ abertos.add(el.dataset.abrir); render(); return; }
  if(el.dataset.avulso){
    const t = tipoAtual(); const rd = rascunho(t);
    const id = el.dataset.avulso;
    if(addPlano){
      const tr = plano().treinos[t];
      if(!tr.ex.some(x => x.id === id)) tr.ex.push(exDaBib(id));
      rd.avulsos = rd.avulsos.filter(x => x !== id);
    } else if(!rd.avulsos.includes(id)) rd.avulsos.push(id);
    abertos.add(id); addHoje = false; buscaTxt = '';
    save(); render(); toast(addPlano ? `Adicionado ao Treino ${t}` : t === LIVRE ? 'Adicionado' : 'Adicionado só hoje'); addPlano = false; return;
  }
  if(el.dataset.tirar){
    const rd = rascunho(tipoAtual()); const id = el.dataset.tirar;
    rd.avulsos = rd.avulsos.filter(x => x !== id); delete rd.ex[id]; delete rd.extras[id];
    save(); render(); return;
  }
  if(el.dataset.trocar){ trocando = trocando === el.dataset.trocar ? null : el.dataset.trocar; buscaTxt = ''; addHoje = false; render(); return; }
  if(el.dataset.mais){
    const t = tipoAtual(); const rd = rascunho(t); const o = el.dataset.mais;
    rd.extras[o] = Math.min(5, (rd.extras[o] || 0) + 1);
    const ex = exerciciosDoDia(t).find(x => x.orig === o); if(ex) abertos.add(ex.id);
    save(); render(); return;
  }
  if(el.dataset.menos){
    const rd = rascunho(tipoAtual()); const o = el.dataset.menos;
    rd.extras[o] = Math.max(0, (rd.extras[o] || 0) - 1); if(!rd.extras[o]) delete rd.extras[o];
    save(); render(); return;
  }
  if(el.dataset.fixar){
    const t = tipoAtual(); const rd = rascunho(t); const orig = el.dataset.fixar; const alt = rd.trocas[orig];
    const tr = plano().treinos[t]; const idx = tr.ex.findIndex(x => x.id === orig); const b = BIB_ID[alt];
    if(!b || idx < 0) return;
    if(tr.ex.some(x => x.id === alt)){ toast('Esse exercício já está no treino'); return; }
    if(!confirm(`Trocar ${nomeEx(orig)} por ${b.nome} no Treino ${t} daqui pra frente?`)) return;
    tr.ex[idx] = { id: alt, nome: b.nome, series: tr.ex[idx].series, reps: [...tr.ex[idx].reps] };
    delete rd.trocas[orig];
    if(rd.extras[orig]){ rd.extras[alt] = rd.extras[orig]; delete rd.extras[orig]; }
    trocando = null; save(); render(); toast('Plano atualizado'); return;
  }
  if(el.dataset.addbusca && ed){
    const ti = +el.dataset.ti;
    ed.treinos[ti].ex.push(exDaBib(el.dataset.addbusca)); render();
    setTimeout(() => document.querySelector(`[data-busca="ed"][data-ti="${ti}"]`)?.focus({ preventScroll: true }), 0);
    return;
  }
  if(el.dataset.alt != null && el.dataset.orig){
    const rd = rascunho(tipoAtual());
    if(el.dataset.alt) rd.trocas[el.dataset.orig] = el.dataset.alt; else delete rd.trocas[el.dataset.orig];
    trocando = null; buscaTxt = ''; save(); render(); return;
  }
  if(el.dataset.ir){ if(el.dataset.hexIr){ histEx = el.dataset.hexIr; histRolagem = 0; } aba = el.dataset.ir === 'semana' ? 'historico' : el.dataset.ir; render(); window.scrollTo(0, 0); return; }
  if(el.dataset.vol){ volModo = el.dataset.vol; render(); return; }
  if(el.dataset.secao){ planoSecao = el.dataset.secao; render(); return; }
  if(el.dataset.modo){ dashModo = el.dataset.modo; render(); return; }
  if(el.dataset.hper){ histPer = el.dataset.hper; render(); return; }
  if(el.dataset.hmodo){ histModo = el.dataset.hmodo; render(); return; }
  if(el.dataset.hex){
    if(telaEstreita()){ if(!histEx) histRolagem = window.scrollY; histEx = el.dataset.hex; render(); window.scrollTo(0, 0); }
    else { histEx = el.dataset.hex; render(); document.querySelector('.hp-det')?.scrollIntoView({ block: 'nearest' }); }
    return;
  }
  if(el.dataset.hregs){ histRegs += 20; render(); return; }
  if(el.dataset.htodos){ histTodos = el.dataset.htodos === '1'; render(); if(!histTodos) document.querySelector('.hp-lista')?.scrollIntoView({ block: 'start' }); return; }
  if(el.dataset.hvoltar){ histEx = null; render(); window.scrollTo(0, telaEstreita() ? histRolagem : window.scrollY); return; }
  if(el.dataset.so){ soInstalar = el.dataset.so; render(); return; }
  if(el.dataset.step && me){
    const c = el.dataset.step, passo = c === 'kmMes' ? 5 : 1, max = c === 'kmMes' ? 500 : 7;
    me[c] = Math.min(max, Math.max(0, me[c] + passo * +el.dataset.d));
    if(c === 'academia' && !me.academia) me.leve = false;
    render(); return;
  }
  if(el.dataset.rmCarga != null && me){ me.cargas.splice(+el.dataset.rmCarga, 1); render(); return; }
  if(el.dataset.gen){ gen[el.dataset.gen] = isNaN(+el.dataset.v) ? el.dataset.v : +el.dataset.v; render(); return; }
  if(el.dataset.edreg){ const s = db.sessoes.find(x => String(x.id) === el.dataset.edreg); if(s){ abrirEdicao(s); render(); } return; }
  if(el.dataset.ersens && edReg){ edReg.corrida.sens = edReg.corrida.sens === el.dataset.ersens ? '' : el.dataset.ersens; render(); return; }
  if(el.dataset.erserie && edReg){ const l = edReg.ex[el.dataset.erserie]; const u = l[l.length - 1] || { kg: '', reps: '' }; l.push({ kg: u.kg, reps: '' }); render(); return; }
  if(el.dataset.del){
    if(confirm('Excluir este registro?')){ db.sessoes = db.sessoes.filter(s => String(s.id) !== el.dataset.del); (db.apagados = db.apagados || []).push(el.dataset.del); if(String(ultimaSalva) === el.dataset.del) ultimaSalva = null; save(); render(); }
    return;
  }
  if(el.dataset.ed && ed){
    const a = el.dataset.ed, ti = +el.dataset.ti, ei = +el.dataset.ei;
    const lista = ed.treinos[ti] && ed.treinos[ti].ex;
    if(a === 'up' && ei > 0) [lista[ei - 1], lista[ei]] = [lista[ei], lista[ei - 1]];
    if(a === 'down' && ei < lista.length - 1) [lista[ei + 1], lista[ei]] = [lista[ei], lista[ei + 1]];
    if(a === 'del') lista.splice(ei, 1);
    if(a === 'add-treino') ed.treinos.push({ foco: '', ex: [] });
    if(a === 'del-treino' && confirm(`Remover o treino ${LETRAS[ti]}?`)) ed.treinos.splice(ti, 1);
    if(a === 'add-outro'){
      const nome = (ed.outroNome || '').trim();
      if(!nome){ toast('Digite o nome do exercício'); return; }
      const slug = nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      ed.treinos[ti].ex.push({ id: 'custom-' + slug, nome, series: 2, reps: [8, 12] });
      ed.outro = null; ed.outroNome = '';
    }
    if(a === 'cancel-outro'){ ed.outro = null; ed.outroNome = ''; }
    if(a === 'criar'){ ed.outro = ti; ed.outroNome = (document.querySelector(`[data-busca="ed"][data-ti="${ti}"]`)?.value || '').trim(); render(); setTimeout(() => $('#outro-nome')?.focus(), 0); return; }
    if(a === 'salvar'){ salvarEditor(); return; }
    if(a === 'cancelar'){ ed = null; aba = 'plano'; render(); window.scrollTo(0, 0); return; }
    if(a === 'excluir'){
      if(!confirm(`Excluir o plano "${ed.nome}"? Os registros continuam no histórico.`)) return;
      delete db.planos[ed.id];
      if(db.planoAtivo === ed.id) db.planoAtivo = Object.keys(db.planos)[0];
      ed = null; aba = 'plano'; limparEscolha(); save(); render(); toast('Plano excluído'); return;
    }
    render(); return;
  }
  const acao = el.dataset.acao;
  if(acao === 'concluir'){
    const t = el.dataset.t; const rd = rascunho(t); const ex = {};
    const listaDia = exerciciosDoDia(t);
    for(const e of listaDia){
      const feitos = setsDe(rd, e).filter(s => s.reps !== '').map(s => ({ kg: s.kg, reps: s.reps }));
      if(feitos.length) ex[e.id] = feitos;
    }
    if(!Object.keys(ex).length){ toast('Preencha ao menos uma série'); return; }
    const id = Date.now(); const rt = dataRetro();
    const previstoDia = previstoDe(listaDia);
    db.sessoes.push({ id, data: (rt ? dataDeISO(rt) : new Date()).toISOString(), tipo: t, planoId: db.planoAtivo, nome: t === LIVRE ? nomeLivre(rd) : 'Treino ' + t, foco: treinoDe(t).foco, ex, previsto: previstoDia });
    concAnim = Object.entries(previstoDia).every(([k, p]) => (ex[k] || []).length >= p.series); concNovo = true;
    ordenarSessoes();
    db.desfazer = { id, rk: rascKey(t), rascunho: clone(rd), tipo: t, retro: rt, em: Date.now() };
    retroAberto = false; retroData = '';
    delete db.rascunhos[rascKey(t)]; limparEscolha(); abertos.clear(); trocando = null; addHoje = false; ultimaSalva = id; concluido = id; aba = 'inicio';
    vibrar([12, 50, 12]); save(); render(); window.scrollTo(0, 0); prepararImagem(id);
  }
  if(acao === 'concluir-corrida'){
    const rd = db.rascunhos.corrida;
    if(!num(rd.km)){ toast('Informe a distância'); return; }
    const id = Date.now(); const rt = dataRetro();
    db.sessoes.push({ id, data: (rt ? dataDeISO(rt) : new Date()).toISOString(), tipo: 'corrida', corrida: { ...rd } }); concNovo = true;
    ordenarSessoes();
    db.desfazer = { id, rk: 'corrida', rascunho: clone(rd), tipo: 'corrida', retro: rt, em: Date.now() };
    retroAberto = false; retroData = '';
    delete db.rascunhos.corrida; limparEscolha(); ultimaSalva = id; concluido = id; aba = 'inicio';
    vibrar([12, 50, 12]); save(); render(); window.scrollTo(0, 0); prepararImagem(id);
  }
  if(acao === 'desfazer' && db.desfazer){
    const d = db.desfazer;
    db.sessoes = db.sessoes.filter(s => s.id !== d.id);
    db.rascunhos[d.rk] = d.rascunho; escolherTipo(d.tipo, d.retro || null);
    db.desfazer = null; ultimaSalva = null; concluido = null; save(); render(); window.scrollTo(0, 0); toast('Registro desfeito');
  }
  if(acao === 'er-salvar' && edReg){ salvarRegistro(); return; }
  if(acao === 'er-cancelar'){ edReg = null; render(); return; }
  if(acao === 'bv-continuar'){
    if(bvEscolha === 'pronto'){ db.configurado = true; save(); render(); window.scrollTo(0, 0); toast('Plano pronto. Bom treino!'); return; }
    if(bvEscolha === 'gerar'){ aba = 'gerador'; render(); window.scrollTo(0, 0); return; }
    abrirEditor(null); render(); window.scrollTo(0, 0); return;
  }
  if(acao === 'bv-entrar'){ aba = 'plano'; planoSecao = 'ajustes'; render(); window.scrollTo(0, 0); setTimeout(() => { const b = document.querySelector('[data-nuvem="abrir"]'); if(b){ b.click(); setTimeout(() => document.getElementById('nuvem-box')?.scrollIntoView({ block: 'start' }), 50); } }, 0); return; }
  if(acao === 'sumico-off'){ db.sumicoOff = el.dataset.id; save(); render(); return; }
  if(acao === 'volta-90'){ const ac = academia(), ult = ac[ac.length - 1], d = ult ? diasEntre(ult.data, new Date()) : 0, f = fatorVolta(d), menos = d >= 42; db.volta = { dia: diaISO(), f, menos }; save(); render(); toast(`Cargas a ${pctVolta(f)}${menos ? ' e 1 série a menos' : ''} só hoje`); return; }
  if(acao === 'ver-hist'){ aba = 'historico'; histEx = null; render(); window.scrollTo(0, 0); return; }
  if(acao === 'metas-editar'){ metasEditando = true; render(); return; }
  if(acao === 'metas-pronto'){ metasEditando = false; render(); return; }
  if(acao === 'mais'){ maisAberto = true; render(); return; }
  if(acao === 'peso-novo'){ abrirPeso(); return; }
  if(acao === 'peso-salvar'){ salvarPeso(); return; }
  if(acao === 'peso-apagar'){ apagarPeso(); return; }
  if(acao === 'peso-todos'){ pesoTodos = !pesoTodos; render(); return; }
  if(acao === 'livre-montar'){
    maisAberto = false; montBusca = ''; montFiltro = 'tudo';
    const rd = db.rascunhos[rascKey(LIVRE)];
    mont = rd && !rascunhoVencido(rd) && rd.avulsos?.length ? { nome: rd.nome || '', lista: rd.avulsos.map(id => ({ id, series: exDaBib(id).series + (rd.extras?.[id] || 0) })) } : { nome: '', lista: [] };
    aba = 'montar'; render(); window.scrollTo(0, 0); return;
  }
  if(acao === 'mont-cancelar'){ mont = null; aba = 'inicio'; render(); window.scrollTo(0, 0); return; }
  if(acao === 'mont-comecar'){ if(mont && mont.lista.length) montarComecar(); return; }
  if(acao === 'retro-abrir'){ maisAberto = false; aba = 'inicio'; retroAberto = true; const o = new Date(); o.setDate(o.getDate() - 1); retroData = diaISO(o); render(); window.scrollTo(0, 0); return; }
  if(acao === 'retro-dia'){ retroData = el.dataset.d; render(); return; }
  if(acao === 'retro-fechar'){ retroAberto = false; retroData = ''; render(); return; }
  if(acao === 'analise'){ analiseAberta = !analiseAberta; render(); return; }
  if(acao === 'add-plano'){ addPlano = !addPlano; render(); return; }
  if(acao === 'add-hoje'){ addHoje = !addHoje; addPlano = false; buscaTxt = ''; trocando = null; render(); if(addHoje) setTimeout(() => document.querySelector('[data-busca="hoje"]')?.focus({ preventScroll: true }), 0); return; }
  if(acao === 'retro-hoje'){ escolherTipo(tipoAtual(), null); retroAberto = false; retroData = ''; render(); return; }
  if(acao === 'adiar-backup'){ const x = new Date(); x.setDate(x.getDate() + 7); db.backupAdiadoAte = x.toISOString(); save(); render(); }
  if(acao === 'fechar-instalar'){ db.vistoInstalar = true; instalarAberto = false; save(); render(); }
  if(acao === 'como-instalar'){ instalarAberto = true; render(); }
  if(acao === 'fechar-banner'){ ultimaSalva = null; render(); }
  if(acao === 'conc-fechar'){ concluido = null; render(); return; }
  if(acao === 'conc-share'){ if(concluido) compartilhar(concluido); return; }
  if(acao === 'pl-vista'){ planoVista = el.dataset.v === 'galeria' ? 'galeria' : 'lista'; try{ localStorage.setItem('th-plano-vista', planoVista); }catch(e){} render(); return; }
  if(acao === 'editar'){ abrirEditor(plano()); render(); window.scrollTo(0, 0); }
  if(acao === 'novo'){ abrirEditor(null); render(); window.scrollTo(0, 0); }
  if(acao === 'gerador'){ aba = 'gerador'; render(); window.scrollTo(0, 0); }
  if(acao === 'gerar'){ gerarPlano(); render(); window.scrollTo(0, 0); toast('Revise e salve o plano'); }
  if(acao === 'voltar-plano'){ aba = 'plano'; me = null; render(); window.scrollTo(0, 0); }
  if(acao === 'metas'){ abrirMetas(); render(); window.scrollTo(0, 0); }
  if(acao === 'ocultar-convite'){ db.metas.ocultarConvite = true; save(); render(); toast('Dá para definir metas depois em Plano'); }
  if(acao === 'leve' && me){ me.leve = !me.leve; render(); }
  if(acao === 'abrir-carga' && me){ me.form = { aberto: true, exId: '', kg: '', prazo: '', erro: false }; render(); }
  if(acao === 'cancelar-carga' && me){ me.form.aberto = false; render(); }
  if(acao === 'add-carga' && me){
    const kg = num(me.form.kg);
    if(!me.form.exId || !kg){ me.form.erro = true; render(); return; }
    me.cargas.push({ id: 'm' + Date.now().toString(36), exId: me.form.exId, nome: nomeEx(me.form.exId), kg, inicio: melhorCarga(me.form.exId), prazo: me.form.prazo || '' });
    me.form = { aberto: false, exId: '', kg: '', prazo: '', erro: false }; render();
  }
  if(acao === 'salvar-metas' && me){ salvarMetas(); }
  if(acao === 'exportar'){ exportarBackup(); return; }
  if(acao === 'importar') $('#arq').click();
  if(acao === 'instalar' && pedidoInstalar){ pedidoInstalar.prompt(); pedidoInstalar.userChoice.finally(() => { pedidoInstalar = null; render(); }); }
});

document.addEventListener('keydown', e => {
  if(e.key !== 'Escape') return;
  if(fichaAberta){ fichaAberta = null; render(); } else if(concluido){ concluido = null; render(); }
});
$('#app').addEventListener('click', e => { if(e.target.dataset && e.target.dataset.fundo === 'concluido'){ concluido = null; render(); } if(e.target.dataset && e.target.dataset.fundo === 'mais'){ maisAberto = false; render(); } if(e.target.dataset && e.target.dataset.fundo === 'peso'){ pesoAberto = null; render(); } });

/* atualiza a data ao voltar para o app num outro dia */
let escondidoEm = 0;
document.addEventListener('visibilitychange', () => {
  if(document.hidden) escondidoEm = Date.now();
  /* voltou depois de um tempo e não tem treino em andamento: abre na home */
  else if(escondidoEm && Date.now() - escondidoEm > 30 * 6e4 && !emAndamento() && aba === 'hoje') aba = 'inicio';
  if(!document.hidden && aba !== 'editor' && aba !== 'metas' && !document.activeElement?.matches('input,select')) render();
  else gerirTela();
  /* aba que fica aberta muito tempo (PC): ao voltar a ela, procura versão nova do app */
  if(!document.hidden && 'serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
});

/* app instalável */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedidoInstalar = e; if(aba === 'plano') render(); });
if('serviceWorker' in navigator && location.protocol.startsWith('http')){
  const tinhaControle = !!navigator.serviceWorker.controller;
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  /* aba aberta o dia todo no PC: procura versão nova a cada 20 min e ao focar a janela */
  const procurarVersao = () => navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
  setInterval(procurarVersao, 20 * 6e4);
  window.addEventListener('focus', procurarVersao);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if(!tinhaControle || document.getElementById('nova-versao')) return;
    /* sem nada em edição nem treino rolando: atualiza sozinho */
    const seguro = aba !== 'editor' && aba !== 'metas' && !document.activeElement?.matches('input,select,textarea') && !(typeof emAndamento === 'function' && emAndamento());
    if(seguro){ location.reload(); return; }
    const d = document.createElement('div');
    d.id = 'nova-versao'; d.className = 'nova-versao'; d.setAttribute('role', 'status');
    d.innerHTML = '<span>Nova versão do app disponível</span><button type="button" class="mini-btn">Atualizar</button>';
    d.querySelector('button').addEventListener('click', () => location.reload());
    document.body.appendChild(d);
  });
}

/* pede ao navegador para não apagar os dados por falta de uso */
try{
  if(navigator.storage && navigator.storage.persisted){
    navigator.storage.persisted().then(p => p ? true : (navigator.storage.persist ? navigator.storage.persist() : false))
      .then(r => { if(db.persistido !== !!r){ db.persistido = !!r; save(); } }).catch(() => {});
  }
}catch(e){}

aplicarTema(tema());
{ const n = salvarEsquecidos(); if(n) setTimeout(() => toast(n === 1 ? 'Treino não concluído foi salvo no Histórico' : `${n} treinos não concluídos salvos no Histórico`), 600); }
aba = emAndamento() ? 'hoje' : 'inicio';
render();
