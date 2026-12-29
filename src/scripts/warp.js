// 스크롤 위치(s: 0~1)를 장면 위치(q: 0~1)로 바꿉니다. 멈춰 읽는 구간은 짧게, 카메라가 움직이는 구간은 넉넉히 나눠 어디서든 스크롤하면 바로 움직입니다.
// 장면별 스크롤 길이를 바꾸려면 아래 표의 앞 숫자(스크롤)만 고치세요. 뒤 숫자는 카메라 길(path.json)과 맞춰져 있습니다.
const W = [[0, 0], [0.05, 0.1], [0.12, 0.2], [0.18, 0.268], [0.245, 0.352], [0.33, 0.47], [0.395, 0.548], [0.475, 0.596], [0.56, 0.632], [0.64, 0.68], [0.735, 0.706], [0.8, 0.765], [0.87, 0.85], [1, 1]];
const N = W.length, D = W.slice(1).map((p, i) => (p[1] - W[i][1]) / (p[0] - W[i][0]));
// 꺾이는 곳이 없게(단조 3차 곡선)
const M = W.map((_, i) => { if (!i) return D[0]; if (i === N - 1) return D[N - 2]; const a = D[i - 1], b = D[i]; return a * b <= 0 ? 0 : (2 * a * b) / (a + b); });
export const toQ = (s) => {
  if (s <= 0) return 0; if (s >= 1) return 1; let i = 0; while (i < N - 2 && s > W[i + 1][0]) i++;
  const h = W[i + 1][0] - W[i][0], t = (s - W[i][0]) / h, t2 = t * t, t3 = t2 * t;
  return W[i][1] * (2 * t3 - 3 * t2 + 1) + M[i] * h * (t3 - 2 * t2 + t) + W[i + 1][1] * (3 * t2 - 2 * t3) + M[i + 1] * h * (t3 - t2);
};
export const toS = (q) => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (toQ(m) < q) a = m; else b = m; } return (a + b) / 2; };
