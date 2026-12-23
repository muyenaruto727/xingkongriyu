const pool = require('../../../lib/db');
const { handleError, successResponse } = require('../../../lib/errorHandler');
const { withAdminForMethods } = require('../../../lib/apiAuth');
const { parseIntegerParam } = require('../../../lib/requestValidation');
const { normalizeQuestionTagForType } = require('../../../lib/questionTags');
const {
  resolveTextbookFilterNames,
  buildVocabularyTextbookFilter,
} = require('../../../lib/vocabularyTextbookFilter');

function serializeCommaList(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean).join(',');
  }

  return String(value || '').trim();
}

function toQueryList(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === '') return [];
  return String(value).split(',').map((item) => item.trim()).filter(Boolean);
}

function normalizeQuestionMetadata({ is_real_exam, real_exam_year, textbook, textbooks, lesson, lessons }) {
  const isRealExam = is_real_exam === true || is_real_exam === 'true';

  if (isRealExam) {
    const year = Number(real_exam_year);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      return { error: '真题年份必须是四位数字' };
    }

    return {
      isRealExam,
      realExamYear: year,
      textbook: '',
      lesson: '',
    };
  }

  return {
    isRealExam,
    realExamYear: null,
    textbook: serializeCommaList(textbook ?? textbooks),
    lesson: serializeCommaList(lesson ?? lessons),
  };
}

async function handler(req, res) {
  const { method, query } = req;
  const { id, level, type, is_real_exam, textbooks, lessons, textbook, lesson, page = 1, limit = 10 } = query;

  try {
    switch (method) {
      case 'GET':
        const { export: isExport } = query;
        const parsedPage = parseIntegerParam(page, { name: 'page', min: 1, max: 10000, defaultValue: 1 });
        const parsedLimit = parseIntegerParam(limit, { name: 'limit', min: 1, max: 100, defaultValue: 10 });
        if (!isExport && (parsedPage.error || parsedLimit.error)) {
          return res.status(400).json({ error: parsedPage.error || parsedLimit.error });
        }
        let sql = 'SELECT * FROM questions WHERE 1=1';
        const params = [];
        let paramIndex = 1;

        if (level) {
          sql += ` AND level = $${paramIndex}`;
          params.push(level);
          paramIndex++;
        }

        if (type) {
          sql += ` AND question_type = $${paramIndex}`;
          params.push(type);
          paramIndex++;
        }

        if (is_real_exam !== undefined) {
          sql += ` AND is_real_exam = $${paramIndex}`;
          params.push(is_real_exam === 'true' || is_real_exam === true);
          paramIndex++;
        }

        const rawTextbookValues = toQueryList(textbooks || textbook).filter((item) => item && item !== '全部');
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
          lessonValues: toQueryList(lessons || lesson).filter((item) => item && item !== '全部'),
          startParamIndex: paramIndex,
        });
        if (textbookFilter.clauses.length > 0) {
          sql += ` AND ${textbookFilter.clauses.map((clause) => `(${clause})`).join(' AND ')}`;
          params.push(...textbookFilter.params);
          paramIndex = textbookFilter.nextParamIndex;
        }

        sql += ' ORDER BY created_at DESC';

        // 如果是导出，获取所有数据
        if (!isExport) {
          // 添加分页
          const offset = (parsedPage.value - 1) * parsedLimit.value;
          sql += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
          params.push(parsedLimit.value, offset);
        }

        const result = await pool.query(sql, params);

        // 如果是导出，直接返回所有数据
        if (isExport) {
          return successResponse(res, result.rows);
        }

        // 获取总数
        let countSql = 'SELECT COUNT(*) as total FROM questions WHERE 1=1';
        const countParams = [];
        let countParamIndex = 1;

        if (level) {
          countSql += ` AND level = $${countParamIndex}`;
          countParams.push(level);
          countParamIndex++;
        }

        if (type) {
          countSql += ` AND question_type = $${countParamIndex}`;
          countParams.push(type);
          countParamIndex++;
        }

        if (is_real_exam !== undefined) {
          countSql += ` AND is_real_exam = $${countParamIndex}`;
          countParams.push(is_real_exam === 'true' || is_real_exam === true);
          countParamIndex++;
        }

        if (textbookFilter.clauses.length > 0) {
          countSql += ` AND ${textbookFilter.clauses.map((clause) => `(${clause})`).join(' AND ')}`;
          countParams.push(...textbookFilter.params);
        }

        const countResult = await pool.query(countSql, countParams);
        const total = parseInt(countResult.rows[0].total);

        const responseData = {
          data: result.rows,
          pagination: {
            page: parsedPage.value,
            limit: parsedLimit.value,
            total
          }
        };
        return successResponse(res, responseData);
        break;

      case 'POST':
        const {
          batch,
          question_text,
          question_type,
          options,
          correct_answer,
          explanation,
          level: qLevel,
          is_real_exam: reqIsRealExam,
          category,
          tag,
          passage,
          audio_url,
          grammarPassage,
          questions,
          real_exam_year,
          textbook,
          textbooks,
          lesson,
          lessons,
        } = req.body;
        const isDuplicateQuestion = async (item) => {
          const duplicateResult = await pool.query(
            'SELECT id FROM questions WHERE question_text = $1 AND question_type = $2 AND level = $3 LIMIT 1',
            [item.question_text, item.question_type, item.level]
          );
          return duplicateResult.rows.length > 0;
        };

        // 处理批量导入
        if (batch && Array.isArray(batch)) {
          const results = [];
          for (const item of batch) {
            const metadata = normalizeQuestionMetadata(item);
            if (metadata.error) {
              return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: metadata.error } });
            }
            if (await isDuplicateQuestion(item)) {
              continue;
            }
            const normalizedTag = normalizeQuestionTagForType(item.question_type, item.tag);
            const insertResult = await pool.query(
              `INSERT INTO questions
               (question_text, question_type, options, correct_answer, explanation, level, is_real_exam, category, tag, passage, audio_url, real_exam_year, textbook, lesson)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
               RETURNING *`,
              [item.question_text, item.question_type, item.options, item.correct_answer, item.explanation, item.level, metadata.isRealExam, item.category || '', normalizedTag, item.passage || '', item.audio_url || '', metadata.realExamYear, metadata.textbook, metadata.lesson]
            );
            results.push(insertResult.rows[0]);
          }
          return successResponse(res, results, '批量导入成功');
        }

        const metadata = normalizeQuestionMetadata({ is_real_exam: reqIsRealExam, real_exam_year, textbook, textbooks, lesson, lessons });
        if (metadata.error) {
          return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: metadata.error } });
        }

        if ((question_type === 'reading' || (question_type === 'grammar' && category === 'text_grammar')) && questions && questions.length > 0) {
          // 处理阅读题和文法题的文章语法类别的多个题目组
          const insertedQuestions = [];
          const normalizedTag = normalizeQuestionTagForType(question_type, tag);
          for (const q of questions) {
            const currentPassage = (question_type === 'grammar' && category === 'text_grammar') ? grammarPassage : passage;
            if (await isDuplicateQuestion({ question_text: q.question_text, question_type, level: qLevel })) {
              continue;
            }
            const insertResult = await pool.query(
              `INSERT INTO questions
               (question_text, question_type, options, correct_answer, explanation, level, is_real_exam, category, tag, passage, audio_url, real_exam_year, textbook, lesson)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
               RETURNING *`,
              [q.question_text, question_type, q.options, q.correct_answer, q.explanation, qLevel, metadata.isRealExam, category, normalizedTag, currentPassage, audio_url, metadata.realExamYear, metadata.textbook, metadata.lesson]
            );
            insertedQuestions.push(insertResult.rows[0]);
          }
          return successResponse(res, { questions: insertedQuestions }, '题目组添加成功');
        } else {
          if (await isDuplicateQuestion({ question_text, question_type, level: qLevel })) {
            return res.status(409).json({ success: false, error: { code: 'DUPLICATE_RESOURCE', message: '题目已存在' } });
          }
          // 处理其他类型的题目
          const normalizedTag = normalizeQuestionTagForType(question_type, tag);
          const insertResult = await pool.query(
            `INSERT INTO questions
             (question_text, question_type, options, correct_answer, explanation, level, is_real_exam, category, tag, passage, audio_url, real_exam_year, textbook, lesson)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
             RETURNING *`,
            [question_text, question_type, options, correct_answer, explanation, qLevel, metadata.isRealExam, category, normalizedTag, passage, audio_url, metadata.realExamYear, metadata.textbook, metadata.lesson]
          );
          return successResponse(res, insertResult.rows[0], '题目添加成功');
        }
        break;

      case 'PUT':
        if (!id) {
          res.status(400).json({ success: false, error: { code: 'MISSING_ID', message: 'Missing question ID' } });
          return;
        }

        const {
          question_text: updateText,
          question_type: updateType,
          options: updateOptions,
          correct_answer: updateAnswer,
          explanation: updateExplanation,
          level: updateLevel,
          is_real_exam: updateIsRealExam,
          category: updateCategory,
          tag: updateTag,
          passage: updatePassage,
          audio_url: updateAudioUrl,
          grammarPassage: updateGrammarPassage,
          real_exam_year: updateRealExamYear,
          textbook: updateTextbook,
          textbooks: updateTextbooks,
          lesson: updateLesson,
          lessons: updateLessons,
        } = req.body;

        const currentPassage = (updateType === 'grammar' && updateCategory === 'text_grammar') ? updateGrammarPassage : updatePassage;
        const normalizedTag = normalizeQuestionTagForType(updateType, updateTag);
        const updateMetadata = normalizeQuestionMetadata({
          is_real_exam: updateIsRealExam,
          real_exam_year: updateRealExamYear,
          textbook: updateTextbook,
          textbooks: updateTextbooks,
          lesson: updateLesson,
          lessons: updateLessons,
        });
        if (updateMetadata.error) {
          return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: updateMetadata.error } });
        }
        const updateResult = await pool.query(
          `UPDATE questions
           SET question_text = $1, question_type = $2, options = $3, correct_answer = $4,
               explanation = $5, level = $6, is_real_exam = $7, category = $8, tag = $9, passage = $10, audio_url = $11, real_exam_year = $12, textbook = $13, lesson = $14, updated_at = CURRENT_TIMESTAMP
           WHERE id = $15
           RETURNING *`,
          [updateText, updateType, updateOptions, updateAnswer, updateExplanation, updateLevel, updateMetadata.isRealExam, updateCategory, normalizedTag, currentPassage, updateAudioUrl, updateMetadata.realExamYear, updateMetadata.textbook, updateMetadata.lesson, parseInt(id)]
        );
        return successResponse(res, updateResult.rows[0], '题目更新成功');
        break;

      case 'DELETE':
        if (!id) {
          res.status(400).json({ success: false, error: { code: 'MISSING_ID', message: 'Missing question ID' } });
          return;
        }
        await pool.query('DELETE FROM questions WHERE id = $1', [parseInt(id)]);
        return successResponse(res, null, '题目删除成功');
        break;

      default:
        res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
        res.status(405).json({ success: false, error: { code: 'METHOD_NOT_ALLOWED', message: `Method ${method} Not Allowed` } });
    }
  } catch (error) {
    handleError(error, req, res);
  }
}

export default withAdminForMethods(handler);
