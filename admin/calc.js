/* calc.js — lógica de cálculo pura (sin DOM).
   Se usa en el navegador (window.Calc) y en pruebas con Node (module.exports). */
(function (root) {
  'use strict';

  const num = (x) => { const n = parseFloat(x); return Number.isFinite(n) ? n : 0; };
  const r2 = (x) => Math.round((num(x) + Number.EPSILON) * 100) / 100;
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- Ventas ---------- */
  const ventaSubtotal = (v) => (v.items || []).reduce((s, i) => s + num(i.cantidad) * num(i.precio), 0);
  const ventaTotal = (v) => ventaSubtotal(v) - num(v.descuento) + num(v.envioCobrado);
  const ventaCosto = (v) => (v.items || []).reduce((s, i) => s + num(i.cantidad) * num(i.costo), 0);

  const ordenar = (a, b) =>
    (a.fecha || '').localeCompare(b.fecha || '') || (a.creado || '').localeCompare(b.creado || '');
  const enRango = (f, d, h) => (!d || f >= d) && (!h || f <= h);

  /* ---------- Inventario (costo promedio móvil) ----------
     Se recorren todos los movimientos en orden cronológico:
     compra / devolución reingresada -> entra stock y recalcula costo promedio
     venta -> sale stock (al costo promedio vigente, que se guarda en la venta)
     ajuste negativo -> merma (pérdida = cantidad x costo promedio) */
  function calcInventario(S) {
    const ev = [];
    (S.compras || []).forEach((r) => ev.push({ k: 'compra', fecha: r.fecha, creado: r.creado || '', r }));
    (S.ventas || []).forEach((r) => ev.push({ k: 'venta', fecha: r.fecha, creado: r.creado || '', r }));
    (S.devoluciones || []).forEach((r) => ev.push({ k: 'dev', fecha: r.fecha, creado: r.creado || '', r }));
    (S.ajustes || []).forEach((r) => ev.push({ k: 'ajuste', fecha: r.fecha, creado: r.creado || '', r }));
    ev.sort(ordenar);

    const inv = {};
    const mermas = [];
    const get = (id) => inv[id] || (inv[id] = { stock: 0, costoProm: 0 });
    const entra = (p, q, costo) => {
      const base = Math.max(p.stock, 0);
      const nuevo = base + q;
      p.costoProm = nuevo > 0 ? (base * p.costoProm + q * costo) / nuevo : costo;
      p.stock += q;
    };

    for (const e of ev) {
      const r = e.r;
      if (e.k === 'compra') {
        entra(get(r.productoId), num(r.cantidad), num(r.costoUnit));
      } else if (e.k === 'venta') {
        (r.items || []).forEach((i) => { get(i.productoId).stock -= num(i.cantidad); });
      } else if (e.k === 'dev') {
        if (r.reingresa) entra(get(r.productoId), num(r.cantidad), num(r.costo));
        else get(r.productoId); // asegura que exista
      } else if (e.k === 'ajuste') {
        const p = get(r.productoId);
        const q = num(r.cantidad);
        if (q < 0) {
          mermas.push({ id: r.id, fecha: r.fecha, productoId: r.productoId, monto: -q * p.costoProm });
          p.stock += q;
        } else {
          entra(p, q, p.costoProm);
        }
      }
    }
    Object.values(inv).forEach((p) => { p.valor = Math.max(p.stock, 0) * p.costoProm; });
    return { inv, mermas };
  }

  /* ---------- Resultados de un periodo ---------- */
  function calcPeriodo(S, desde, hasta, invCache) {
    const I = invCache || calcInventario(S);
    const ventas = (S.ventas || []).filter((v) => enRango(v.fecha, desde, hasta));
    const devs = (S.devoluciones || []).filter((d) => enRango(d.fecha, desde, hasta));
    const gastos = (S.gastos || []).filter((g) => enRango(g.fecha, desde, hasta));
    const mermas = I.mermas.filter((m) => enRango(m.fecha, desde, hasta));

    let ventasTotal = 0, cogs = 0, unidades = 0;
    const prod = {};
    ventas.forEach((v) => {
      ventasTotal += ventaTotal(v);
      cogs += ventaCosto(v);
      const sub = ventaSubtotal(v);
      const desc = num(v.descuento);
      (v.items || []).forEach((i) => {
        const q = num(i.cantidad);
        const linea = q * num(i.precio);
        const ingreso = linea - (sub > 0 ? (desc * linea) / sub : 0);
        unidades += q;
        const k = i.productoId || i.nombre;
        const p = prod[k] || (prod[k] = { productoId: i.productoId, nombre: i.nombre, unidades: 0, ingresos: 0, utilidad: 0 });
        p.unidades += q;
        p.ingresos += ingreso;
        p.utilidad += ingreso - q * num(i.costo);
      });
    });

    const reembolsos = devs.reduce((s, d) => s + num(d.reembolso), 0);
    const costoRecuperado = devs.reduce((s, d) => s + (d.reingresa ? num(d.cantidad) * num(d.costo) : 0), 0);
    const gastosTotal = gastos.reduce((s, g) => s + num(g.monto), 0);
    const porCategoria = {};
    gastos.forEach((g) => { porCategoria[g.categoria || 'Otros'] = (porCategoria[g.categoria || 'Otros'] || 0) + num(g.monto); });
    const mermasTotal = mermas.reduce((s, m) => s + m.monto, 0);

    const ingresosNetos = ventasTotal - reembolsos;
    const cogsNeto = cogs - costoRecuperado;
    const utilidadBruta = ingresosNetos - cogsNeto;
    const utilidadNeta = utilidadBruta - gastosTotal - mermasTotal;

    return {
      numVentas: ventas.length,
      unidades,
      ventasTotal,
      reembolsos,
      ingresosNetos,
      cogsNeto,
      utilidadBruta,
      gastosTotal,
      mermasTotal,
      utilidadNeta,
      margen: ingresosNetos > 0 ? utilidadNeta / ingresosNetos : 0,
      ticket: ventas.length ? ventasTotal / ventas.length : 0,
      porCategoria,
      topProductos: Object.values(prod).sort((a, b) => b.utilidad - a.utilidad),
    };
  }

  /* ---------- Serie mensual (últimos n meses hasta la fecha 'hoy') ---------- */
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function serieMensual(S, n, hoy, invCache) {
    const I = invCache || calcInventario(S);
    let y = parseInt(hoy.slice(0, 4), 10);
    let m = parseInt(hoy.slice(5, 7), 10) - 1;
    const out = [];
    for (let k = 0; k < n; k++) {
      const ult = new Date(y, m + 1, 0).getDate();
      const p = calcPeriodo(S, `${y}-${pad(m + 1)}-01`, `${y}-${pad(m + 1)}-${pad(ult)}`, I);
      out.unshift({ etiqueta: MESES[m] + (m === 0 || k === n - 1 ? ' ' + String(y).slice(2) : ''), ventas: p.ingresosNetos, utilidad: p.utilidadNeta });
      m -= 1;
      if (m < 0) { m = 11; y -= 1; }
    }
    return out;
  }

  /* ---------- Posición global (todo el tiempo) ---------- */
  function calcGlobal(S, invCache) {
    const I = invCache || calcInventario(S);
    const valorInventario = Object.values(I.inv).reduce((s, p) => s + p.valor, 0);
    const ventas = S.ventas || [];
    const cobrado = ventas.filter((v) => v.estadoPago !== 'pendiente').reduce((s, v) => s + ventaTotal(v), 0);
    const porCobrar = ventas.filter((v) => v.estadoPago === 'pendiente').reduce((s, v) => s + ventaTotal(v), 0);
    const comprasTotal = (S.compras || []).reduce((s, c) => s + num(c.cantidad) * num(c.costoUnit), 0);
    const gastosTotal = (S.gastos || []).reduce((s, g) => s + num(g.monto), 0);
    const reembolsos = (S.devoluciones || []).reduce((s, d) => s + num(d.reembolso), 0);
    const mov = S.movimientos || [];
    const suma = (t) => mov.filter((x) => x.tipo === t).reduce((s, x) => s + num(x.monto), 0);
    const aportes = suma('aporte');
    const retirosUtilidad = suma('retiro_utilidad');
    const retirosCapital = suma('retiro_capital');
    const utilidadAcum = calcPeriodo(S, null, null, I).utilidadNeta;
    const efectivo = aportes - retirosCapital + cobrado - reembolsos - comprasTotal - gastosTotal - retirosUtilidad;
    const patrimonio = aportes - retirosCapital + utilidadAcum - retirosUtilidad;
    return { valorInventario, cobrado, porCobrar, comprasTotal, gastosTotal, reembolsos, aportes, retirosUtilidad, retirosCapital, utilidadAcum, efectivo, patrimonio };
  }

  /* ---------- Socios ---------- */
  function calcSocios(S, desde, hasta, invCache) {
    const I = invCache || calcInventario(S);
    const acum = calcPeriodo(S, null, null, I).utilidadNeta;
    const per = calcPeriodo(S, desde, hasta, I).utilidadNeta;
    const mov = S.movimientos || [];
    const lista = (S.socios || []).map((s) => {
      const pct = num(s.porcentaje);
      const mine = mov.filter((x) => x.socioId === s.id);
      const suma = (t) => mine.filter((x) => x.tipo === t).reduce((a, x) => a + num(x.monto), 0);
      const aportes = suma('aporte');
      const retirosUtilidad = suma('retiro_utilidad');
      const retirosCapital = suma('retiro_capital');
      const utilidadAcum = (acum * pct) / 100;
      return {
        ...s, pct, aportes, retirosUtilidad, retirosCapital,
        capitalNeto: aportes - retirosCapital,
        utilidadPeriodo: (per * pct) / 100,
        utilidadAcum,
        saldo: utilidadAcum - retirosUtilidad,
      };
    });
    return { lista, pctTotal: lista.reduce((s, x) => s + x.pct, 0), utilidadAcum: acum, utilidadPeriodo: per };
  }

  /* ---------- Devoluciones ya registradas por venta/producto ---------- */
  function devueltoPorVenta(S) {
    const m = {};
    (S.devoluciones || []).forEach((d) => {
      const k = d.ventaId + '|' + d.productoId;
      m[k] = (m[k] || 0) + num(d.cantidad);
    });
    return m;
  }

  const API = { num, r2, ventaSubtotal, ventaTotal, ventaCosto, ordenar, enRango, calcInventario, calcPeriodo, serieMensual, calcGlobal, calcSocios, devueltoPorVenta };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Calc = API;
})(typeof window !== 'undefined' ? window : globalThis);
