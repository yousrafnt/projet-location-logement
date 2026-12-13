// Démo "avant / après index" pour la soutenance (partie IV).
// Lancer : npm run explain      (idéalement après : npm run seed -- 50000)
const { connecter, fermer } = require('../server/db');
const { creerIndexLogements } = require('../seed/indexes');
const { construireRecherche } = require('../server/lib/recherche');

function etapes(plan) {
  const p = plan.queryPlan || plan;
  const out = [p.stage + (p.indexName ? ` (${p.indexName})` : '')];
  if (p.inputStage) out.push(...etapes(p.inputStage));
  if (p.inputStages) p.inputStages.forEach((s) => out.push(...etapes(s)));
  return out;
}

async function mesurer(c, filtre, titre) {
  const ex = await c.find(filtre).explain('executionStats');
  const s = ex.executionStats;
  console.log(`\n=== ${titre} ===`);
  console.log('Plan                 :', etapes(ex.queryPlanner.winningPlan).join(' > '));
  console.log('Documents examinés   :', s.totalDocsExamined);
  console.log('Index parcourus      :', s.totalKeysExamined);
  console.log('Résultats retournés  :', s.nReturned);
  console.log('Temps (ms)           :', s.executionTimeMillis);
}

async function main() {
  const db = await connecter();
  const c = db.collection('logements');
  const { filtre } = construireRecherche({
    debut: '2026-12-15', fin: '2026-12-18', voyageurs: '4', ville: 'Paris', equipements: 'wifi',
  });
  console.log('Nombre de logements :', await c.countDocuments());
  await c.dropIndexes();                       // ne supprime pas l'index sur _id
  await mesurer(c, filtre, 'SANS index');
  await creerIndexLogements(db);
  await mesurer(c, filtre, 'AVEC index');
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(fermer);
