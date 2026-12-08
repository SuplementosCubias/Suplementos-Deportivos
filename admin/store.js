/* store.js — almacenamiento de datos.
   Modo local: localStorage del navegador (sin configuración).
   Modo Supabase: base de datos en la nube con inicio de sesión (se activa en config.js). */
(function () {
  'use strict';

  const KEY = 'proevidence_admin_v1';
  const COLS = ['productos', 'compras', 'ventas', 'devoluciones', 'gastos', 'ajustes', 'socios', 'movimientos'];
  const vacio = () => Object.fromEntries(COLS.map((c) => [c, []]));
  const uid = () =>
    (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

  let sb = null;
  let modo = 'local';
  const Store = { S: vacio(), COLS, uid };

  function cargarScript(src) {
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => fail(new Error('No se pudo cargar la librería de Supabase. Revisa tu conexión a internet.'));
      document.head.appendChild(s);
    });
  }

  Store.init = async function () {
    const c = window.CONFIG || {};
    if (c.SUPABASE_URL && c.SUPABASE_ANON_KEY) {
      modo = 'supabase';
      await cargarScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js');
      sb = window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY);
      const { data } = await sb.auth.getSession();
      return { modo, sesion: !!(data && data.session) };
    }
    modo = 'local';
    return { modo, sesion: true };
  };

  Store.modo = () => modo;

  Store.login = async function (email, password) {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      const m = /invalid login/i.test(error.message) ? 'Correo o contraseña incorrectos.' : error.message;
      throw new Error(m);
    }
  };

  Store.logout = async function () {
    if (sb) await sb.auth.signOut();
  };

  Store.cargar = async function () {
    const S = vacio();
    if (modo === 'local') {
      let raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { throw new Error('El navegador bloquea el almacenamiento local.'); }
      if (raw) {
        const o = JSON.parse(raw);
        COLS.forEach((c) => { if (Array.isArray(o[c])) S[c] = o[c]; });
      }
    } else {
      const paso = 1000;
      for (let desde = 0; ; desde += paso) {
        const { data, error } = await sb.from('registros').select('id,coleccion,datos').order('id').range(desde, desde + paso - 1);
        if (error) throw new Error(error.message);
        data.forEach((r) => { if (S[r.coleccion]) S[r.coleccion].push(r.datos); });
        if (data.length < paso) break;
      }
    }
    Store.S = S;
    return S;
  };

  function persistirLocal() {
    try { localStorage.setItem(KEY, JSON.stringify(Store.S)); }
    catch (e) { throw new Error('No se pudo guardar en el navegador (¿almacenamiento lleno o bloqueado?).'); }
  }

  Store.guardar = async function (col, rec) {
    const lista = Store.S[col];
    const i = lista.findIndex((x) => x.id === rec.id);
    const previo = i >= 0 ? lista[i] : null;
    if (i >= 0) lista[i] = rec; else lista.push(rec);
    try {
      if (modo === 'local') persistirLocal();
      else {
        const { error } = await sb.from('registros').upsert({ id: rec.id, coleccion: col, datos: rec, actualizado: new Date().toISOString() });
        if (error) throw new Error(error.message);
      }
    } catch (e) {
      if (previo) lista[i] = previo; else lista.splice(lista.indexOf(rec), 1);
      throw e;
    }
    return rec;
  };

  Store.eliminar = async function (col, id) {
    const lista = Store.S[col];
    const i = lista.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [previo] = lista.splice(i, 1);
    try {
      if (modo === 'local') persistirLocal();
      else {
        const { error } = await sb.from('registros').delete().eq('id', id);
        if (error) throw new Error(error.message);
      }
    } catch (e) {
      lista.splice(i, 0, previo);
      throw e;
    }
  };

  Store.exportar = () => JSON.stringify({ version: 1, exportado: new Date().toISOString(), ...Store.S }, null, 2);

  /* Importa un respaldo combinando por id (no borra lo que ya existe). */
  Store.importar = async function (obj) {
    const filas = [];
    COLS.forEach((c) => {
      (Array.isArray(obj[c]) ? obj[c] : []).forEach((r) => {
        if (r && r.id) filas.push({ c, r });
      });
    });
    filas.forEach(({ c, r }) => {
      const i = Store.S[c].findIndex((x) => x.id === r.id);
      if (i >= 0) Store.S[c][i] = r; else Store.S[c].push(r);
    });
    if (modo === 'local') persistirLocal();
    else {
      for (let i = 0; i < filas.length; i += 500) {
        const lote = filas.slice(i, i + 500).map(({ c, r }) => ({ id: r.id, coleccion: c, datos: r, actualizado: new Date().toISOString() }));
        const { error } = await sb.from('registros').upsert(lote);
        if (error) throw new Error(error.message);
      }
    }
    return filas.length;
  };

  window.Store = Store;
})();
