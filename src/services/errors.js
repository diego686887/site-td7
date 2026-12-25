export class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function text(value, label, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string') throw new AppError(400, `${label}: preencha o campo.`);
  const v = value.trim();
  if (v.length < min) throw new AppError(400, min > 1 ? `${label}: escreva pelo menos ${min} caracteres.` : `${label}: preencha o campo.`);
  if (v.length > max) throw new AppError(400, `${label}: o limite é ${max} caracteres.`);
  return v;
}
export function amount(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new AppError(400, `${label}: use um número inteiro, de zero para cima.`);
  return value;
}
