// Glicko-2 (Glickman 2012) with lichess's constants:
// lila modules/rating/src/main/Glicko.scala: default 1500 / RD 500 / volatility 0.09, RD kept in [45, 500], volatility <= 0.1;
// scalachess rating/src/main/scala/glicko/model.scala: Tau.default = 0.75.
export const LILA_TAU = 0.75;
export const DEFAULT = { rating: 1500, rd: 500, vol: 0.09 };
const MIN_RD = 45, MAX_RD = 500, MAX_VOL = 0.1, SCALE = 173.7178, EPS = 0.000001;

export function update(player, games, tau = LILA_TAU) {
  const mu = (player.rating - 1500) / SCALE, phi = player.rd / SCALE, sigma = player.vol;
  const g = (p) => 1 / Math.sqrt(1 + (3 * p * p) / (Math.PI * Math.PI));
  const E = (m, mj, pj) => 1 / (1 + Math.exp(-g(pj) * (m - mj)));
  const opp = games.map(o => ({ mu: (o.rating - 1500) / SCALE, phi: o.rd / SCALE, s: o.score }));
  const v = 1 / opp.reduce((a, o) => a + g(o.phi) ** 2 * E(mu, o.mu, o.phi) * (1 - E(mu, o.mu, o.phi)), 0);
  const delta = v * opp.reduce((a, o) => a + g(o.phi) * (o.s - E(mu, o.mu, o.phi)), 0);
  // new volatility: Illinois algorithm (step 5 of the paper)
  const a = Math.log(sigma * sigma);
  const f = (x) => (Math.exp(x) * (delta * delta - phi * phi - v - Math.exp(x))) /
    (2 * (phi * phi + v + Math.exp(x)) ** 2) - (x - a) / (tau * tau);
  let A = a, B;
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
  else { let k = 1; while (f(a - k * tau) < 0) k++; B = a - k * tau; }
  let fA = f(A), fB = f(B);
  while (Math.abs(B - A) > EPS) {
    const C = A + ((A - B) * fA) / (fB - fA), fC = f(C);
    if (fC * fB <= 0) { A = B; fA = fB; } else fA /= 2;
    B = C; fB = fC;
  }
  const vol = Math.min(MAX_VOL, Math.exp(A / 2));
  const phiStar = Math.sqrt(phi * phi + vol * vol);
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNew = mu + phiNew * phiNew * opp.reduce((s, o) => s + g(o.phi) * (o.s - E(mu, o.mu, o.phi)), 0);
  return { rating: SCALE * muNew + 1500, rd: Math.min(MAX_RD, Math.max(MIN_RD, SCALE * phiNew)), vol };
}
