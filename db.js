// Base de données partagée des jeux (Firebase Realtime Database, accès par l'API REST).
// Colle ci-dessous l'adresse de ta base, telle qu'affichée en haut de l'onglet « Données » de Firebase.
// Exemple : "https://jeux-famille-default-rtdb.europe-west1.firebasedatabase.app"
const DB_URL = "https://jeux-famille-68da5-default-rtdb.europe-west1.firebasedatabase.app";

const DB = {
  ok: () => !!DB_URL,
  // Firebase interdit . # $ [ ] / dans les clés
  key: s => String(s).trim().replace(/[.#$\[\]\/]/g, "_") || "_",
  async req(path, method = "GET", body) {
    if (!DB_URL) throw new Error("nodb");
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
    try {
      const r = await fetch(DB_URL.replace(/\/+$/, "") + "/" + path + ".json", {
        method, signal: ctl.signal, cache: "no-store",
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      if (!r.ok) throw new Error("http " + r.status);
      return await r.json();
    } finally { clearTimeout(t) }
  },
  get: p => DB.req(p),
  put: (p, v) => DB.req(p, "PUT", v),
  patch: (p, v) => DB.req(p, "PATCH", v)
};
