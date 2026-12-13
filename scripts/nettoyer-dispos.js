// Supprime les périodes de disponibilité entièrement passées (évite que les tableaux grossissent).
// À lancer régulièrement : npm run nettoyer
const { connecter, fermer } = require('../server/db');

async function main() {
  const db = await connecter();
  const aujourdhui = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  const res = await db.collection('logements').updateMany(
    { 'disponibilites.date_fin': { $lt: aujourdhui } },
    { $pull: { disponibilites: { date_fin: { $lt: aujourdhui } } } }
  );
  console.log(`${res.modifiedCount} logement(s) nettoyé(s).`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(fermer);
