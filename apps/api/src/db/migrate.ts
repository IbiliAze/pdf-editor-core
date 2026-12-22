//////////////////////////////////////////////////////////////////////////////////??CONFIG
import { loadEnvFile } from '../config/load-env-file';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { reasonOf, runMigrations } from './run-migrations';
////////////////////////////////////////////////////////////////////////////////////////??

loadEnvFile();

const url = process.env.DATABASE_URL;

if (!url) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

runMigrations(url)
  .then(() => {
    console.log('migrations applied');
    process.exit(0);
  })
  .catch((error: unknown) => {
    console.error(`Migrations failed: ${reasonOf(error)}`);
    process.exit(1);
  });
