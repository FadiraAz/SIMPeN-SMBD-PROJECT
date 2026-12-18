import { env } from './config/env';
import app from './app';

app.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT}`);
  if (!env.IS_PRODUCTION) console.log(`Swagger UI:     http://localhost:${env.PORT}/docs`);
});
