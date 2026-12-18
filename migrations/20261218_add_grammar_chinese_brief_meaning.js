// Run from the project root: node migrations/20261218_add_grammar_chinese_brief_meaning.js
const { createDbPool } = require('../lib/dbConfig');
const pool = createDbPool();

(async () => {
  try {
    await pool.query(`ALTER TABLE grammar ADD COLUMN IF NOT EXISTS "chineseBriefMeaning" TEXT NOT NULL DEFAULT ''`);
    console.log('Grammar chineseBriefMeaning column is ready.');
  } finally {
    await pool.end();
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
