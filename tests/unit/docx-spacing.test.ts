// @vitest-environment jsdom
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { PaperSection, QuestionRef } from '@/adapters/types';
import { buildPaperDocx } from '@/export/docx';
import type { ExportMode } from '@/export/options';

function question(index: number, text?: string): QuestionRef {
  const node = document.createElement('div');
  if (text !== undefined) node.innerHTML = `<div class="exam-item__cnt">${text}</div>`;
  if (text) node.innerHTML += `<div class="exam-item__opt"><div class="item answer">答${index}</div></div>`;
  return { index, qid: String(index), bankId: '1', node };
}

async function paragraphs(mode: ExportMode, sections: PaperSection[]) {
  const { blob } = await buildPaperDocx(document, {
    title: '试卷', url: '', rootSelector: 'body', meta: [], selectionReports: [], sections,
  }, { mode });
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const xml = new DOMParser().parseFromString(strFromU8(files['word/document.xml']!), 'application/xml');
  return Array.from(xml.getElementsByTagName('w:p'), (p) => p.textContent?.trim());
}

describe('DOCX 题间留白', () => {
  const sections = [
    { title: '第一节', questions: [question(1, '甲'), question(2, '乙')] },
    { title: '第二节', questions: [question(3, '丙')] },
  ];

  it('原样导出时空行在上题答案之后，不隔开题干与答案', async () => {
    expect(await paragraphs('as-is', sections)).toEqual([
      '试卷', '第一节', '甲', '答1', '', '乙', '答2', '第二节', '丙', '答3',
    ]);
  });

  it('只在同节有效题干之间留一行，跳过缺失和空题干', async () => {
    const questions = [
      question(1), question(2, '甲'), question(3, ''), question(4, '<p>&nbsp;</p>'),
      question(5), question(6, '乙'), question(7, '<p><br></p>'),
    ];
    expect(await paragraphs('questions-only', [{ title: '', questions }])).toEqual(['试卷', '甲', '', '乙']);
  });

  it('答案置末和仅答案模式不在答案之间插入空行', async () => {
    const answers = ['1.', '答1', '2.', '答2', '3.', '答3'];
    expect(await paragraphs('answers-at-end', sections)).toEqual([
      '试卷', '第一节', '甲', '', '乙', '第二节', '丙', '答案与解析', ...answers,
    ]);
    expect(await paragraphs('answers-only', sections)).toEqual(['试卷', ...answers]);
  });
});
