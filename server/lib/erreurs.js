// Erreur "métier" : le statut HTTP est renvoyé tel quel au client.
class ErreurHttp extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
module.exports = { ErreurHttp };
