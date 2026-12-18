import os from 'os';
import path from 'path';

// Nilai palsu khusus test. Database TIDAK dipakai: config/db di-mock di setiap test API.
process.env.NODE_ENV = 'test';
process.env.DB_SERVER = 'localhost';
process.env.DB_NAME = 'DBsimpen_test';
process.env.DB_USER = 'test';
process.env.DB_PASSWORD = 'test';
process.env.JWT_SECRET = 'secret-khusus-unit-test-minimal-32-karakter';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `simpen-test-${process.pid}`);
