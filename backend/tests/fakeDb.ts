/*
 * Pengganti config/db untuk test: tidak membuka koneksi SQL Server.
 * Hanya class error yang dipakai errorHandler (instanceof) yang disediakan.
 */
class ConnectionError extends Error {}
class RequestError extends Error {
  number?: number;
}

export const fakeDb = (withTransaction: jest.Mock = jest.fn()) => ({
  sql: { ConnectionError, RequestError },
  getRequest: jest.fn(),
  withTransaction,
  pool: {},
  poolConnect: Promise.resolve(),
});
