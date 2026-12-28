// Middleware à réutiliser pour les routes protégées (Safia)
const jwt = require('jsonwebtoken');
const { ErreurHttp } = require('./lib/erreurs');

module.exports = (role) => (req, res, next) => {
  try {
    const token = (req.get('authorization') || '').replace('Bearer ', '');
    req.user = jwt.verify(token, process.env.JWT_SECRET); // { id (nombre), role }
  } catch {
    return next(new ErreurHttp('Connectez-vous.', 401));
  }
  if (role && req.user.role !== role) return next(new ErreurHttp('Accès refusé.', 403));
  next();
};
