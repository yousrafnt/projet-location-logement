// Comptes voyageurs et hôtes (Safia)
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const auth = require('../auth');
const { db } = require('../db');
const { ErreurHttp } = require('../lib/erreurs');

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const texte = (v) => (typeof v === 'string' ? v.trim() : '');
const collection = (role) => {
  if (role !== 'voyageur' && role !== 'hote') throw new ErreurHttp('Rôle invalide');
  return db().collection(role + 's');
};
const session = (id, role) => ({ id, role, token: jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '8h' }) });
const lire = (u) => collection(u.role).findOne({ _id: u.id }, { projection: { mot_de_passe_hash: 0 } });

// Identifiants numériques, comme dans le rapport. Départ à 100000 : pas de collision avec les données de test.
async function prochainId(nom) {
  const r = await db().collection('compteurs').findOneAndUpdate(
    { _id: nom }, [{ $set: { n: { $add: [{ $ifNull: ['$n', 100000] }, 1] } } }],
    { upsert: true, returnDocument: 'after' });
  return r.n;
}

router.post('/inscription', route(async (req, res) => {
  const b = req.body || {};
  const col = collection(b.role);
  const compte = { nom: texte(b.nom), prenom: texte(b.prenom), pseudo: texte(b.pseudo), email: texte(b.email).toLowerCase() };
  const mdp = typeof b.mot_de_passe === 'string' ? b.mot_de_passe : '';
  if (Object.values(compte).some((v) => !v) || !compte.email.includes('@') || mdp.length < 8)
    throw new ErreurHttp('Remplissez tous les champs (mot de passe : 8 caractères minimum).');
  if (b.role === 'hote') {
    compte.date_naissance = new Date(texte(b.date_naissance));
    if (isNaN(compte.date_naissance)) throw new ErreurHttp('Date de naissance requise.');
  } else compte.date_inscription = new Date();
  compte.mot_de_passe_hash = await bcrypt.hash(mdp, 10);
  const _id = await prochainId(b.role);
  await col.insertOne({ _id, ...compte });
  res.status(201).json(session(_id, b.role));
}));

router.post('/connexion', route(async (req, res) => {
  const { role, email, mot_de_passe } = req.body || {};
  const c = await collection(role).findOne({ email: texte(email).toLowerCase() });
  if (!c || typeof mot_de_passe !== 'string' || !(await bcrypt.compare(mot_de_passe, c.mot_de_passe_hash)))
    throw new ErreurHttp('E-mail ou mot de passe incorrect.', 401);
  res.json(session(c._id, role));
}));

router.get('/moi', auth(), route(async (req, res) => res.json(await lire(req.user))));

router.put('/moi', auth(), route(async (req, res) => {
  const { id, role } = req.user;
  const set = {};
  for (const champ of ['nom', 'prenom', 'pseudo', 'email']) {
    if (req.body?.[champ] === undefined) continue;
    set[champ] = texte(req.body[champ]);
    if (!set[champ]) throw new ErreurHttp(`Le champ ${champ} est vide.`);
  }
  if (set.email) set.email = set.email.toLowerCase();
  if (Object.keys(set).length) await collection(role).updateOne({ _id: id }, { $set: set });
  // Propagation du snapshot du pseudo
  if (set.pseudo && role === 'hote') await db().collection('logements').updateMany({ id_hote: id }, { $set: { 'hote.pseudo': set.pseudo } });
  if (set.pseudo && role === 'voyageur') await db().collection('avis').updateMany({ id_voyageur: id }, { $set: { 'voyageur.pseudo': set.pseudo } });
  res.json(await lire(req.user));
}));

module.exports = router;
