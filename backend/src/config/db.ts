import sql, { ConnectionPool, config as MSSQLConfig } from 'mssql';
import { env } from './env';

const config: MSSQLConfig = {
  server: env.DB_SERVER,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  options: {
    encrypt: false,
    trustServerCertificate: true,
    // SQL Server & Node berjalan di mesin lokal yang sama (TSD 1.2),
    // jadi nilai DATETIME2 dibaca sebagai waktu lokal, bukan UTC.
    useUTC: false,
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
  },
};

const pool = new ConnectionPool(config);
const poolConnect = pool.connect();

// Cabang kedua hanya untuk logging: kegagalan koneksi awal tidak menjatuhkan
// proses, dan tiap request yang menunggu poolConnect tetap menerima error-nya
// (dipetakan ke 503 ERR-SYS-02 oleh errorHandler).
poolConnect.catch((e: Error) => console.error('Gagal terhubung ke SQL Server:', e.message));

pool.on('error', (err: Error) => {
  console.error('SQL Pool Error:', err);
});

/** Request baru dari pool (menunggu koneksi siap). */
export const getRequest = async (): Promise<sql.Request> => {
  await poolConnect;
  return pool.request();
};

/**
 * Menjalankan beberapa query dalam SATU transaksi DB (AC-08, all-or-nothing).
 * `newRequest()` membuat request yang terikat ke transaksi. Bila `work` melempar
 * error, transaksi di-rollback lalu error diteruskan ke errorHandler.
 */
export const withTransaction = async <T>(work: (newRequest: () => sql.Request) => Promise<T>): Promise<T> => {
  await poolConnect;
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const result = await work(() => new sql.Request(tx));
    await tx.commit();
    return result;
  } catch (e) {
    try {
      await tx.rollback();
    } catch {
      // Transaksi mungkin sudah dibatalkan otomatis oleh SQL Server (XACT_ABORT).
    }
    throw e;
  }
};

export { sql, pool, poolConnect };
