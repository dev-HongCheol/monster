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

/** 절 본문에서 번호 매긴 최상위 항목(`1. ...`, `2. ...`)을 번호별 맵으로 추출한다. */
function extractNumberedItems(section: string): Map<number, string> {
  const items = new Map<number, string>();
  for (const line of section.replace(/\r\n/g, '\n').split('\n')) {
    const match = /^(\d+)\.\s+(.*)$/.exec(line.trim());
    if (match) {
      items.set(Number(match[1]), normalizeText(match[2]));
    }
  }
  return items;
}

describe('컨텍스트 절감 지침 정적 계약 (F177 · F165)', () => {
  it('ops-skill-routing.md 신설 절이 크기 기준·필수 독서 예외·4단계 단일 위임·아카이브 중복 확인을 담는다', () => {
    const section = extractSection(
      readDoc('docs/development/spec/ops-skill-routing.md'),
      ROUTING_HEADING,
    );
    const norm = normalizeText(section);
    const delegationSteps = extractNumberedItems(
      extractSection(section, '### 단일 조사 서브에이전트 위임 판정 순서'),
    );

    expect(section).not.toBe('');
    expect(norm).toContain('200줄');
    expect(norm).toContain('15,000 B');
    expect(norm).toContain('필수 독서');

    expect(delegationSteps.get(1) ?? '').toContain('직접 처리');
    expect(delegationSteps.get(2) ?? '').toMatch(/범위.*좁힌다/);
    const step3 = delegationSteps.get(3) ?? '';
    expect(step3).toContain('5개');
    expect(step3).toContain('30 KB');
    expect(step3).toContain('초기 운영 기준');
    expect(step3).toContain('단일');
    expect(step3).toContain('읽기 전용');
    expect(delegationSteps.get(4) ?? '').toMatch(/비용.*직접 처리/);

    expect(norm).toContain('쓰기 명령 금지');
    expect(norm).toContain('2,000토큰');
    expect(norm).toContain('직접 확인');
    expect(norm).toMatch(/삽입 위치.*아카이브 전체에서 대상 ID의 실제 항목 시작 부분/);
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
    expect(normalizeText(rule2 ?? '')).toMatch(
      /subagent_type:"Explore"\s*→\s*invoke_subagent\("research"\)/,
    );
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
    expect(statusNorm).toMatch(/삽입 위치.*아카이브 전체에서 대상 ID의 실제 항목 시작 부분/);
    expect(statusSection).toContain(`../spec/ops-skill-routing.md${ROUTING_ANCHOR}`);

    const syncNorm = normalizeText(syncSection);
    const syncSteps = [...extractNumberedItems(syncSection).values()];
    const findStep = (pattern: RegExp) => syncSteps.find((step) => pattern.test(step)) ?? '';

    expect(findStep(/node \.claude\/lib\/gbrain-sync\.mjs/)).toContain('미설치');
    expect(findStep(/실패/)).toMatch(/갱신 완료로 처리하지 않고.*ops-gbrain\.md.*§6\.2/);
    expect(findStep(/sync_brain/)).toContain('우회하지 않는다');
    expect(findStep(/삭제/)).toMatch(/페이지.*확인.*정리/);
    expect(findStep(/\/mcp/)).toMatch(/재연결.*새 세션/);
    expect(findStep(/sources_status/)).toMatch(/last_sync_at.*last_commit/);
    expect(syncNorm).not.toContain('gbrain serve를 내렸다가');
  });
});
