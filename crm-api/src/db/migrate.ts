import { pool } from "./pool.js";
import { ensureSchema } from "./schema.js";
import { seedDatabase } from "./seed.js";

const run = async () => {
  try {
    await ensureSchema(pool);
    await seedDatabase(pool, { reset: false });
    console.log("Migracao concluida.");
    process.exit(0);
  } catch (error) {
    console.error("Erro na migracao:", error);
    process.exit(1);
  } finally {
    await pool.end();
  }
};

run();
