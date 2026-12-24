const pool = require('../../../lib/db');
const rateLimit = require('../../../lib/rateLimit');
const cache = require('../../../lib/cache');
const { handleError, successResponse } = require('../../../lib/errorHandler');
const { withAdminForMethods } = require('../../../lib/apiAuth');
const { parseIntegerParam } = require('../../../lib/requestValidation');
const {
  buildVocabularyFilterCandidates,
  normalizeVocabularyRecord,
} = require('../../../lib/vocabularyOptions');
const {
  resolveTextbookFilterNames,
  buildVocabularyTextbookFilter,
} = require('../../../lib/vocabularyTextbookFilter');

const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: '请求过于频繁，请稍后再试。',
});

function hasQueryValue(value) {
  return value !== undefined && value !== null && value !== '' && value !== '全部';
}

function toArray(value) {
  if (Array.isArray(value)) {
    return value;
  }

  if (value === undefined || value === null || value === '') {
    return [];
  }

  return [value];
}

function toQueryList(value) {
  if (Array.isArray(value)) {
    return value;
  }

  if (value === undefined || value === null || value === '') {
    return [];
  }

  return String(value).split(',').map((item) => item.trim()).filter(Boolean);
}

const VOCABULARY_INSERT_COLUMNS = [
  'japanese',
  'pronunciation',
  'chinese',
  'level',
  'category',
  'pitch_accent',
  'tag',
  'examples',
  'textbook',
  'lesson',
];
const VOCABULARY_BATCH_SIZE = 500;

function serializeVocabularySelection(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean).join(',');
  }

  return String(value || '').trim();
}

function normalizeVocabularyInsertRecord(item = {}) {
  const normalized = normalizeVocabularyRecord(item);
  return [
    String(normalized.japanese || '').trim(),
    String(normalized.pronunciation || '').trim(),
    String(normalized.chinese || '').trim(),
    normalized.level,
    normalized.category,
    normalized.pitch_accent,
    normalized.tag,
    JSON.stringify(normalized.examples || []),
    serializeVocabularySelection(normalized.textbooks ?? normalized.textbook),
    serializeVocabularySelection(normalized.lessons ?? normalized.lesson),
  ];
}

function buildVocabularyInsertQuery(records) {
  const values = [];
  const params = [];

  records.forEach((record) => {
    const placeholders = record.map((value) => {
      params.push(value);
      return `$${params.length}`;
    });
    values.push(`(${placeholders.join(', ')})`);
  });

  return {
    text: `INSERT INTO vocabulary (${VOCABULARY_INSERT_COLUMNS.join(', ')})
           VALUES ${values.join(', ')}
           ON CONFLICT (japanese, COALESCE(pronunciation, ''), chinese, COALESCE(tag, '')) WHERE deleted_at IS NULL DO NOTHING
           RETURNING *`,
    values: params,
  };
}

async function insertVocabularyRecords(records) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const inserted = [];

    for (let index = 0; index < records.length; index += VOCABULARY_BATCH_SIZE) {
      const chunk = records.slice(index, index + VOCABULARY_BATCH_SIZE);
      const result = await client.query(buildVocabularyInsertQuery(chunk.map(normalizeVocabularyInsertRecord)));
      inserted.push(...result.rows);
    }

    await client.query('COMMIT');
    return inserted;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function handleVocabularyWriteError(error, req, res) {
  if (error.code === '23505' && error.constraint === 'uq_vocabulary_active_word_details') {
    return res.status(409).json({
      success: false,
      error: { code: 'DUPLICATE_RESOURCE', message: '词汇已存在' },
    });
  }

  return handleError(error, req, res);
}

async function handler(req, res) {
  const allowed = await rateLimit.applyRateLimit(req, res, limiter);
  if (!allowed) {
    return;
  }

  const { method } = req;

  switch (method) {
    case 'GET':
      try {
        const {
          level,
          tag,
          search,
          textbooks,
          lessons,
          textbook,
          lesson,
          page = 1,
          limit = 20,
        } = req.query;

        const parsedPage = parseIntegerParam(page, { name: 'page', min: 1, max: 10000, defaultValue: 1 });
        const parsedLimit = parseIntegerParam(limit, { name: 'limit', min: 1, max: 10000, defaultValue: 20 });
        if (parsedPage.error || parsedLimit.error) {
          return res.status(400).json({ error: parsedPage.error || parsedLimit.error });
        }

        const finalTextbooks = textbooks || textbook;
        const finalLessons = lessons || lesson;

        const cacheKey = cache.generateKey('vocabulary', {
          level,
          tag,
          search,
          textbooks: finalTextbooks,
          lessons: finalLessons,
          page,
          limit,
        });

        const cachedData = cache.get(cacheKey);
        if (cachedData) {
          return successResponse(res, cachedData);
        }

        let query = 'SELECT * FROM vocabulary WHERE 1=1';
        const params = [];
        let paramIndex = 1;

        if (hasQueryValue(level)) {
          const levelCandidates = buildVocabularyFilterCandidates('level', level);
          if (levelCandidates.length > 0) {
            query += ` AND (${levelCandidates.map((_, index) => `level = $${paramIndex + index}`).join(' OR ')})`;
            params.push(...levelCandidates);
            paramIndex += levelCandidates.length;
          }
        }

        if (hasQueryValue(tag)) {
          const tagCandidates = buildVocabularyFilterCandidates('tag', tag);
          if (tagCandidates.length > 0) {
            query += ` AND (${tagCandidates.map((_, index) => {
              const currentIndex = paramIndex + index;
              return `(tag = $${currentIndex} OR tag LIKE $${currentIndex}||',%' OR tag LIKE '%,'||$${currentIndex} OR tag LIKE '%,'||$${currentIndex}||',%')`;
            }).join(' OR ')})`;
            params.push(...tagCandidates);
            paramIndex += tagCandidates.length;
          }
        }

        const rawTextbookValues = toQueryList(finalTextbooks).filter((item) => item !== '全部');
        const numericTextbookIds = rawTextbookValues.filter((item) => /^\d+$/.test(item));
        let textbookRows = [];
        if (numericTextbookIds.length > 0) {
          const textbookResult = await pool.query(
            'SELECT id, name FROM textbooks WHERE id = ANY($1::int[])',
            [numericTextbookIds.map((item) => Number(item))],
          );
          textbookRows = textbookResult.rows;
        }

        const textbookFilter = buildVocabularyTextbookFilter({
          textbookValues: resolveTextbookFilterNames(rawTextbookValues, textbookRows),
          lessonValues: toQueryList(finalLessons).filter((item) => item !== '全部'),
          startParamIndex: paramIndex,
        });
        if (textbookFilter.clauses.length > 0) {
          query += ` AND ${textbookFilter.clauses.map((clause) => `(${clause})`).join(' AND ')}`;
          params.push(...textbookFilter.params);
          paramIndex = textbookFilter.nextParamIndex;
        }

        if (search) {
          query += ` AND (japanese ILIKE $${paramIndex} OR pronunciation ILIKE $${paramIndex})`;
          params.push(`%${search}%`);
          paramIndex++;
        }

        const countQuery = `SELECT COUNT(*) FROM vocabulary WHERE ${query.replace('SELECT * FROM vocabulary WHERE ', '')}`;
        const countResult = await pool.query(countQuery, params);
        const total = parseInt(countResult.rows[0].count, 10);

        const offset = (parsedPage.value - 1) * parsedLimit.value;
        query += ' ORDER BY id ASC LIMIT $' + paramIndex + ' OFFSET $' + (paramIndex + 1);
        params.push(parsedLimit.value, offset);

        const result = await pool.query(query, params);
        const responseData = { data: result.rows, total };

        cache.set(cacheKey, responseData, 5 * 60 * 1000);
        return successResponse(res, responseData);
      } catch (error) {
        handleError(error, req, res);
      }
      break;

    case 'POST':
      try {
        const {
          batch,
          japanese,
          pronunciation,
          chinese,
          level,
          category,
          pitch_accent,
          tag,
          examples,
          textbook,
          lesson,
        } = req.body;

        if (batch && Array.isArray(batch)) {
          if (batch.length === 0) {
            return successResponse(res, [], '批量导入成功');
          }
          const results = await insertVocabularyRecords(batch);
          cache.clear();
          return successResponse(res, results, '批量导入成功');
        }

        const normalizedItem = normalizeVocabularyRecord({
          japanese,
          pronunciation,
          chinese,
          level,
          category,
          pitch_accent,
          tag,
          examples,
          textbook,
          lesson,
        });

        const inserted = await insertVocabularyRecords([normalizedItem]);
        if (inserted.length === 0) {
          return res.status(409).json({ success: false, error: { code: 'DUPLICATE_RESOURCE', message: '词汇已存在' } });
        }
        cache.clear();
        return successResponse(res, inserted[0], '词汇添加成功');
      } catch (error) {
        handleVocabularyWriteError(error, req, res);
      }
      break;

    case 'PUT':
      try {
        const { id } = req.query;
        const normalizedItem = normalizeVocabularyRecord(req.body);

        let query;
        let params;

        try {
          query = `UPDATE vocabulary 
                   SET japanese = $1, pronunciation = $2, chinese = $3, level = $4, 
                       category = $5, pitch_accent = $6, tag = $7, examples = $8, 
                       textbook = $9, lesson = $10, updated_at = CURRENT_TIMESTAMP
                   WHERE id = $11
                   RETURNING *`;
          params = [
            normalizedItem.japanese,
            normalizedItem.pronunciation,
            normalizedItem.chinese,
            normalizedItem.level,
            normalizedItem.category,
            normalizedItem.pitch_accent,
            normalizedItem.tag,
            JSON.stringify(normalizedItem.examples || []),
            normalizedItem.textbook,
            normalizedItem.lesson,
            id,
          ];
          const result = await pool.query(query, params);
          cache.clear();
          return successResponse(res, result.rows[0], '词汇更新成功');
        } catch (error) {
          console.log('Falling back to original schema without textbook and lesson');
          query = `UPDATE vocabulary 
                   SET japanese = $1, pronunciation = $2, chinese = $3, level = $4, 
                       category = $5, pitch_accent = $6, tag = $7, examples = $8, 
                       updated_at = CURRENT_TIMESTAMP
                   WHERE id = $9
                   RETURNING *`;
          params = [
            normalizedItem.japanese,
            normalizedItem.pronunciation,
            normalizedItem.chinese,
            normalizedItem.level,
            normalizedItem.category,
            normalizedItem.pitch_accent,
            normalizedItem.tag,
            JSON.stringify(normalizedItem.examples || []),
            id,
          ];
          const result = await pool.query(query, params);
          cache.clear();
          return successResponse(res, result.rows[0], '词汇更新成功');
        }
      } catch (error) {
        handleVocabularyWriteError(error, req, res);
      }
      break;

    case 'DELETE':
      try {
        const { id } = req.query;

        await pool.query('DELETE FROM vocabulary WHERE id = $1', [id]);
        cache.clear();

        return successResponse(res, null, '词汇删除成功');
      } catch (error) {
        handleError(error, req, res);
      }
      break;

    default:
      res.status(405).json({ success: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' } });
  }
}

export default withAdminForMethods(handler);
