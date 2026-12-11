// Мини-Клод: оранжевый пиксельный жучок с 4 лапками и 2 ручками. Настроения: idle, happy, oops, think.

const px = (x, y, w = 2, h = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;

// Сетка 32×24. Тело, ручки и лапки — оранжевые, глаза — тёмные.
const BODY = px(4, 2, 24, 14);
const LEGS = px(6, 16, 2, 6) + px(11, 16, 2, 6) + px(19, 16, 2, 6) + px(24, 16, 2, 6);

const ARMS = {
  idle: px(0, 8, 4, 4) + px(28, 8, 4, 4),
  happy: px(0, 6, 4, 3) + px(0, 1, 2, 5) + px(28, 6, 4, 3) + px(30, 1, 2, 5),   // ручки вверх
  oops: px(0, 11, 4, 4) + px(28, 11, 4, 4),  // ручки опущены
  think: px(0, 8, 4, 4) + px(28, 4, 4, 4),   // одна ручка у «подбородка»
  sleep: px(0, 12, 4, 4) + px(28, 12, 4, 4), // ручки обвисли
};

const EYES = {
  idle: px(10, 6, 3, 4) + px(19, 6, 3, 4),
  happy: px(9, 8) + px(11, 6) + px(13, 8) + px(18, 8) + px(20, 6) + px(22, 8),   // ^ ^
  oops: px(10, 5, 3, 5) + px(19, 5, 3, 5) + px(14, 12, 4, 2),
  think: px(10, 6, 3, 4) + px(19, 8, 4, 2),
  sleep: px(9, 8, 5, 2) + px(18, 8, 5, 2) + px(14, 12, 4, 1),   // закрытые глаза
};

// Настроение по энергии тамагочи — те же пороги, что на сервере (Tamagotchi.Mood).
export const moodFromEnergy = (e) => (e >= 75 ? "happy" : e >= 40 ? "idle" : e >= 15 ? "oops" : "sleep");

export function mascot(mood = "idle", size = 32, extraClass = "") {
  const m = EYES[mood] ? mood : "idle";
  return `<svg class="mascot ${m === "sleep" ? "asleep" : ""} ${extraClass}" width="${size}" height="${Math.round(size * 0.75)}" viewBox="0 0 32 24"
      shape-rendering="crispEdges" aria-hidden="true">
    <g fill="var(--claude)">${BODY}${ARMS[m]}${LEGS}</g>
    <g fill="var(--claude-face)">${EYES[m]}</g>
  </svg>`;
}
