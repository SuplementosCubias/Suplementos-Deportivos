/* app.js — interfaz del panel de control */
(function () {
  'use strict';

  const C = window.Calc, St = window.Store, CFG = window.CONFIG || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = C.num;
  const pad = (n) => String(n).padStart(2, '0');

  const fmtMoneda = new Intl.NumberFormat('en-US', { style: 'currency', currency: CFG.MONEDA || 'USD' });
  const money = (n) => { const v = C.r2(n || 0); return fmtMoneda.format(v === 0 ? 0 : v); };
  const pct = (x) => (num(x) * 100).toFixed(1).replace(/\.0$/, '') + '%';
  const entero = (n) => String(Math.round(num(n) * 100) / 100);
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const fechaCorta = (f) => { if (!f) return ''; const [y, m, d] = f.split('-'); return `${d}/${m}/${y}`; };
  const claseSigno = (n) => (C.r2(n) > 0 ? 'pos' : C.r2(n) < 0 ? 'neg' : '');
  const porNombre = (a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es');

  const CATEGORIAS_PROD = ['Proteína', 'Creatina', 'Pre-entreno', 'Aminoácidos / BCAA', 'Quemadores', 'Vitaminas y salud', 'Ganadores de peso', 'Accesorios', 'Otros'];
  const CANALES = ['WhatsApp', 'Instagram', 'Facebook', 'Sitio web', 'Presencial', 'Otro'];
  const METODOS = ['Efectivo', 'Transferencia', 'Tarjeta / link de pago', 'Contra entrega'];
  const CAT_GASTO = ['Publicidad', 'Envíos y transporte', 'Empaque', 'Comisiones y pasarela', 'Dominio y hosting', 'Impuestos y contabilidad', 'Herramientas', 'Otros'];
  const TIPOS_MOV = { aporte: 'Aporte de capital', retiro_utilidad: 'Retiro de utilidades', retiro_capital: 'Retiro de capital' };

  let S = null;
  let vista = 'resumen';
  let per = { tipo: 'mes', desde: '', hasta: '' };
  let fInv = { q: '', bajo: false };
  let fVen = '';

  /* =============== utilidades de interfaz =============== */
  function toast(msg, tipo) {
    const t = document.createElement('div');
    t.className = 'toast' + (tipo === 'error' ? ' error' : '');
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), tipo === 'error' ? 6000 : 2600);
  }

  async function run(fn) {
    try { return await fn(); }
    catch (e) { toast(e.message || String(e), 'error'); return undefined; }
  }

  const nuevo = (rec) => ({ id: St.uid(), creado: new Date().toISOString(), ...rec });
  const guardar = (col, rec) => St.guardar(col, rec);
  const prodPorId = (id) => S.productos.find((p) => p.id === id);
  const nombreProd = (id, resp) => (prodPorId(id) ? prodPorId(id).nombre : resp || '(producto eliminado)');

  function rango() {
    const t = new Date();
    const y = t.getFullYear(), m = t.getMonth();
    const f = (yy, mm, dd) => `${yy}-${pad(mm + 1)}-${pad(dd)}`;
    const ult = (yy, mm) => new Date(yy, mm + 1, 0).getDate();
    switch (per.tipo) {
      case 'mes': return [f(y, m, 1), f(y, m, ult(y, m))];
      case 'mes_ant': { const d = new Date(y, m - 1, 1); return [f(d.getFullYear(), d.getMonth(), 1), f(d.getFullYear(), d.getMonth(), ult(d.getFullYear(), d.getMonth()))]; }
      case '30d': { const d = new Date(y, m, t.getDate() - 29); return [f(d.getFullYear(), d.getMonth(), d.getDate()), hoy()]; }
      case 'trim': { const qm = Math.floor(m / 3) * 3; return [f(y, qm, 1), f(y, qm + 2, ult(y, qm + 2))]; }
      case 'anio': return [`${y}-01-01`, `${y}-12-31`];
      case 'custom': return [per.desde || null, per.hasta || null];
      default: return [null, null];
    }
  }
  const ETIQ_PER = { mes: 'este mes', mes_ant: 'el mes pasado', '30d': 'los últimos 30 días', trim: 'este trimestre', anio: 'este año', todo: 'todo el tiempo', custom: 'el rango elegido' };

  /* ---------- Modal ---------- */
  function cerrarModal() { const m = $('#modal'); if (m) m.remove(); }

  function abrirModal(o) {
    cerrarModal();
    const m = document.createElement('div');
    m.className = 'modal-fondo';
    m.id = 'modal';
    const botones = (o.botones || [{ txt: 'Guardar', val: 'guardar' }])
      .map((b, i, a) => `<button class="btn ${i === a.length - 1 ? 'primario' : ''}" type="submit" name="accion" value="${b.val}">${esc(b.txt)}</button>`).join('');
    const pie = o.onSubmit
      ? `<div class="modal-pie"><button class="btn" type="button" data-accion="cerrar-modal">Cancelar</button>${botones}</div>`
      : `<div class="modal-pie"><button class="btn" type="button" data-accion="cerrar-modal">Cerrar</button></div>`;
    m.innerHTML = `<div class="modal ${o.ancho ? 'ancho' : ''}" role="dialog" aria-modal="true" aria-label="${esc(o.titulo)}">
      <div class="modal-cab"><h3>${esc(o.titulo)}</h3><button type="button" class="icono" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
      <form class="modal-cuerpo" autocomplete="off">${o.cuerpo}${pie}</form></div>`;
    document.body.appendChild(m);
    const form = $('form', m);
    m.addEventListener('mousedown', (e) => { if (e.target === m) m.dataset.cierra = '1'; else delete m.dataset.cierra; });
    m.addEventListener('mouseup', (e) => { if (e.target === m && m.dataset.cierra) cerrarModal(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!o.onSubmit) return;
      const btn = e.submitter;
      if (btn) btn.disabled = true;
      try {
        const r = await o.onSubmit(new FormData(form), btn ? btn.value : 'guardar', form);
        if (r !== false) { cerrarModal(); render(); if (o.despues) o.despues(btn ? btn.value : 'guardar'); }
      } catch (err) { toast(err.message || String(err), 'error'); }
      if (btn) btn.disabled = false;
    });
    if (o.onReady) o.onReady(form);
    const primero = $('input:not([type=hidden]):not([type=checkbox]), select', form);
    if (primero && !o.sinFoco) primero.focus();
    return form;
  }

  const campo = (label, inner, extra = '') => `<label class="campo">${'<span>' + label + '</span>'}${inner}${extra}</label>`;
  const inp = (name, val, attrs = '') => `<input name="${name}" value="${esc(val == null ? '' : val)}" ${attrs}>`;
  const sel = (name, opts, val, attrs = '') =>
    `<select name="${name}" ${attrs}>${opts.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;

  /* =============== Resumen =============== */
  function chartBarras(serie) {
    const W = 640, H = 230, pl = 46, pr = 8, pt = 10, pb = 26;
    const vals = serie.flatMap((s) => [s.ventas, s.utilidad]);
    let max = Math.max(0, ...vals), min = Math.min(0, ...vals);
    if (max === 0 && min === 0) max = 1;
    const rg = max - min;
    const y = (v) => pt + (H - pt - pb) * (1 - (v - min) / rg);
    const corto = (v) => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(1).replace('.0', '') + 'k' : Math.round(v));
    let g = '';
    for (let i = 0; i <= 4; i++) {
      const v = min + (rg * i) / 4;
      g += `<line class="eje" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${corto(v)}</text>`;
    }
    const gw = (W - pl - pr) / serie.length;
    const bw = Math.min(26, gw * 0.3);
    serie.forEach((s, i) => {
      const cx = pl + gw * i + gw / 2;
      const barra = (v, x, cls) => {
        const y0 = y(0), y1 = y(v);
        return `<rect class="${cls}${v < 0 ? ' neg' : ''}" x="${x}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.max(1, Math.abs(y0 - y1))}" rx="3"><title>${esc(s.etiqueta)}: ${money(v)}</title></rect>`;
      };
      g += barra(s.ventas, cx - bw - 2, 'b-ventas') + barra(s.utilidad, cx + 2, 'b-util');
      g += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${esc(s.etiqueta)}</text>`;
    });
    g += `<line class="eje" x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}" style="stroke:var(--muted)"/>`;
    return `<div class="grafica"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ventas y utilidad por mes">${g}</svg>
      <div class="leyenda"><span><i style="background:var(--azul)"></i>Ventas netas</span><span><i style="background:var(--ac)"></i>Utilidad neta</span></div></div>`;
  }

  function vResumen() {
    const [d, h] = rango();
    const I = C.calcInventario(S);
    const p = C.calcPeriodo(S, d, h, I);
    const g = C.calcGlobal(S, I);
    const serie = C.serieMensual(S, 6, hoy(), I);
    const bajos = S.productos.filter((x) => x.activo !== false).map((x) => ({ x, i: I.inv[x.id] || { stock: 0 } }))
      .filter(({ x, i }) => i.stock <= num(x.minimo)).sort((a, b) => a.i.stock - b.i.stock);

    const kpi = (t, v, sub, cls = '') => `<div class="kpi"><span class="t">${t}</span><strong class="${cls}">${v}</strong><small>${sub || '&nbsp;'}</small></div>`;
    const maxCat = Math.max(1, ...Object.values(p.porCategoria));
    const cats = Object.entries(p.porCategoria).sort((a, b) => b[1] - a[1]);

    const aviso = St.modo() === 'local'
      ? `<div class="aviso"><b>Modo local:</b> tus datos se guardan solo en este navegador. Descarga un respaldo seguido (sección <a href="#respaldo">Respaldo</a>) o conecta Supabase para guardarlos en la nube.</div>` : '';
    const sinDatos = !S.productos.length
      ? `<div class="tarjeta" style="margin-bottom:12px"><h3>Empieza aquí</h3><p class="suave" style="margin:6px 0 12px">Registra tus productos con su stock y costo, y luego tus ventas. El panel calcula inventario, ganancias y reparto entre socios.</p><button class="btn primario" data-accion="nuevo-producto">Agregar primer producto</button></div>` : '';

    return `${aviso}${sinDatos}
      <div class="cab"><h2>Resumen de ${ETIQ_PER[per.tipo]}</h2></div>
      <div class="rejilla g-kpi">
        ${kpi('Ventas netas', money(p.ingresosNetos), `${p.numVentas} ${p.numVentas === 1 ? 'venta' : 'ventas'} · ${entero(p.unidades)} ${p.unidades === 1 ? 'unidad' : 'unidades'}`)}
        ${kpi('Utilidad bruta', money(p.utilidadBruta), 'Ventas − costo de lo vendido', claseSigno(p.utilidadBruta))}
        ${kpi('Gastos', money(p.gastosTotal + p.mermasTotal), p.mermasTotal ? `incluye ${money(p.mermasTotal)} de mermas` : 'Operativos del periodo')}
        ${kpi('Utilidad neta', money(p.utilidadNeta), `Margen ${pct(p.margen)}`, claseSigno(p.utilidadNeta))}
      </div>
      <div class="rejilla g-kpi">
        ${kpi('Valor del inventario', money(g.valorInventario), 'A costo promedio')}
        ${kpi('Por cobrar', money(g.porCobrar), 'Ventas pendientes de pago', g.porCobrar > 0 ? 'neg' : '')}
        ${kpi('Efectivo estimado', money(g.efectivo), g.aportes === 0 && g.comprasTotal > 0 ? 'Registra tu capital inicial en <a href="#socios">Socios</a>' : 'Según tus registros', g.efectivo < 0 ? 'neg' : '')}
        ${kpi('Patrimonio estimado', money(g.patrimonio), 'Aportes + utilidad − retiros')}
      </div>
      <div class="rejilla g-dos">
        <div class="tarjeta"><h3>Últimos 6 meses</h3>${chartBarras(serie)}</div>
        <div class="tarjeta"><h3>Stock bajo o agotado</h3>
          ${bajos.length ? `<ul class="lista-simple">${bajos.slice(0, 8).map(({ x, i }) => `<li><span>${esc(x.nombre)}</span><span class="${i.stock <= 0 ? 'neg' : ''}">${i.stock <= 0 ? 'Agotado' : i.stock + ' (mín. ' + entero(x.minimo) + ')'}</span></li>`).join('')}</ul>${bajos.length > 8 ? `<small>y ${bajos.length - 8} más en <a href="#inventario">Inventario</a></small>` : ''}`
            : '<p class="suave">Todo en orden por ahora.</p>'}
        </div>
      </div>
      <div class="rejilla g-dos">
        <div class="tarjeta"><h3>Productos con más utilidad</h3>
          ${p.topProductos.length ? `<ul class="lista-simple">${p.topProductos.slice(0, 5).map((t) => `<li><span>${esc(nombreProd(t.productoId, t.nombre))} <small>· ${entero(t.unidades)} u.</small></span><strong class="${claseSigno(t.utilidad)}">${money(t.utilidad)}</strong></li>`).join('')}</ul><small>Antes de devoluciones y gastos.</small>`
            : '<p class="suave">Sin ventas en este periodo.</p>'}
        </div>
        <div class="tarjeta"><h3>Gastos por categoría</h3>
          ${cats.length ? cats.map(([k, v]) => `<div class="barra-item"><div class="fila"><span>${esc(k)}</span><span class="num">${money(v)}</span></div><div class="barra"><span style="width:${(v / maxCat) * 100}%"></span></div></div>`).join('')
            : '<p class="suave">Sin gastos en este periodo.</p>'}
        </div>
      </div>`;
  }

  /* =============== Inventario =============== */
  function filasInv() {
    const I = C.calcInventario(S);
    const q = fInv.q.trim().toLowerCase();
    const lista = S.productos.slice().sort(porNombre).filter((p) => {
      const i = I.inv[p.id] || { stock: 0 };
      if (fInv.bajo && !(i.stock <= num(p.minimo))) return false;
      return !q || `${p.nombre} ${p.marca || ''} ${p.categoria || ''} ${p.sku || ''}`.toLowerCase().includes(q);
    });
    if (!lista.length) return `<div class="vacio">${S.productos.length ? 'Ningún producto coincide.' : 'Aún no hay productos. Agrega el primero.'}</div>`;
    let totalValor = 0;
    const filas = lista.map((p) => {
      const i = I.inv[p.id] || { stock: 0, costoProm: 0, valor: 0 };
      totalValor += i.valor || 0;
      const margen = num(p.precio) > 0 ? (num(p.precio) - i.costoProm) / num(p.precio) : 0;
      const estado = i.stock <= 0 ? '<span class="badge mal">Agotado</span>' : i.stock <= num(p.minimo) ? '<span class="badge warn">Bajo</span>' : '';
      return `<tr>
        <td><button class="nombre-prod" data-accion="historial" data-id="${p.id}">${esc(p.nombre)}</button>
          <div><small>${esc([p.marca, p.categoria].filter(Boolean).join(' · '))}${p.activo === false ? ' · archivado' : ''}</small></div></td>
        <td class="der">${entero(i.stock)} ${estado}<div><small>mín. ${entero(p.minimo)}</small></div></td>
        <td class="der">${money(i.costoProm)}</td>
        <td class="der">${money(p.precio)}</td>
        <td class="der ${claseSigno(margen)}">${num(p.precio) > 0 ? pct(margen) : '—'}</td>
        <td class="der">${money(i.valor || 0)}</td>
        <td class="acc"><button class="btn mini" data-accion="comprar-producto" data-id="${p.id}">Comprar</button><button class="btn mini" data-accion="ajustar" data-id="${p.id}">Ajustar</button><button class="btn mini" data-accion="editar-producto" data-id="${p.id}">Editar</button></td>
      </tr>`;
    }).join('');
    return `<div class="tabla-wrap"><table><thead><tr><th>Producto</th><th class="der">Stock</th><th class="der">Costo prom.</th><th class="der">Precio</th><th class="der">Margen</th><th class="der">Valor</th><th></th></tr></thead><tbody>${filas}</tbody>
      <tfoot><tr><td colspan="5">Valor total del inventario (lo que ves)</td><td class="der">${money(totalValor)}</td><td></td></tr></tfoot></table></div>`;
  }

  function vInventario() {
    return `<div class="cab"><h2>Inventario</h2><div class="acciones">
        <input class="buscador" id="bus-inv" type="search" placeholder="Buscar producto…" value="${esc(fInv.q)}">
        <label class="check"><input type="checkbox" id="chk-bajo" ${fInv.bajo ? 'checked' : ''}> Solo stock bajo</label>
        <button class="btn primario" data-accion="nuevo-producto">+ Producto</button></div></div>
      <div id="tabla-inv">${filasInv()}</div>
      <p class="suave" style="margin-top:10px"><small>El stock se calcula solo: compras − ventas + devoluciones reingresadas ± ajustes. Para sumar mercadería, usa <b>Comprar</b>.</small></p>`;
  }

  function productoModal(p) {
    const nuevoP = !p;
    p = p || {};
    return abrirModal({
      titulo: nuevoP ? 'Nuevo producto' : 'Editar producto',
      cuerpo: `
        ${campo('Nombre del producto', inp('nombre', p.nombre, 'required placeholder="Ej. Whey Protein 5 lb Chocolate"'))}
        <div class="fila-campos">
          ${campo('Marca', inp('marca', p.marca))}
          ${campo('Categoría', inp('categoria', p.categoria, 'list="cats-prod"') + `<datalist id="cats-prod">${CATEGORIAS_PROD.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`)}
          ${campo('Código / SKU', inp('sku', p.sku))}
        </div>
        <div class="fila-campos">
          ${campo('Precio de venta ($)', inp('precio', p.precio, 'type="number" step="0.01" min="0" required'))}
          ${campo('Avisar con stock de', inp('minimo', p.minimo == null ? 2 : p.minimo, 'type="number" step="1" min="0"'), '<small>o menos unidades</small>')}
        </div>
        ${nuevoP ? `<div class="fila-campos">
          ${campo('Stock inicial (unidades)', inp('stockInicial', '', 'type="number" step="1" min="0" placeholder="0"'))}
          ${campo('Costo por unidad ($)', inp('costoInicial', '', 'type="number" step="0.01" min="0"'), '<small>lo que te costó, con envío</small>')}
        </div>` : ''}
        ${campo('Notas', `<textarea name="notas">${esc(p.notas || '')}</textarea>`)}
        ${!nuevoP ? `<div class="check"><input type="checkbox" name="activo" id="chk-activo" ${p.activo === false ? '' : 'checked'}><label for="chk-activo">Producto activo (aparece al vender)</label></div>` : ''}
        ${!nuevoP ? `<div><button type="button" class="btn peligro mini" data-accion="eliminar-producto" data-id="${p.id}">Eliminar producto</button></div>` : ''}`,
      onSubmit: async (fd) => {
        const rec = { ...(p.id ? p : nuevo({})), nombre: fd.get('nombre').trim(), marca: fd.get('marca').trim(), categoria: fd.get('categoria').trim(), sku: fd.get('sku').trim(), precio: num(fd.get('precio')), minimo: num(fd.get('minimo')), notas: fd.get('notas').trim(), activo: nuevoP ? true : fd.get('activo') === 'on' };
        if (!rec.nombre) throw new Error('Escribe el nombre del producto.');
        const stockIni = num(fd.get('stockInicial'));
        if (nuevoP && stockIni > 0 && fd.get('costoInicial') === '') throw new Error('Indica cuánto te costó cada unidad del stock inicial.');
        await guardar('productos', rec);
        if (nuevoP && stockIni > 0) {
          const costo = num(fd.get('costoInicial'));
          await guardar('compras', nuevo({ fecha: hoy(), productoId: rec.id, cantidad: stockIni, costoBase: costo, extras: 0, costoUnit: costo, proveedor: 'Inventario inicial', notas: '' }));
        }
        toast('Producto guardado');
      },
    });
  }

  function historialModal(pid) {
    const p = prodPorId(pid);
    if (!p) return;
    const ev = [];
    S.compras.filter((c) => c.productoId === pid).forEach((c) => ev.push({ fecha: c.fecha, creado: c.creado, tipo: 'Compra', det: c.proveedor || '', q: num(c.cantidad), extra: `a ${money(c.costoUnit)} c/u` }));
    S.ventas.forEach((v) => (v.items || []).filter((i) => i.productoId === pid).forEach((i) => ev.push({ fecha: v.fecha, creado: v.creado, tipo: 'Venta', det: v.cliente || '', q: -num(i.cantidad), extra: `a ${money(i.precio)} c/u` })));
    S.devoluciones.filter((d) => d.productoId === pid && d.reingresa).forEach((d) => ev.push({ fecha: d.fecha, creado: d.creado, tipo: 'Devolución', det: d.motivo || '', q: num(d.cantidad), extra: '' }));
    S.ajustes.filter((a) => a.productoId === pid).forEach((a) => ev.push({ fecha: a.fecha, creado: a.creado, tipo: 'Ajuste', det: a.motivo || '', q: num(a.cantidad), extra: '', ajusteId: a.id }));
    ev.sort(C.ordenar);
    let saldo = 0;
    const filas = ev.map((e) => { saldo += e.q; return `<tr><td>${fechaCorta(e.fecha)}</td><td>${e.tipo}</td><td>${esc(e.det)} <small>${e.extra}</small></td><td class="der ${e.q < 0 ? 'neg' : 'pos'}">${e.q > 0 ? '+' : ''}${entero(e.q)}</td><td class="der">${entero(saldo)}</td><td class="acc">${e.ajusteId ? `<button type="button" class="btn mini peligro" data-accion="del-ajuste" data-id="${e.ajusteId}" data-prod="${pid}">Quitar</button>` : ''}</td></tr>`; }).reverse().join('');
    abrirModal({
      titulo: `Historial · ${p.nombre}`, ancho: true,
      cuerpo: ev.length ? `<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Movimiento</th><th>Detalle</th><th class="der">Cant.</th><th class="der">Saldo</th><th></th></tr></thead><tbody>${filas}</tbody></table></div>` : '<p class="suave">Este producto aún no tiene movimientos.</p>',
    });
  }

  function ajusteModal(pid) {
    const p = prodPorId(pid);
    const I = C.calcInventario(S);
    abrirModal({
      titulo: `Ajustar stock · ${p.nombre}`,
      cuerpo: `<p class="suave">Stock actual: <b>${entero((I.inv[pid] || { stock: 0 }).stock)}</b>. Usa números negativos para restar (ej. −2 por producto vencido o dañado).</p>
        <div class="fila-campos">
          ${campo('Fecha', inp('fecha', hoy(), 'type="date" required'))}
          ${campo('Cantidad (+ / −)', inp('cantidad', '', 'type="number" step="1" required placeholder="-2"'))}
        </div>
        ${campo('Motivo', sel('motivo', ['Producto vencido o dañado', 'Conteo físico', 'Regalo o muestra', 'Uso personal', 'Otro'], ''))}
        <small>Las salidas cuentan como merma: se restan de tu utilidad al costo promedio del producto.</small>`,
      onSubmit: async (fd) => {
        const q = num(fd.get('cantidad'));
        if (!q) throw new Error('La cantidad no puede ser 0.');
        await guardar('ajustes', nuevo({ fecha: fd.get('fecha'), productoId: pid, cantidad: q, motivo: fd.get('motivo') }));
        toast('Ajuste guardado');
      },
    });
  }

  /* =============== Compras =============== */
  function vCompras() {
    const [d, h] = rango();
    const lista = S.compras.filter((c) => C.enRango(c.fecha, d, h)).sort((a, b) => C.ordenar(b, a));
    const total = lista.reduce((s, c) => s + num(c.cantidad) * num(c.costoUnit), 0);
    return `<div class="cab"><h2>Compras de mercadería</h2><div class="acciones"><button class="btn primario" data-accion="nueva-compra">+ Compra</button></div></div>
      ${lista.length ? `<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Producto</th><th class="der">Cant.</th><th class="der">Costo c/u</th><th class="der">Total</th><th>Proveedor</th><th></th></tr></thead><tbody>
        ${lista.map((c) => `<tr><td>${fechaCorta(c.fecha)}</td><td>${esc(nombreProd(c.productoId))}</td><td class="der">${entero(c.cantidad)}</td><td class="der">${money(c.costoUnit)}</td><td class="der">${money(num(c.cantidad) * num(c.costoUnit))}</td><td>${esc(c.proveedor || '')}</td><td class="acc"><button class="btn mini" data-accion="editar-compra" data-id="${c.id}">Editar</button><button class="btn mini peligro" data-accion="eliminar-compra" data-id="${c.id}">Eliminar</button></td></tr>`).join('')}
        </tbody><tfoot><tr><td colspan="4">Total comprado en ${ETIQ_PER[per.tipo]}</td><td class="der">${money(total)}</td><td colspan="2"></td></tr></tfoot></table></div>`
        : '<div class="tarjeta vacio">No hay compras en este periodo.</div>'}`;
  }

  function compraModal(c, productoId) {
    if (!S.productos.length) { toast('Primero agrega un producto en Inventario.', 'error'); return; }
    c = c || {};
    const prods = S.productos.filter((p) => p.activo !== false || p.id === c.productoId).sort(porNombre);
    abrirModal({
      titulo: c.id ? 'Editar compra' : 'Nueva compra',
      botones: c.id ? undefined : [{ txt: 'Guardar y añadir otra', val: 'otra' }, { txt: 'Guardar', val: 'guardar' }],
      cuerpo: `
        <div class="fila-campos">
          ${campo('Fecha', inp('fecha', c.fecha || hoy(), 'type="date" required'))}
          ${campo('Producto', sel('productoId', [['', '— Elegir —']].concat(prods.map((p) => [p.id, p.nombre])), c.productoId || productoId || '', 'required'))}
        </div>
        <div class="fila-campos">
          ${campo('Cantidad', inp('cantidad', c.cantidad, 'type="number" step="1" min="1" required'))}
          ${campo('Costo por unidad ($)', inp('costoBase', c.costoBase != null ? c.costoBase : c.costoUnit, 'type="number" step="0.01" min="0" required'))}
          ${campo('Envío / aduana total ($)', inp('extras', c.extras || '', 'type="number" step="0.01" min="0" placeholder="0"'), '<small>costos extra de toda la compra</small>')}
        </div>
        ${campo('Proveedor / tienda', inp('proveedor', c.proveedor, 'placeholder="Ej. Amazon, Bodybuilding.com"'))}
        <div class="resumen-venta"><div><span>Costo real por unidad</span><b id="cr-unit">$0.00</b></div><div><span>Total de la compra</span><b id="cr-total">$0.00</b></div></div>`,
      onReady: (form) => {
        const calc = () => {
          const q = num(form.cantidad.value), b = num(form.costoBase.value), x = num(form.extras.value);
          $('#cr-unit').textContent = q > 0 ? money(b + x / q) : '$0.00';
          $('#cr-total').textContent = money(q * b + x);
        };
        form.addEventListener('input', calc);
        calc();
      },
      onSubmit: async (fd) => {
        const q = num(fd.get('cantidad')), b = num(fd.get('costoBase')), x = num(fd.get('extras'));
        if (!fd.get('productoId')) throw new Error('Elige el producto.');
        if (q <= 0) throw new Error('La cantidad debe ser mayor que 0.');
        const rec = { ...(c.id ? c : nuevo({})), fecha: fd.get('fecha'), productoId: fd.get('productoId'), cantidad: q, costoBase: b, extras: x, costoUnit: Math.round(((b * q + x) / q) * 10000) / 10000, proveedor: fd.get('proveedor').trim() };
        await guardar('compras', rec);
        toast('Compra guardada');
      },
      despues: (accion) => { if (accion === 'otra') compraModal(null); },
    });
  }

  /* =============== Ventas =============== */
  function vVentas() {
    const [d, h] = rango();
    const q = fVen.trim().toLowerCase();
    const lista = S.ventas.filter((v) => C.enRango(v.fecha, d, h) && (!q || `${v.cliente} ${v.canal} ${(v.items || []).map((i) => i.nombre).join(' ')}`.toLowerCase().includes(q))).sort((a, b) => C.ordenar(b, a));
    const tot = lista.reduce((s, v) => s + C.ventaTotal(v), 0);
    const util = lista.reduce((s, v) => s + C.ventaTotal(v) - C.ventaCosto(v), 0);
    return `<div class="cab"><h2>Ventas</h2><div class="acciones"><input class="buscador" id="bus-ven" type="search" placeholder="Buscar cliente o producto…" value="${esc(fVen)}"><button class="btn primario" data-accion="nueva-venta">+ Venta</button></div></div>
      <div id="tabla-ven">${tablaVentas(lista, tot, util)}</div>`;
  }

  function tablaVentas(lista, tot, util) {
    if (!lista.length) return '<div class="tarjeta vacio">No hay ventas en este periodo.</div>';
    return `<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Cliente</th><th>Productos</th><th class="der">Total</th><th class="der">Utilidad</th><th>Pago</th><th></th></tr></thead><tbody>
      ${lista.map((v) => {
        const t = C.ventaTotal(v), u = t - C.ventaCosto(v);
        const pend = v.estadoPago === 'pendiente';
        const tel = String(v.telefono || '').replace(/\D/g, '');
        const wa = tel ? `https://wa.me/${tel.length === 8 ? '503' + tel : tel}` : '';
        return `<tr><td>${fechaCorta(v.fecha)}</td><td>${esc(v.cliente || 'Sin nombre')}<div><small>${esc(v.canal || '')}</small></div></td>
          <td>${(v.items || []).map((i) => `${entero(i.cantidad)}× ${esc(i.nombre)}`).join('<br>')}</td>
          <td class="der">${money(t)}</td><td class="der ${claseSigno(u)}">${money(u)}</td>
          <td>${pend ? '<span class="badge warn">Pendiente</span>' : '<span class="badge">Pagado</span>'}${pend && wa ? `<div><a href="${wa}" target="_blank" rel="noopener"><small>Cobrar por WhatsApp</small></a></div>` : ''}</td>
          <td class="acc">${pend ? `<button class="btn mini" data-accion="pagar-venta" data-id="${v.id}">Marcar pagada</button>` : ''}<button class="btn mini" data-accion="devolver-venta" data-id="${v.id}">Devolución</button><button class="btn mini" data-accion="editar-venta" data-id="${v.id}">Editar</button><button class="btn mini peligro" data-accion="eliminar-venta" data-id="${v.id}">Eliminar</button></td></tr>`;
      }).join('')}
      </tbody><tfoot><tr><td colspan="3">Total (${lista.length} ventas)</td><td class="der">${money(tot)}</td><td class="der">${money(util)}</td><td colspan="2"></td></tr></tfoot></table></div>
      <p class="suave" style="margin-top:8px"><small>La utilidad de cada venta es el total cobrado menos el costo de los productos; los gastos y devoluciones se restan en el Resumen.</small></p>`;
  }

  function lineaVenta(it, invMap) {
    const opts = '<option value="">— Producto —</option>' + S.productos.filter((p) => p.activo !== false || p.id === it.productoId).sort(porNombre)
      .map((p) => `<option value="${p.id}" data-precio="${num(p.precio)}"${p.id === it.productoId ? ' selected' : ''}>${esc(p.nombre)} (stock ${entero((invMap[p.id] || { stock: 0 }).stock)})</option>`).join('');
    return `<div class="linea"><select name="l_producto" aria-label="Producto">${opts}</select><input name="l_cant" type="number" min="1" step="1" value="${it.cantidad || 1}" aria-label="Cantidad"><input name="l_precio" type="number" min="0" step="0.01" value="${it.precio != null ? it.precio : ''}" placeholder="Precio" aria-label="Precio"><button type="button" class="icono" data-quitar-linea aria-label="Quitar producto">×</button></div>`;
  }

  function ventaModal(v) {
    if (!S.productos.length) { toast('Primero agrega un producto en Inventario.', 'error'); return; }
    v = v || {};
    const I = C.calcInventario(S);
    const items = v.items && v.items.length ? v.items : [{}];
    abrirModal({
      titulo: v.id ? 'Editar venta' : 'Nueva venta', ancho: true,
      cuerpo: `
        <div class="fila-campos">
          ${campo('Fecha', inp('fecha', v.fecha || hoy(), 'type="date" required'))}
          ${campo('Cliente', inp('cliente', v.cliente, 'placeholder="Nombre"'))}
          ${campo('Teléfono / WhatsApp', inp('telefono', v.telefono, 'type="tel" placeholder="7000-0000"'))}
          ${campo('Canal', sel('canal', CANALES, v.canal || 'WhatsApp'))}
        </div>
        <div><span class="suave" style="font-size:.8rem;font-weight:500">Productos vendidos</span>
          <div id="lineas" style="margin-top:6px">${items.map((it) => lineaVenta(it, I.inv)).join('')}</div>
          <button type="button" class="btn mini" data-add-linea>+ Agregar otro producto</button></div>
        <div class="fila-campos">
          ${campo('Descuento total ($)', inp('descuento', v.descuento || '', 'type="number" step="0.01" min="0" placeholder="0"'))}
          ${campo('Envío cobrado al cliente ($)', inp('envioCobrado', v.envioCobrado || '', 'type="number" step="0.01" min="0" placeholder="0"'))}
          ${campo('Método de pago', sel('metodoPago', METODOS, v.metodoPago || 'Transferencia'))}
          ${campo('Estado del pago', sel('estadoPago', [['pagado', 'Pagado'], ['pendiente', 'Pendiente de pago']], v.estadoPago || 'pagado'))}
        </div>
        ${campo('Notas', `<textarea name="notas">${esc(v.notas || '')}</textarea>`)}
        <div class="resumen-venta" id="rv"></div>`,
      onReady: (form) => {
        const cont = $('#lineas', form);
        const leer = () => $$('.linea', cont).map((l) => ({ productoId: l.querySelector('[name=l_producto]').value, cantidad: num(l.querySelector('[name=l_cant]').value), precio: num(l.querySelector('[name=l_precio]').value) })).filter((x) => x.productoId);
        const recalc = () => {
          const its = leer();
          const sub = its.reduce((s, i) => s + i.cantidad * i.precio, 0);
          const costo = its.reduce((s, i) => s + i.cantidad * ((I.inv[i.productoId] || { costoProm: 0 }).costoProm), 0);
          const desc = num(form.descuento.value), env = num(form.envioCobrado.value);
          const total = sub - desc + env;
          $('#rv').innerHTML = `<div><span>Subtotal</span><span>${money(sub)}</span></div><div><span>Descuento</span><span>− ${money(desc)}</span></div><div><span>Envío cobrado</span><span>+ ${money(env)}</span></div><div class="total"><span>Total a cobrar</span><span>${money(total)}</span></div><div><span>Utilidad estimada</span><span class="${claseSigno(total - costo)}">${money(total - costo)}</span></div>`;
        };
        form.addEventListener('click', (e) => {
          if (e.target.closest('[data-add-linea]')) { cont.insertAdjacentHTML('beforeend', lineaVenta({}, I.inv)); recalc(); return; }
          const q = e.target.closest('[data-quitar-linea]');
          if (q) { if ($$('.linea', cont).length > 1) q.closest('.linea').remove(); recalc(); }
        });
        form.addEventListener('change', (e) => {
          if (e.target.name === 'l_producto') {
            const o = e.target.selectedOptions[0];
            if (o && o.value) e.target.closest('.linea').querySelector('[name=l_precio]').value = o.dataset.precio;
          }
          recalc();
        });
        form.addEventListener('input', recalc);
        recalc();
      },
      onSubmit: async (fd, _a, form) => {
        const prods = fd.getAll('l_producto'), cants = fd.getAll('l_cant'), precios = fd.getAll('l_precio');
        const its = [];
        prods.forEach((pid, k) => {
          if (!pid) return;
          const cant = num(cants[k]), precio = num(precios[k]);
          if (cant <= 0) throw new Error('Cada producto debe tener una cantidad mayor que 0.');
          if (precios[k] === '') throw new Error('Falta el precio de un producto.');
          const previo = (v.items || []).find((x) => x.productoId === pid);
          const costo = previo ? num(previo.costo) : (I.inv[pid] || { costoProm: 0 }).costoProm;
          its.push({ productoId: pid, nombre: nombreProd(pid), cantidad: cant, precio, costo: Math.round(costo * 10000) / 10000 });
        });
        if (!its.length) throw new Error('Agrega al menos un producto.');
        const faltan = [];
        const pedido = {};
        its.forEach((i) => { pedido[i.productoId] = (pedido[i.productoId] || 0) + i.cantidad; });
        Object.entries(pedido).forEach(([pid, q]) => {
          const antes = (v.items || []).filter((x) => x.productoId === pid).reduce((s, x) => s + num(x.cantidad), 0);
          const disp = (I.inv[pid] ? I.inv[pid].stock : 0) + antes;
          if (q > disp) faltan.push(`${nombreProd(pid)} (disponible ${entero(disp)}, pides ${entero(q)})`);
        });
        if (faltan.length && !confirm('No hay stock suficiente de:\n• ' + faltan.join('\n• ') + '\n\n¿Guardar la venta de todos modos? El stock quedará en negativo.')) return false;
        const rec = { ...(v.id ? v : nuevo({})), fecha: fd.get('fecha'), cliente: fd.get('cliente').trim(), telefono: fd.get('telefono').trim(), canal: fd.get('canal'), items: its, descuento: num(fd.get('descuento')), envioCobrado: num(fd.get('envioCobrado')), metodoPago: fd.get('metodoPago'), estadoPago: fd.get('estadoPago'), notas: fd.get('notas').trim() };
        await guardar('ventas', rec);
        toast('Venta guardada');
      },
    });
  }

  /* =============== Devoluciones =============== */
  function vDevoluciones() {
    const [d, h] = rango();
    const lista = S.devoluciones.filter((x) => C.enRango(x.fecha, d, h)).sort((a, b) => C.ordenar(b, a));
    const total = lista.reduce((s, x) => s + num(x.reembolso), 0);
    return `<div class="cab"><h2>Devoluciones</h2></div>
      <p class="suave" style="margin-top:-6px">Para registrar una devolución, ve a <a href="#ventas">Ventas</a> y usa el botón <b>Devolución</b> de la venta correspondiente.</p>
      ${lista.length ? `<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Producto</th><th>Cliente</th><th class="der">Cant.</th><th class="der">Reembolso</th><th>Stock</th><th>Motivo</th><th></th></tr></thead><tbody>
        ${lista.map((x) => { const v = S.ventas.find((s) => s.id === x.ventaId); return `<tr><td>${fechaCorta(x.fecha)}</td><td>${esc(nombreProd(x.productoId, x.nombre))}</td><td>${esc(v ? v.cliente || 'Sin nombre' : '—')}</td><td class="der">${entero(x.cantidad)}</td><td class="der">${money(x.reembolso)}</td><td>${x.reingresa ? '<span class="badge">Vuelve al inventario</span>' : '<span class="badge gris">Se pierde</span>'}</td><td>${esc(x.motivo || '')}</td><td class="acc"><button class="btn mini peligro" data-accion="eliminar-devolucion" data-id="${x.id}">Eliminar</button></td></tr>`; }).join('')}
        </tbody><tfoot><tr><td colspan="4">Total reembolsado</td><td class="der">${money(total)}</td><td colspan="3"></td></tr></tfoot></table></div>`
        : '<div class="tarjeta vacio">No hay devoluciones en este periodo.</div>'}`;
  }

  function devolucionModal(vid) {
    const v = S.ventas.find((x) => x.id === vid);
    if (!v) return;
    const ya = C.devueltoPorVenta(S);
    const porProd = {};
    (v.items || []).forEach((i) => {
      const o = porProd[i.productoId] || (porProd[i.productoId] = { productoId: i.productoId, nombre: i.nombre, vendida: 0, importe: 0, costo: 0 });
      o.vendida += num(i.cantidad); o.importe += num(i.cantidad) * num(i.precio); o.costo += num(i.cantidad) * num(i.costo);
    });
    const opciones = Object.values(porProd).map((o) => ({ ...o, restante: o.vendida - (ya[vid + '|' + o.productoId] || 0), precioProm: o.importe / o.vendida, costoProm: o.costo / o.vendida })).filter((o) => o.restante > 0);
    if (!opciones.length) { toast('Todos los productos de esta venta ya fueron devueltos.', 'error'); return; }
    abrirModal({
      titulo: `Devolución · ${v.cliente || 'venta del ' + fechaCorta(v.fecha)}`,
      cuerpo: `
        <div class="fila-campos">
          ${campo('Fecha', inp('fecha', hoy(), 'type="date" required'))}
          ${campo('Producto devuelto', sel('productoId', opciones.map((o) => [o.productoId, `${o.nombre} (máx. ${entero(o.restante)})`]), ''))}
          ${campo('Cantidad', inp('cantidad', 1, 'type="number" step="1" min="1" required'))}
          ${campo('Dinero devuelto ($)', inp('reembolso', '', 'type="number" step="0.01" min="0" required'), '<small>Si la venta estaba pendiente de pago, pon 0.</small>')}
        </div>
        <div class="check"><input type="checkbox" name="reingresa" id="chk-rein" checked><label for="chk-rein">El producto está en buen estado y vuelve al inventario</label></div>
        ${campo('Motivo', inp('motivo', '', 'placeholder="Ej. sabor equivocado, sello roto…"'))}`,
      onReady: (form) => {
        let manual = false;
        const sugerir = () => {
          if (manual) return;
          const o = opciones.find((x) => x.productoId === form.productoId.value);
          if (o) form.reembolso.value = C.r2(o.precioProm * num(form.cantidad.value));
        };
        form.reembolso.addEventListener('input', () => { manual = true; });
        form.productoId.addEventListener('change', sugerir);
        form.cantidad.addEventListener('input', sugerir);
        sugerir();
      },
      onSubmit: async (fd) => {
        const o = opciones.find((x) => x.productoId === fd.get('productoId'));
        const q = num(fd.get('cantidad'));
        if (q <= 0 || q > o.restante) throw new Error(`Solo se pueden devolver hasta ${entero(o.restante)} unidades de este producto.`);
        await guardar('devoluciones', nuevo({ fecha: fd.get('fecha'), ventaId: vid, productoId: o.productoId, nombre: o.nombre, cantidad: q, reembolso: num(fd.get('reembolso')), reingresa: fd.get('reingresa') === 'on', motivo: fd.get('motivo').trim(), costo: o.costoProm }));
        toast('Devolución registrada');
      },
    });
  }

  /* =============== Gastos =============== */
  function vGastos() {
    const [d, h] = rango();
    const lista = S.gastos.filter((g) => C.enRango(g.fecha, d, h)).sort((a, b) => C.ordenar(b, a));
    const total = lista.reduce((s, g) => s + num(g.monto), 0);
    return `<div class="cab"><h2>Gastos</h2><div class="acciones"><button class="btn primario" data-accion="nuevo-gasto">+ Gasto</button></div></div>
      <p class="suave" style="margin-top:-6px"><small>Aquí van los gastos del negocio (publicidad, envíos, empaque, comisiones…). La mercadería que compras para vender va en <a href="#compras">Compras</a>, no aquí.</small></p>
      ${lista.length ? `<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th class="der">Monto</th><th></th></tr></thead><tbody>
        ${lista.map((g) => `<tr><td>${fechaCorta(g.fecha)}</td><td>${esc(g.categoria)}</td><td>${esc(g.descripcion || '')}</td><td class="der">${money(g.monto)}</td><td class="acc"><button class="btn mini" data-accion="editar-gasto" data-id="${g.id}">Editar</button><button class="btn mini peligro" data-accion="eliminar-gasto" data-id="${g.id}">Eliminar</button></td></tr>`).join('')}
        </tbody><tfoot><tr><td colspan="3">Total en ${ETIQ_PER[per.tipo]}</td><td class="der">${money(total)}</td><td></td></tr></tfoot></table></div>`
        : '<div class="tarjeta vacio">No hay gastos en este periodo.</div>'}`;
  }

  function gastoModal(g) {
    g = g || {};
    abrirModal({
      titulo: g.id ? 'Editar gasto' : 'Nuevo gasto',
      cuerpo: `<div class="fila-campos">${campo('Fecha', inp('fecha', g.fecha || hoy(), 'type="date" required'))}${campo('Monto ($)', inp('monto', g.monto, 'type="number" step="0.01" min="0.01" required'))}</div>
        ${campo('Categoría', sel('categoria', CAT_GASTO, g.categoria || 'Publicidad'))}
        ${campo('Descripción', inp('descripcion', g.descripcion, 'placeholder="Ej. Anuncios de Instagram"'))}`,
      onSubmit: async (fd) => {
        await guardar('gastos', { ...(g.id ? g : nuevo({})), fecha: fd.get('fecha'), monto: num(fd.get('monto')), categoria: fd.get('categoria'), descripcion: fd.get('descripcion').trim() });
        toast('Gasto guardado');
      },
    });
  }

  /* =============== Socios y capital =============== */
  function vSocios() {
    const [d, h] = rango();
    const I = C.calcInventario(S);
    const R = C.calcSocios(S, d, h, I);
    const g = C.calcGlobal(S, I);
    const movs = S.movimientos.slice().sort((a, b) => C.ordenar(b, a));
    const avisoPct = R.lista.length && Math.abs(R.pctTotal - 100) > 0.01
      ? `<div class="aviso mal">Los porcentajes de los socios suman <b>${R.pctTotal}%</b>. Deben sumar 100% para repartir bien la utilidad.</div>` : '';
    return `<div class="cab"><h2>Socios y capital</h2><div class="acciones">
        <button class="btn" data-accion="nuevo-mov" data-tipo="aporte">+ Aporte</button>
        <button class="btn" data-accion="nuevo-mov" data-tipo="retiro_utilidad">+ Retiro</button>
        <button class="btn primario" data-accion="nuevo-socio">+ Socio</button></div></div>
      ${avisoPct}
      <div class="rejilla g-kpi">
        <div class="kpi"><span class="t">Capital aportado</span><strong>${money(g.aportes - g.retirosCapital)}</strong><small>Aportes − retiros de capital</small></div>
        <div class="kpi"><span class="t">Utilidad acumulada</span><strong class="${claseSigno(g.utilidadAcum)}">${money(g.utilidadAcum)}</strong><small>Desde el inicio</small></div>
        <div class="kpi"><span class="t">Retiros de utilidades</span><strong>${money(g.retirosUtilidad)}</strong><small>Lo que ya se sacó</small></div>
        <div class="kpi"><span class="t">Patrimonio estimado</span><strong>${money(g.patrimonio)}</strong><small>Efectivo ${money(g.efectivo)} · inventario ${money(g.valorInventario)}</small></div>
      </div>
      ${R.lista.length ? `<div class="tabla-wrap"><table><thead><tr><th>Socio</th><th class="der">%</th><th class="der">Capital aportado</th><th class="der">Utilidad ${ETIQ_PER[per.tipo]}</th><th class="der">Utilidad acumulada</th><th class="der">Retiros</th><th class="der">Por retirar</th><th></th></tr></thead><tbody>
        ${R.lista.map((s) => `<tr><td>${esc(s.nombre)}</td><td class="der">${entero(s.pct)}%</td><td class="der">${money(s.capitalNeto)}</td><td class="der ${claseSigno(s.utilidadPeriodo)}">${money(s.utilidadPeriodo)}</td><td class="der ${claseSigno(s.utilidadAcum)}">${money(s.utilidadAcum)}</td><td class="der">${money(s.retirosUtilidad)}</td><td class="der"><b class="${claseSigno(s.saldo)}">${money(s.saldo)}</b></td><td class="acc"><button class="btn mini" data-accion="editar-socio" data-id="${s.id}">Editar</button></td></tr>`).join('')}
        </tbody></table></div>`
        : '<div class="tarjeta vacio">Agrega a los socios (tú incluido, con tu porcentaje) para ver el reparto de utilidades.</div>'}
      <div class="seccion"><h3>Movimientos de capital</h3>
        ${movs.length ? `<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Socio</th><th>Tipo</th><th class="der">Monto</th><th>Notas</th><th></th></tr></thead><tbody>
          ${movs.map((m) => { const s = S.socios.find((x) => x.id === m.socioId); return `<tr><td>${fechaCorta(m.fecha)}</td><td>${esc(s ? s.nombre : '—')}</td><td>${TIPOS_MOV[m.tipo] || m.tipo}</td><td class="der">${money(m.monto)}</td><td>${esc(m.notas || '')}</td><td class="acc"><button class="btn mini peligro" data-accion="eliminar-mov" data-id="${m.id}">Eliminar</button></td></tr>`; }).join('')}</tbody></table></div>`
          : '<div class="tarjeta vacio">Aún no hay aportes ni retiros registrados.</div>'}
      </div>
      <p class="suave" style="margin-top:10px"><small>La utilidad neta (ventas − costo − gastos − mermas) se reparte según el porcentaje de cada socio. “Por retirar” = utilidad acumulada − lo que ya retiró.</small></p>`;
  }

  function socioModal(s) {
    s = s || {};
    abrirModal({
      titulo: s.id ? 'Editar socio' : 'Nuevo socio',
      cuerpo: `${campo('Nombre', inp('nombre', s.nombre, 'required'))}
        ${campo('Porcentaje de utilidades (%)', inp('porcentaje', s.porcentaje, 'type="number" step="0.01" min="0" max="100" required'))}
        ${campo('Notas', inp('notas', s.notas))}
        ${s.id ? `<div><button type="button" class="btn peligro mini" data-accion="eliminar-socio" data-id="${s.id}">Eliminar socio</button></div>` : ''}`,
      onSubmit: async (fd) => {
        await guardar('socios', { ...(s.id ? s : nuevo({})), nombre: fd.get('nombre').trim(), porcentaje: num(fd.get('porcentaje')), notas: fd.get('notas').trim() });
        toast('Socio guardado');
      },
    });
  }

  function movModal(tipo) {
    if (!S.socios.length) { toast('Primero agrega al menos un socio.', 'error'); return; }
    abrirModal({
      titulo: 'Movimiento de capital',
      cuerpo: `<div class="fila-campos">${campo('Fecha', inp('fecha', hoy(), 'type="date" required'))}${campo('Socio', sel('socioId', S.socios.map((x) => [x.id, x.nombre]), ''))}</div>
        <div class="fila-campos">${campo('Tipo', sel('tipo', Object.entries(TIPOS_MOV), tipo || 'aporte'))}${campo('Monto ($)', inp('monto', '', 'type="number" step="0.01" min="0.01" required'))}</div>
        ${campo('Notas', inp('notas', '', 'placeholder="Ej. capital para compra de proteínas"'))}`,
      onSubmit: async (fd) => {
        await guardar('movimientos', nuevo({ fecha: fd.get('fecha'), socioId: fd.get('socioId'), tipo: fd.get('tipo'), monto: num(fd.get('monto')), notas: fd.get('notas').trim() }));
        toast('Movimiento guardado');
      },
    });
  }

  /* =============== Respaldo =============== */
  function descargar(nombre, contenido, tipo) {
    const b = new Blob([contenido], { type: tipo });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  const toCSV = (filas) => '﻿' + filas.map((r) => r.map((c) => { c = c == null ? '' : String(c); return /[",\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',')).join('\r\n');

  function vRespaldo() {
    const cloud = St.modo() === 'supabase';
    return `<div class="cab"><h2>Respaldo y exportación</h2></div>
      <div class="rejilla g-dos" style="margin-top:0">
        <div class="tarjeta"><h3>Dónde se guardan tus datos</h3>
          <p>${cloud ? 'En tu base de datos <b>Supabase</b> (nube), protegida con inicio de sesión.' : '<b>Solo en este navegador</b> de este dispositivo. Si borras los datos del navegador o cambias de teléfono/computadora, se pierden, así que descarga respaldos seguido.'}</p>
          ${cloud ? '<button class="btn" data-accion="salir">Cerrar sesión</button>' : '<small>Para guardarlos en la nube y usarlos desde varios dispositivos, sigue la guía de LEEME.md (Supabase).</small>'}
        </div>
        <div class="tarjeta"><h3>Respaldo completo (JSON)</h3>
          <p class="suave">Descarga todo tu negocio en un archivo. Guárdalo en tu correo o Google Drive${cloud ? ' como copia extra además de Supabase' : ''}.</p>
          <div class="acciones" style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn primario" data-accion="exportar-json">Descargar respaldo</button>
            <label class="btn">Restaurar respaldo<input id="archivo-respaldo" type="file" accept="application/json,.json" hidden></label></div>
          <small>Restaurar combina el archivo con lo que ya tienes (no borra nada).</small>
        </div>
        <div class="tarjeta"><h3>Exportar a Excel (CSV)</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" data-accion="csv-ventas">Ventas (detalle)</button>
            <button class="btn" data-accion="csv-inventario">Inventario</button>
            <button class="btn" data-accion="csv-compras">Compras</button>
            <button class="btn" data-accion="csv-gastos">Gastos</button></div>
        </div>
        <div class="tarjeta"><h3>Cómo se calculan los números</h3>
          <ul class="lista-simple" style="display:block;font-size:.88rem">
            <li style="display:block"><b>Costo del producto:</b> promedio ponderado de tus compras (incluye envío/aduana que registres).</li>
            <li style="display:block"><b>Utilidad bruta:</b> ventas netas (− devoluciones) − costo de lo vendido.</li>
            <li style="display:block"><b>Utilidad neta:</b> utilidad bruta − gastos − mermas.</li>
            <li style="display:block"><b>Efectivo estimado:</b> aportes + ventas cobradas − compras − gastos − reembolsos − retiros.</li>
          </ul></div>
      </div>`;
  }

  const exportadores = {
    'exportar-json': () => descargar(`respaldo-negocio-${hoy()}.json`, St.exportar(), 'application/json'),
    'csv-ventas': () => {
      const f = [['Fecha', 'Cliente', 'Canal', 'Producto', 'Cantidad', 'Precio', 'Costo unit.', 'Descuento venta', 'Envío cobrado', 'Pago', 'Método']];
      S.ventas.slice().sort(C.ordenar).forEach((v) => (v.items || []).forEach((i) => f.push([v.fecha, v.cliente, v.canal, i.nombre, i.cantidad, i.precio, i.costo, v.descuento || 0, v.envioCobrado || 0, v.estadoPago, v.metodoPago])));
      descargar(`ventas-${hoy()}.csv`, toCSV(f), 'text/csv;charset=utf-8');
    },
    'csv-inventario': () => {
      const I = C.calcInventario(S);
      const f = [['Producto', 'Marca', 'Categoría', 'SKU', 'Stock', 'Costo promedio', 'Precio', 'Valor']];
      S.productos.slice().sort(porNombre).forEach((p) => { const i = I.inv[p.id] || { stock: 0, costoProm: 0, valor: 0 }; f.push([p.nombre, p.marca, p.categoria, p.sku, i.stock, C.r2(i.costoProm), p.precio, C.r2(i.valor || 0)]); });
      descargar(`inventario-${hoy()}.csv`, toCSV(f), 'text/csv;charset=utf-8');
    },
    'csv-compras': () => {
      const f = [['Fecha', 'Producto', 'Cantidad', 'Costo unit. real', 'Total', 'Proveedor']];
      S.compras.slice().sort(C.ordenar).forEach((c) => f.push([c.fecha, nombreProd(c.productoId), c.cantidad, C.r2(c.costoUnit), C.r2(num(c.cantidad) * num(c.costoUnit)), c.proveedor]));
      descargar(`compras-${hoy()}.csv`, toCSV(f), 'text/csv;charset=utf-8');
    },
    'csv-gastos': () => {
      const f = [['Fecha', 'Categoría', 'Descripción', 'Monto']];
      S.gastos.slice().sort(C.ordenar).forEach((g) => f.push([g.fecha, g.categoria, g.descripcion, g.monto]));
      descargar(`gastos-${hoy()}.csv`, toCSV(f), 'text/csv;charset=utf-8');
    },
  };

  /* =============== Render principal =============== */
  const VISTAS = {
    resumen: ['Resumen', vResumen, true],
    inventario: ['Inventario', vInventario, false],
    ventas: ['Ventas', vVentas, true],
    compras: ['Compras', vCompras, true],
    devoluciones: ['Devoluciones', vDevoluciones, true],
    gastos: ['Gastos', vGastos, true],
    socios: ['Socios y capital', vSocios, true],
    respaldo: ['Respaldo', vRespaldo, false],
  };

  function barraPeriodo() {
    const opts = [['mes', 'Este mes'], ['mes_ant', 'Mes pasado'], ['30d', 'Últimos 30 días'], ['trim', 'Este trimestre'], ['anio', 'Este año'], ['todo', 'Todo'], ['custom', 'Personalizado…']];
    $('#barra-periodo').innerHTML = `${sel('per-tipo', opts, per.tipo, 'id="per-tipo" aria-label="Periodo"')}${per.tipo === 'custom' ? `<input type="date" id="per-desde" value="${per.desde}" aria-label="Desde"><input type="date" id="per-hasta" value="${per.hasta}" aria-label="Hasta">` : ''}`;
    $('#barra-periodo').hidden = !VISTAS[vista][2];
  }

  function render() {
    if (!S) return;
    if (!VISTAS[vista]) vista = 'resumen';
    $('#nav').innerHTML = Object.entries(VISTAS).map(([k, v]) => `<a href="#${k}" class="${k === vista ? 'activo' : ''}">${v[0]}</a>`).join('');
    barraPeriodo();
    $('#vista').innerHTML = VISTAS[vista][1]();
    document.title = `${VISTAS[vista][0]} · ${CFG.NOMBRE_NEGOCIO || 'Panel'}`;
  }

  /* =============== Acciones (delegación de eventos) =============== */
  const confirmar = (m) => confirm(m);
  const acciones = {
    'cerrar-modal': () => cerrarModal(),
    'nuevo-producto': () => productoModal(null),
    'editar-producto': (id) => productoModal(prodPorId(id)),
    'historial': (id) => historialModal(id),
    'comprar-producto': (id) => compraModal(null, id),
    'ajustar': (id) => ajusteModal(id),
    'eliminar-producto': (id) => {
      const usado = S.compras.some((c) => c.productoId === id) || S.ventas.some((v) => (v.items || []).some((i) => i.productoId === id)) || S.ajustes.some((a) => a.productoId === id) || S.devoluciones.some((d) => d.productoId === id);
      if (usado) { toast('Este producto tiene movimientos. Desmarca "Producto activo" para archivarlo en vez de eliminarlo.', 'error'); return; }
      if (confirmar('¿Eliminar este producto?')) run(async () => { await St.eliminar('productos', id); cerrarModal(); render(); toast('Producto eliminado'); });
    },
    'del-ajuste': (id, el) => { if (confirmar('¿Quitar este ajuste de stock?')) run(async () => { await St.eliminar('ajustes', id); historialModal(el.dataset.prod); render(); }); },
    'nueva-compra': () => compraModal(null),
    'editar-compra': (id) => compraModal(S.compras.find((c) => c.id === id)),
    'eliminar-compra': (id) => { if (confirmar('¿Eliminar esta compra? El stock bajará en esa cantidad.')) run(async () => { await St.eliminar('compras', id); render(); toast('Compra eliminada'); }); },
    'nueva-venta': () => ventaModal(null),
    'editar-venta': (id) => ventaModal(S.ventas.find((v) => v.id === id)),
    'eliminar-venta': (id) => {
      if (S.devoluciones.some((d) => d.ventaId === id)) { toast('Esta venta tiene devoluciones. Elimínalas primero en la sección Devoluciones.', 'error'); return; }
      if (confirmar('¿Eliminar esta venta? El stock se devolverá al inventario.')) run(async () => { await St.eliminar('ventas', id); render(); toast('Venta eliminada'); });
    },
    'pagar-venta': (id) => run(async () => { const v = S.ventas.find((x) => x.id === id); await guardar('ventas', { ...v, estadoPago: 'pagado' }); render(); toast('Venta marcada como pagada'); }),
    'devolver-venta': (id) => devolucionModal(id),
    'eliminar-devolucion': (id) => { if (confirmar('¿Eliminar esta devolución?')) run(async () => { await St.eliminar('devoluciones', id); render(); toast('Devolución eliminada'); }); },
    'nuevo-gasto': () => gastoModal(null),
    'editar-gasto': (id) => gastoModal(S.gastos.find((g) => g.id === id)),
    'eliminar-gasto': (id) => { if (confirmar('¿Eliminar este gasto?')) run(async () => { await St.eliminar('gastos', id); render(); toast('Gasto eliminado'); }); },
    'nuevo-socio': () => socioModal(null),
    'editar-socio': (id) => socioModal(S.socios.find((s) => s.id === id)),
    'eliminar-socio': (id) => {
      if (S.movimientos.some((m) => m.socioId === id)) { toast('Este socio tiene aportes o retiros registrados. Elimínalos primero.', 'error'); return; }
      if (confirmar('¿Eliminar este socio?')) run(async () => { await St.eliminar('socios', id); cerrarModal(); render(); toast('Socio eliminado'); });
    },
    'nuevo-mov': (_id, el) => movModal(el.dataset.tipo),
    'eliminar-mov': (id) => { if (confirmar('¿Eliminar este movimiento?')) run(async () => { await St.eliminar('movimientos', id); render(); toast('Movimiento eliminado'); }); },
    'salir': () => run(async () => { await St.logout(); location.reload(); }),
  };
  Object.keys(exportadores).forEach((k) => { acciones[k] = () => exportadores[k](); });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-accion]');
    if (!el) return;
    const fn = acciones[el.dataset.accion];
    if (fn) { e.preventDefault(); fn(el.dataset.id, el); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarModal(); });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'bus-inv') { fInv.q = e.target.value; $('#tabla-inv').innerHTML = filasInv(); }
    if (e.target.id === 'bus-ven') { fVen = e.target.value; render(); const b = $('#bus-ven'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }
    if (e.target.id === 'per-desde') { per.desde = e.target.value; render(); }
    if (e.target.id === 'per-hasta') { per.hasta = e.target.value; render(); }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'chk-bajo') { fInv.bajo = e.target.checked; $('#tabla-inv').innerHTML = filasInv(); }
    if (e.target.id === 'per-tipo') { per.tipo = e.target.value; render(); }
    if (e.target.id === 'archivo-respaldo' && e.target.files[0]) {
      const f = e.target.files[0];
      run(async () => {
        const obj = JSON.parse(await f.text());
        const total = St.COLS.reduce((s, c) => s + (Array.isArray(obj[c]) ? obj[c].length : 0), 0);
        if (!total) throw new Error('Ese archivo no parece un respaldo de este panel.');
        if (!confirmar(`El archivo tiene ${total} registros. ¿Combinarlos con tus datos actuales?`)) return;
        const n = await St.importar(obj);
        render();
        toast(`Respaldo restaurado (${n} registros)`);
      });
      e.target.value = '';
    }
  });

  window.addEventListener('hashchange', () => { vista = location.hash.slice(1) || 'resumen'; cerrarModal(); render(); window.scrollTo(0, 0); });

  /* =============== Arranque =============== */
  async function entrar() {
    S = await St.cargar();
    $('#login').hidden = true;
    $('#cargando').hidden = true;
    $('#app').hidden = false;
    $('#nombre-negocio').textContent = CFG.NOMBRE_NEGOCIO || 'Mi negocio';
    vista = location.hash.slice(1) || 'resumen';
    render();
  }

  async function arrancar() {
    try {
      const r = await St.init();
      if (r.sesion) await entrar();
      else { $('#cargando').hidden = true; $('#login').hidden = false; }
    } catch (e) {
      $('#cargando').innerHTML = `<div class="tarjeta" style="max-width:420px"><h3>No se pudo iniciar el panel</h3><p class="error">${esc(e.message || e)}</p><button class="btn" onclick="location.reload()">Reintentar</button></div>`;
    }
  }

  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const err = $('#login-error');
    err.hidden = true;
    const b = $('button', e.target);
    b.disabled = true;
    try { await St.login(fd.get('email').trim(), fd.get('password')); await entrar(); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; }
    b.disabled = false;
  });

  arrancar();
})();
