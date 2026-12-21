/**
 * 컨텍스트 절감 지침(`F177`·`F165`) 정적 계약 테스트.
 *
 * `ops-skill-routing.md` 신설 절, `CLAUDE.md`·`GEMINI.md` 진입 포인터,
 * `planning.md`·`implementation.md`·`pr-ready.md` 절차 문서의 핵심 계약과
 * 제거 대상 구 표현을 절(section) 범위와 백틱·공백 정규화 기준으로 검증한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

const ROUTING_ANCHOR = '#컨텍스트-절감--경량-조회와-조사-서브에이전트';
const ROUTING_HEADING = '## 컨텍스트 절감 — 경량 조회와 조사 서브에이전트';

function readDoc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

/**
 * 지정한 마크다운 제목(`headingPrefix`)부터 다음 동급 이상 제목 전까지의 절 본문을 추출한다.
 * 인라인 백틱·연속 공백을 정규화할 때 다른 절 문구가 섞여 거짓 통과하지 않도록 범위를 좁힌다.
 */
function extractSection(markdown: string, headingPrefix: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((line) => line.startsWith(headingPrefix));
  if (start === -1) return '';
  const levelMatch = /^(#+)\s/.exec(headingPrefix);
  const level = levelMatch ? levelMatch[1].length : 2;
  const endRel = lines.slice(start + 1).findIndex((line) => {
    const m = /^(#+)\s/.exec(line);
    return m !== null && m[1].length <= level;
  });
  const end = endRel === -1 ? lines.length : start + 1 + endRel;
  return lines.slice(start, end).join('\n');
}

/** 백틱 제거 및 연속 공백 1칸 축소로 구 표현 검출과 문구 검증이 서식 차이에 흔들리지 않게 한다. */
function normalizeText(text: string): string {
  return text.replace(/`/g, '').replace(/\s+/g, ' ').trim();
}

describe('컨텍스트 절감 지침 정적 계약 (F177 · F165)', () => {
  it('ops-skill-routing.md 신설 절이 크기 기준·필수 독서 예외·단일 위임 안전 조건을 담는다', () => {
    const section = extractSection(
      readDoc('docs/development/spec/ops-skill-routing.md'),
      ROUTING_HEADING,
    );
    const norm = normalizeText(section);

    expect(section).not.toBe('');
    expect(norm).toContain('200줄');
    expect(norm).toContain('15,000 B');
    expect(norm).toContain('필수 독서');
    expect(norm).toContain('5개');
    expect(norm).toContain('30 KB');
    expect(norm).toContain('초기 운영 기준');
    expect(norm).toContain('단일');
    expect(norm).toContain('읽기 전용');
    expect(norm).toContain('쓰기 명령 금지');
    expect(norm).toContain('2,000토큰');
    expect(norm).toContain('직접 확인');
  });

  it('CLAUDE.md 0단계 절이 부분 읽기·조사 분리 원칙과 유효한 정본 앵커 링크를 가리킨다', () => {
    const section = extractSection(readDoc('CLAUDE.md'), '### 작업 시작과 사람 게이트');
    const norm = normalizeText(section);

    expect(norm).toContain('부분 읽기');
    expect(norm).toContain('단일 읽기 전용 조사 서브에이전트');
    expect(section).toContain(`docs/development/spec/ops-skill-routing.md${ROUTING_ANCHOR}`);
  });

  it('GEMINI.md 2번 규칙 줄에 Explore -> invoke_subagent("research") 대응이 있다', () => {
    const lines = readDoc('GEMINI.md').replace(/\r\n/g, '\n').split('\n');
    const rule2 = lines.find((line) => line.startsWith('2. '));

    expect(rule2).toBeDefined();
    expect(rule2).toContain('Explore');
    expect(rule2).toContain('invoke_subagent("research")');
  });

  it('planning.md 설계 점검 절이 정본 앵커를 참조하고 planning·implementation 35% 문구가 통일된다', () => {
    const planning = readDoc('docs/development/workflow/planning.md');
    const planningDesign = extractSection(planning, '## 요구사항 검토와 작은 PR 분할');
    const planningGate = extractSection(planning, '## 나가는 게이트: `approve-plan`');
    const implGate = extractSection(
      readDoc('docs/development/workflow/implementation.md'),
      '## 나가는 게이트: `start-verification`',
    );

    expect(planningDesign).toContain(`../spec/ops-skill-routing.md${ROUTING_ANCHOR}`);

    const planningGateNorm = normalizeText(planningGate);
    expect(planningGateNorm).toContain('/compact 지양');
    expect(planningGateNorm).not.toContain('/compact나 새 세션');

    const implGateNorm = normalizeText(implGate);
    expect(implGateNorm).toContain('/compact 지양');
    expect(implGateNorm).not.toContain('/compact나 새 세션');
  });

  it('pr-ready.md §1이 부분 읽기·중복 확인을, §3이 gbrain-sync.mjs 안전 완결 절차를 담고 구 문구를 제거한다', () => {
    const prReady = readDoc('docs/development/workflow/pr-ready.md');
    const statusSection = extractSection(prReady, '## 1. 상태 표시 확정');
    const syncSection = extractSection(prReady, '## 3. gbrain 색인 갱신');

    const statusNorm = normalizeText(statusSection);
    expect(statusNorm).toContain('키워드 검색');
    expect(statusNorm).toContain('부분 읽기');
    expect(statusSection).toContain(`../spec/ops-skill-routing.md${ROUTING_ANCHOR}`);

    const syncNorm = normalizeText(syncSection);
    expect(syncNorm).toContain('node .claude/lib/gbrain-sync.mjs');
    expect(syncNorm).toContain('sync_brain');
    expect(syncNorm).toContain('우회하지 않는다');
    expect(syncNorm).toContain('삭제');
    expect(syncNorm).toContain('/mcp');
    expect(syncNorm).toContain('새 세션');
    expect(syncNorm).toContain('last_sync_at');
    expect(syncNorm).toContain('last_commit');
    expect(syncNorm).not.toContain('gbrain serve를 내렸다가');
  });
});
