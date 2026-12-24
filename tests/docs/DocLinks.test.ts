/**
 * 마크다운 링크·앵커 검사의 명세와 레포 전체 회귀망.
 *
 * 이 파일은 슬라이스에 묶이지 않는다. `canon-spec-move`가 도구를 세웠지만, 앞으로 문서를
 * 옮기거나 제목을 고칠 때마다 깨진 참조를 잡는 것이 이 그물의 일이다. 슬라이스 이름이 붙은
 * `CanonSpecMove.test.ts`에는 이번 이동이 끝났는지만 두고 여기와 섞지 않는다.
 *
 * `pnpm wf check-links`도 `.claude/lib/link-check.mjs`의 같은 함수를 vitest 없이 직접 부른다 —
 * CLI에 판정을 복사하지 않고 공용 모듈 한 벌을 공유한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  CANON_SCOPE,
  collectAnchors,
  extractLinks,
  findBrokenLinks,
  findCanonToHistoryLinks,
  findDeprecatedDecisionFiles,
  findMismatchedLinkLabels,
  resolveTarget,
  slugifyHeading,
} from '../../.claude/lib/link-check.mjs';
import { cleanupSandboxes, git, makeRepo } from '../workflow/helpers/WfSandbox';
import { findTrackedFiles, loadDocs, ROOT } from './helpers/DocFs';

afterAll(cleanupSandboxes);

describe('extractLinks — 무엇을 링크로 세는가', () => {
  it('평범한 상대 링크를 센다', () => {
    expect(extractLinks('본문 [규약](../spec/code-conventions.md) 참고.')).toEqual([
      { line: 1, target: '../spec/code-conventions.md' },
    ]);
  });

  it('줄 번호를 1부터 보고한다', () => {
    const md = ['첫 줄', '', '셋째 줄에 [링크](a.md)가 있다.'].join('\n');
    expect(extractLinks(md)[0].line).toBe(3);
  });

  it('인라인 코드 스팬 안의 링크는 세지 않는다', () => {
    // `spec/ops-gbrain.md` §5.5가 링크 문법을 설명하려고 본문에 적어 둔 형태다. 예외 목록을
    // 만들지 않고 추출기가 스팬을 벗겨서 해결한다 — 예외 목록은 한 번 생기면 계속 자란다.
    const md = '이 레포는 `[표시](../qa/foo.md)` 같은 상대 경로 링크가 주류다.';
    expect(extractLinks(md)).toEqual([]);
  });

  it('코드 펜스 안의 링크는 세지 않는다', () => {
    const md = ['```md', '[예시](없는파일.md)', '```', '', '[진짜](real.md)'].join('\n');
    expect(extractLinks(md)).toEqual([{ line: 5, target: 'real.md' }]);
  });

  it('이미지 링크도 대상에 넣는다', () => {
    // `!`가 붙어도 가리키는 파일이 없으면 렌더가 깨지는 것은 같다.
    expect(extractLinks('![상태 머신](./assets/workflow.svg)')).toEqual([
      { line: 1, target: './assets/workflow.svg' },
    ]);
  });

  it('타입·정규식 표기를 링크로 오탐하지 않는다', () => {
    // 레포에 `[number, number][]`·`[A-Z][0-9]` 꼴이 열 군데쯤 있다. 참조 스타일 링크
    // (`[표시][라벨]`)를 지원할 필요는 없고, 조용하기만 하면 된다.
    const md = '좌표는 `[number, number][]`이고 패턴은 [A-Z][0-9]다.';
    expect(extractLinks(md)).toEqual([]);
  });

  it('외부 링크도 일단 뽑는다 — 거르는 것은 resolveTarget의 일이다', () => {
    expect(extractLinks('[gstack](https://github.com/x/y)')).toEqual([
      { line: 1, target: 'https://github.com/x/y' },
    ]);
  });

  it('줄 앞쪽에 이모지가 있어도 코드 스팬 뒤의 링크를 찾는다', () => {
    // 정규식이 주는 인덱스는 UTF-16 단위인데 문자열을 코드포인트로 쪼개면 서로게이트 쌍
    // 하나마다 좌표가 한 칸씩 어긋난다. 그러면 코드 스팬을 덮는 구간이 왼쪽으로 밀려
    // 바로 뒤의 `](`까지 지워지고, 링크가 통째로 검사 밖으로 사라진다. 두 백로그 파일의
    // 링크 여섯 개가 실제로 그렇게 빠져 있었다 — 하필 가장 자주 고치는 파일이다.
    const md = '| F1 | 🔧🎨 항목 | 상세는 [`backlog.md`](backlog.md) 참조 |';
    expect(extractLinks(md)).toEqual([{ line: 1, target: 'backlog.md' }]);
  });
});

describe('slugifyHeading — GitHub 앵커 규칙', () => {
  it('공백을 하이픈으로 바꾸고 ASCII는 소문자로 내린다', () => {
    expect(slugifyHeading('Enemy System')).toBe('enemy-system');
  });

  it('구두점을 지우되 그 자리의 공백을 합치지 않는다', () => {
    // `## 8. 전투 · 마법 시스템`이 실제로 `#8-전투--마법-시스템`으로 링크된다. 공백을 접는
    // 순진한 슬러그화는 이 **멀쩡한 링크를 깨진 것으로** 신고한다.
    expect(slugifyHeading('8. 전투 · 마법 시스템')).toBe('8-전투--마법-시스템');
  });

  it('괄호를 지운다', () => {
    expect(slugifyHeading('9. 적 시스템 (Enemy System)')).toBe('9-적-시스템-enemy-system');
  });

  it('제목 안의 굵게·코드 표기를 벗긴 뒤 슬러그화한다', () => {
    expect(slugifyHeading('**주석** 기준과 `t()` 호출')).toBe('주석-기준과-t-호출');
  });

  it('한글을 그대로 남긴다', () => {
    expect(slugifyHeading('폴더 구조')).toBe('폴더-구조');
  });

  it('밑줄은 남긴다 — GitHub가 슬러그에 그대로 두는 문자다', () => {
    // 기울임 기호를 벗기면서 `_`까지 지우면 `_move`·`SYMLINK_NOT_ALLOWED`처럼 식별자가
    // 든 제목의 슬러그가 GitHub와 갈린다. 레포에 그런 제목이 서른셋 있어서, 누가 그중
    // 하나에 앵커를 걸면 멀쩡한 링크가 깨진 것으로 신고된다.
    expect(slugifyHeading('snake_case 규칙')).toBe('snake_case-규칙');
  });
});

describe('collectAnchors — 문서가 제공하는 앵커', () => {
  it('제목을 순서대로 슬러그화한다', () => {
    const md = ['# 제목', '', '## 폴더 구조', '', '### 주석 기준'].join('\n');
    expect(collectAnchors(md)).toEqual(['제목', '폴더-구조', '주석-기준']);
  });

  it('같은 제목이 두 번이면 뒤에 -1을 붙인다', () => {
    // `environment-setup.md`의 `## 설치 확인` 중복이 실물이다. 접미사를 안 붙이면
    // `#설치-확인-1`을 가리키는 멀쩡한 링크가 깨진 것으로 잡힌다.
    const md = ['## 설치 확인', '## 설치 확인', '## 설치 확인'].join('\n');
    expect(collectAnchors(md)).toEqual(['설치-확인', '설치-확인-1', '설치-확인-2']);
  });

  it('코드 펜스 안의 # 줄은 제목이 아니다', () => {
    const md = ['## 진짜 제목', '', '```bash', '# 셸 주석이지 제목이 아니다', '```'].join('\n');
    expect(collectAnchors(md)).toEqual(['진짜-제목']);
  });

  it('CRLF 문서에서도 제목을 찾는다', () => {
    // 이 레포는 줄 끝을 섞어 쓴다 — `art-generation-playbook.md`는 CRLF이고 `conventions.md`는
    // LF다. 줄 끝의 `\r`를 그대로 두면 제목 정규식이 하나도 안 맞아 그 문서의 앵커가 **전부**
    // 없는 것이 되고, 멀쩡한 링크 열한 개가 깨진 것으로 신고된다(실제로 그렇게 났다).
    expect(collectAnchors('## 폴더 구조\r\n\r\n본문\r\n')).toEqual(['폴더-구조']);
  });
});

describe('resolveTarget — 링크를 레포 상대 경로로 푼다', () => {
  it('문서 위치를 기준으로 상대 경로를 푼다', () => {
    expect(resolveTarget('docs/development/spec/code-i18n.md', '../backlog.md')).toEqual({
      path: 'docs/development/backlog.md',
      anchor: '',
    });
  });

  it('세션 문서에서 ../planning/은 레포 루트가 아니라 development 아래로 풀린다', () => {
    // 상위 폴더 단계를 하나 덜 올라가면 `docs/planning/`이 아니라 `docs/development/planning/`으로
    // 풀려 링크가 깨진다. 한 단계를 더 올라가야 `docs/planning/`이다.
    expect(
      resolveTarget(
        'docs/development/sessions/2026-05-16-cocos-setup-plan.md',
        '../planning/roadmap.md',
      ),
    ).toEqual({ path: 'docs/development/planning/roadmap.md', anchor: '' });
  });

  it('결과 구분자는 항상 슬래시다', () => {
    // Windows에서 `path.relative`가 역슬래시를 뱉으면 그 경로는 git 추적 목록과 영영
    // 일치하지 않아, 멀쩡한 링크가 전부 깨진 것으로 잡힌다.
    const r = resolveTarget('docs/development/spec/ops-build.md', '../../planning/roadmap.md');
    expect(r?.path).toBe('docs/planning/roadmap.md');
    expect(r?.path).not.toContain('\\');
  });

  it('앵커를 경로에서 떼어 낸다', () => {
    expect(resolveTarget('docs/a.md', 'b.md#폴더-구조')).toEqual({
      path: 'docs/b.md',
      anchor: '폴더-구조',
    });
  });

  it('앵커 전용 링크는 자기 파일을 가리킨다', () => {
    expect(resolveTarget('docs/a.md', '#주석-기준')).toEqual({
      path: 'docs/a.md',
      anchor: '주석-기준',
    });
  });

  it('외부 주소는 검사 대상이 아니다', () => {
    expect(resolveTarget('docs/a.md', 'https://example.com')).toBeNull();
    expect(resolveTarget('docs/a.md', 'http://example.com')).toBeNull();
    expect(resolveTarget('docs/a.md', 'mailto:x@y.z')).toBeNull();
  });

  it('역슬래시를 슬래시로 고쳐 주지 않는다', () => {
    // 고쳐 주면 Windows에서만 통과하고 GitHub에서는 404가 나는 링크가 생긴다. GitHub는
    // `spec\code-conventions.md`를 통째로 한 파일명으로 읽는다. 검사기의 답이 도는 OS에
    // 따라 갈리는 것이 이 가드가 막으려던 바로 그 형태이므로, 원문을 그대로 들고 가서
    // 추적 목록과 안 맞는 것으로 끝낸다.
    expect(resolveTarget('docs/a.md', 'spec\\code-conventions.md')?.path).toBe(
      'docs/spec\\code-conventions.md',
    );
  });

  it('슬래시로 시작하는 대상은 레포 루트로 풀지 않는다', () => {
    // GitHub는 `/docs/b.md`를 사이트 루트로 읽어 404를 낸다. 레포 루트로 해석해 통과시키면
    // 검사기만 초록이고 실제 문서에서는 깨진다.
    expect(resolveTarget('docs/a.md', '/docs/b.md')?.path).toBe('/docs/b.md');
  });
});

describe('findBrokenLinks — 판정', () => {
  const tracked = new Set(['docs/a.md', 'docs/spec/code-conventions.md']);

  it('가리키는 파일이 추적 목록에 없으면 잡는다', () => {
    const docs = [{ path: 'docs/a.md', content: '[없다](없는파일.md)' }];
    expect(findBrokenLinks(docs, tracked)).toEqual([
      { file: 'docs/a.md', line: 1, target: '없는파일.md', reason: 'missing-file' },
    ]);
  });

  it('대소문자가 다르면 깨진 것으로 잡는다', () => {
    // 존재 판정이 정확한 문자열 비교라서 얻는 성질이다. `fs.existsSync`로 하면 대소문자를
    // 무시하는 Windows에서 이 오타가 통과하고 GitHub에서만 깨진다.
    const docs = [{ path: 'docs/a.md', content: '[규약](spec/Code-Conventions.md)' }];
    expect(findBrokenLinks(docs, tracked)).toHaveLength(1);
  });

  it('파일은 있는데 앵커가 없으면 missing-anchor다', () => {
    const docs = [
      { path: 'docs/a.md', content: '[규약](spec/code-conventions.md#없는절)' },
      { path: 'docs/spec/code-conventions.md', content: '## 폴더 구조' },
    ];
    expect(findBrokenLinks(docs, tracked)).toEqual([
      {
        file: 'docs/a.md',
        line: 1,
        target: 'spec/code-conventions.md#없는절',
        reason: 'missing-anchor',
      },
    ]);
  });

  it('앵커가 있으면 통과한다', () => {
    const docs = [
      { path: 'docs/a.md', content: '[규약](spec/code-conventions.md#폴더-구조)' },
      { path: 'docs/spec/code-conventions.md', content: '## 폴더 구조' },
    ];
    expect(findBrokenLinks(docs, tracked)).toEqual([]);
  });

  it('디렉터리를 가리키는 링크는 깨진 것이 아니다', () => {
    // GitHub는 폴더 링크를 그 폴더의 목록 페이지로 연다. 추적 목록에는 파일만 있으므로
    // 폴더 이름 자체는 없는데, 그걸 깨졌다고 하면 `docs/planning/` 같은 멀쩡한 안내가
    // 전부 빨간불이 된다. 그 아래에 추적되는 파일이 하나라도 있으면 통과시킨다.
    const docs = [{ path: 'docs/a.md', content: '[정본 폴더](spec/)' }];
    expect(findBrokenLinks(docs, tracked)).toEqual([]);
  });

  it('아무 파일도 없는 폴더 경로는 깨진 것으로 잡는다', () => {
    const docs = [{ path: 'docs/a.md', content: '[없는 폴더](없는곳/)' }];
    expect(findBrokenLinks(docs, tracked)).toHaveLength(1);
  });

  it('본문을 읽지 않은 파일의 앵커는 판정하지 않는다', () => {
    // 검사 대상은 `.md`뿐이라 `.html` 목업 같은 대상은 본문을 모른다. 앵커를 확인할 수 없다는
    // 이유로 깨졌다고 하면 멀쩡한 목업 링크가 전부 빨간불이 된다.
    const docs = [{ path: 'docs/a.md', content: '[규약](spec/code-conventions.md#어떤절)' }];
    expect(findBrokenLinks(docs, tracked)).toEqual([]);
  });
});

describe('CANON_SCOPE — 정본 층 판정', () => {
  it('정본 다섯 층(templates/ 포함)은 매칭한다', () => {
    const canonPaths = [
      'docs/development/templates/code-reviewer.md',
      'docs/development/spec/docs-references.md',
      'docs/design/spec/art-direction.md',
      'docs/planning/game-design.md',
      'docs/development/workflow/planning.md',
    ];
    for (const p of canonPaths) {
      expect(CANON_SCOPE.test(p), p).toBe(true);
    }
  });

  it('결정 기록·QA·초안·루트 문서는 매칭하지 않는다', () => {
    const nonCanonPaths = [
      'docs/development/sessions/2026-12-09-workflow-refactor-6-plan.md',
      'docs/qa/workflow-refactor-6-review-issues.md',
      'docs/design/ui-completeness-plan.md',
      'CLAUDE.md',
      'docs/development/templates-extra/a.md',
    ];
    for (const p of nonCanonPaths) {
      expect(CANON_SCOPE.test(p), p).toBe(false);
    }
  });
});

describe('레포 전체 회귀망', () => {
  // 한 번만 읽는다. 검사마다 `loadDocs()`를 다시 부르면 그때마다 `git ls-files`와 추적 마크다운
  // 전량을 다시 읽게 되는데, 여기서 필요한 것은 같은 시점의 같은 스냅숏이다.
  const tracked = findTrackedFiles();
  const docs = loadDocs(tracked);

  it('깨진 링크가 하나도 없다', () => {
    const broken = findBrokenLinks(docs, tracked);
    // 배열이 아니라 **줄바꿈으로 이은 한 문자열**로 비교한다. 배열로 비교하면 vitest가
    // `…(21)`로 줄여 버려서 정작 어디가 깨졌는지 안 보인다 — 고칠 수 없는 실패 메시지다.
    const report = broken.map((b) => `${b.file}:${b.line} → ${b.target} (${b.reason})`).join('\n');
    expect(report).toBe('');
  });

  it('wf check-links가 .claude/lib/link-check.mjs를 직접 import하고 구 사본은 없다', () => {
    const src = fs.readFileSync(path.join(ROOT, '.claude/workflow.mjs'), 'utf8');
    expect(src).toContain('from "./lib/link-check.mjs"');
    expect(src).toContain('findBrokenLinks(docs, tracked)');
    expect(fs.existsSync(path.join(ROOT, 'tests/docs/helpers/LinkCheck.ts'))).toBe(false);
  });

  it('표시 텍스트가 파일명이면 가리키는 파일과 같은 이름이다', () => {
    const offenders = findMismatchedLinkLabels(docs);
    expect(offenders.join('\n')).toBe('');
  });

  it('정본은 결정 기록으로 나가는 링크를 걸지 않는다', () => {
    const inScope = docs.filter((d) => CANON_SCOPE.test(d.path));

    // 층마다 최소 한 파일씩 들어 있는지 확인해 범위가 조용히 좁아지는 회귀를 막는다.
    const layers = [
      'docs/design/spec/',
      'docs/development/spec/',
      'docs/planning/',
      'docs/development/workflow/',
      'docs/development/templates/',
    ];
    const missing = layers.filter((l) => !inScope.some((d) => d.path.startsWith(l)));
    expect(missing).toEqual([]);

    expect(findCanonToHistoryLinks(docs)).toEqual([]);
  });

  it('폐지된 docs/decisions/ 아래에 추적 파일이 없다 (F75)', () => {
    expect(findDeprecatedDecisionFiles(tracked)).toEqual([]);
  });

  it('한글 파일명이 docs/decisions/에 추적되어도 findTrackedFiles가 이스케이프 없이 잡아낸다', () => {
    // `git ls-files` 기본 출력은 `core.quotepath=true`에서 비-ASCII 경로를 `"docs/decisions/\352..."`
    // 로 감싸 첫 문자가 `"`가 되므로 `startsWith('docs/decisions/')` 검사를 우회한다.
    // `-z` NUL 구분을 써서 실제 git 인덱스의 한글 경로도 원문 그대로 검출됨을 확인한다.
    const repo = makeRepo({ git: true });
    const koreanPath = 'docs/decisions/결정.md';
    const fullPath = path.join(repo, koreanPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, '# 한글 파일명 재유입 테스트\n');
    git(repo, 'add', koreanPath);

    const repoTracked = findTrackedFiles(repo);
    const strays = [...repoTracked].filter((p) => p.startsWith('docs/decisions/'));
    expect(strays).toEqual([koreanPath]);
  });
});
