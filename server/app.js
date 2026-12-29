// Point d'entrée du serveur (Safia : structure commune)
const path = require('path');
const express = require('express');
const { connecter } = require('./db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'client')));

// Chaque membre ajoute sa ligne ici.
app.use('/api/auth', require('./routes/auth'));            // Safia
app.use('/api/recherche', require('./routes/recherche'));   // Yousra
app.use('/api/logements', require('./routes/dispos'));      // Yousra (/:id/dispos)
app.use('/api/logements', require('./routes/logements'));  // Nesrine (/:id)
app.use('/api/hotes', require('./routes/hotes'));           // Nesrine
app.use('/api', require('./routes/reservations'));          // Oumnia (/reservations, /voyageurs/:id/reservations, /logements/:id/reservations)
app.use('/api', require('./routes/avis'));                  // Mariam (/avis, /logements/:id/avis)

app.use('/api', (req, res) => res.status(404).json({ erreur: 'Route inconnue' }));

app.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ erreur: 'Cet e-mail ou ce pseudo est déjà utilisé.' });
  if (err.status) return res.status(err.status).json({ erreur: err.message });
  console.error(err);
  res.status(500).json({ erreur: 'Erreur interne du serveur' });
});

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET manquant dans .env');
const port = process.env.PORT || 3000;
connecter()
  .then(() => app.listen(port, () => console.log(`Application sur http://localhost:${port}`)))
  .catch((e) => { console.error('Connexion MongoDB impossible :', e.message); process.exit(1); });
