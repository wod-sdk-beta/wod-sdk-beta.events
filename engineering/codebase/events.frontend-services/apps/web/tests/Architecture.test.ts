import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

describe('application boundaries', () => {
  it('rejects a presentation import from application orchestration', async () => {
    const [result] = await eslint.lintText(
      "import Page from '../../presentation/review/pages/ReviewPage.vue'; void Page;",
      { filePath: 'src/application/console/Invalid.ts' },
    );
    expect(result?.messages.some((message) => message.ruleId === 'no-restricted-imports')).toBe(true);
  });

  it('allows the session integration seam', async () => {
    const [result] = await eslint.lintText("import { sessionApi } from '../../integration/session'; void sessionApi;", {
      filePath: 'src/application/console/Valid.ts',
    });
    expect(result?.messages).toEqual([]);
  });
});
