// Connexion MongoDB partagée par toute l'équipe (Safia).
require('dotenv').config();
const { MongoClient } = require('mongodb');

let client = null;
let base = null;

async function connecter() {
  if (base) return base;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI manquant : copiez .env.example en .env');
  client = new MongoClient(uri);
  await client.connect();
  base = client.db(process.env.DB_NAME || 'location');
  return base;
}

function db() {
  if (!base) throw new Error('Base non connectée : appelez connecter() au démarrage');
  return base;
}

// Utile pour les transactions (session) : voir réservation d'Oumnia.
function getClient() {
  return client;
}

async function fermer() {
  if (client) await client.close();
  client = null;
  base = null;
}

module.exports = { connecter, db, getClient, fermer };
