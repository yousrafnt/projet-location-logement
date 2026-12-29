// Passe en "terminee" les réservations confirmées dont la date de départ est passée.
// Un avis n'est possible que sur un séjour terminé (partie de Mariam).
// À lancer régulièrement (par exemple une fois par jour) : npm run terminer
const { connecter, fermer } = require('../server/db');
const { terminerReservations } = require('../server/lib/reservations');

connecter()
  .then(terminerReservations)
  .then((n) => console.log(`${n} réservation(s) passée(s) à « terminee ».`))
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(fermer);
