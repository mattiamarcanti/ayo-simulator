// Ayo Battle: il livello di un personaggio (Battaglia a Squadre e Doppia Sopravvivenza), cioè 1 più i Cubi Potenza presi,
// fino a MAX_LEVEL. I primi cubi valgono interi, quelli dopo la metà: se no chi è avanti non lo ferma più nessuno.
export const MAX_LEVEL = 20;
export const MAX_CUBES = MAX_LEVEL - 1;
const FULL_CUBES = 8;

export const levelOf = (f) => f.cubes + 1;
export const cubesValue = (f) => Math.min(f.cubes, FULL_CUBES) + Math.max(0, f.cubes - FULL_CUBES) / 2;
