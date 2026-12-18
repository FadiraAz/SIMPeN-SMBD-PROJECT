/*
 * Log sederhana berformat JSON satu baris: mudah dibaca dengan `pm2 logs`
 * dan mudah dicari (grep). Setiap baris berisi waktu, level, pesan, dan
 * konteks (user_id, endpoint, dll).
 */
type Level = 'info' | 'warn' | 'error';

const tulis = (level: Level, message: string, context: Record<string, unknown> = {}): void => {
  if (process.env.NODE_ENV === 'test' && level !== 'error') return;
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...context });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
};

export const logger = {
  info: (message: string, context?: Record<string, unknown>) => tulis('info', message, context),
  warn: (message: string, context?: Record<string, unknown>) => tulis('warn', message, context),
  error: (message: string, context?: Record<string, unknown>) => tulis('error', message, context),
};
