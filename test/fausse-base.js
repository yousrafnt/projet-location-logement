// Fausse base MongoDB en mémoire, juste assez complète pour tester les réservations
// sans cluster. Les transactions sont simulées : si la fonction échoue, l'état
// d'avant est restauré (tout ou rien), comme avec une vraie transaction.
const { ObjectId } = require('mongodb');

function copie(v) {
  if (v instanceof Date) return new Date(v.getTime());
  if (v instanceof ObjectId) return v;
  if (Array.isArray(v)) return v.map(copie);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copie(x)]));
  return v;
}
const egal = (a, b) => {
  if (a instanceof ObjectId || b instanceof ObjectId) return String(a) === String(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
};
function correspond(doc, filtre) {
  return Object.entries(filtre).every(([cle, cond]) => {
    const val = doc[cle];
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !(cond instanceof ObjectId)) {
      return Object.entries(cond).every(([op, x]) => {
        if (val === undefined) return false;
        if (op === '$gt') return val > x;
        if (op === '$gte') return val >= x;
        if (op === '$lt') return val < x;
        if (op === '$lte') return val <= x;
        throw new Error('Opérateur non géré par la fausse base : ' + op);
      });
    }
    if (cond === null) return val === null || val === undefined;
    return egal(val, cond);
  });
}

function creerFausseBase(donnees = {}) {
  let etat = copie(donnees);
  const collection = (nom) => {
    etat[nom] = etat[nom] || [];
    const docs = () => etat[nom];
    return {
      async findOne(f) { const d = docs().find((x) => correspond(x, f)); return d ? copie(d) : null; },
      find(f) {
        let res = docs().filter((x) => correspond(x, f));
        const curseur = {
          sort(s) { const [k, o] = Object.entries(s)[0]; res = [...res].sort((a, b) => (a[k] < b[k] ? -o : a[k] > b[k] ? o : 0)); return curseur; },
          limit(n) { res = res.slice(0, n); return curseur; },
          async toArray() { return res.map(copie); },
        };
        return curseur;
      },
      async insertOne(doc) { const d = copie(doc); d._id = d._id ?? new ObjectId(); docs().push(d); return { insertedId: d._id }; },
      async insertMany(liste) { for (const d of liste) await this.insertOne(d); },
      async updateOne(f, maj, options = {}) {
        const r = await this._maj(f, maj, 1);
        if (r.matchedCount === 0 && options.upsert) {
          await this.insertOne({ ...f, ...(maj.$setOnInsert || {}), ...(maj.$set || {}) });
          return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
        }
        return r;
      },
      async deleteMany(f) { const avant = docs().length; etat[nom] = docs().filter((x) => !correspond(x, f)); return { deletedCount: avant - etat[nom].length }; },
      async updateMany(f, maj) { return this._maj(f, maj, Infinity); },
      async _maj(f, maj, max) {
        const cibles = docs().filter((x) => correspond(x, f)).slice(0, max);
        for (const d of cibles) {
          Object.assign(d, copie(maj.$set || {}));
          for (const [k, n] of Object.entries(maj.$inc || {})) d[k] = (d[k] ?? 0) + n;
        }
        return { matchedCount: cibles.length, modifiedCount: cibles.length };
      },
    };
  };
  const db = { collection };
  const client = {
    startSession() {
      return {
        async withTransaction(fn) {
          const avant = copie(etat);
          try { await fn(); } catch (e) { etat = avant; throw e; }
        },
        async endSession() {},
      };
    },
  };
  return { db, client, etat: () => etat };
}

module.exports = { creerFausseBase };
