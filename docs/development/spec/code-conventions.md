# 코드 컨벤션 — Cocos Creator TypeScript

> 모든 코드 작성 시 이 문서를 기준으로 한다.

- **최초 작성:** 2026-05-19
- **상태:** CONFIRMED

---

## 파일 & 클래스 명명

- 파일명은 `PascalCase.ts` — 클래스명과 일치시킨다
- 파일 하나에 클래스 하나
- 파일 최상단 `@file` 블록 주석은 작성하지 않는다 (파일명이 이미 설명)
- **파일 크기 경고선:** 소스·테스트 파일이 **800줄 또는 UTF-8 40,960 B(40 KiB)**를 넘으면 도구 1회 읽기 상한에 근접하므로 새 기능·테스트를 누적할 때 관심사·책임 단위 분할을 검토한다. 자동 빌드 차단 게이트로 강제하지 않으며, 응집된 데이터 테이블·파서처럼 쪼개면 오히려 가독성과 유지보수가 나빠지는 파일은 예외로 둔다. 기존 초과 파일은 일괄 소급하지 않고 새 변경이 쌓이거나 별도 정리 슬라이스에서 분할한다.

---

## 컴포넌트 구조 순서

```ts
@ccclass('PlayerController')
export class PlayerController extends Component {
  // 1. @property (인스펙터 노출)
  @property(Prefab) bulletPrefab: Prefab | null = null;

  // 2. private 상태 필드 (_언더스코어 prefix)
  private _hp: number = 100;
  private _speed: number = 5; // units/sec

  // 3. 라이프사이클 (단순하면 주석 생략, 로직 누적 시 한 줄 설명)
  onLoad() {}
  start() {}
  update(dt: number) {}

  // 4. public 메서드
  takeDamage(amount: number): boolean {}

  // 5. private 메서드
  private _spawnBullet() {}
}
```

---

## 프라이빗 필드

```ts
private _hp: number = 100;   // ✅ 언더스코어 prefix
#hp: number = 100;            // ❌ @property 데코레이터와 충돌 가능
```

---

## 주석 기준

### 이번에 건드리지 않은 주석은 손대지 않는다

| 이번 변경과의 관계 | 처리 |
|---|---|
| 건드리지 않은 코드의 주석 | **손대지 않는다.** |
| 바꾼 코드의 주석 | **함께 고친다.** 동작·파라미터·불변식이 바뀌면 주석도 바꾼다(`@param` 포함) |
| 지운 코드의 주석 | **함께 지운다.** |
| 건드리지 않은 코드인데 주석이 틀렸다 | 슬라이스 밖이므로 고치지 말고 **언급만 한다**(「행동 규칙」) |

### 원칙: WHY를 적고, WHAT은 코드가 말하게

```ts
// ❌ WHAT — 코드 자체가 이미 말함
// hp에서 amount를 뺀다
this._hp -= amount;

// ✅ WHY — 코드만 봐서는 모르는 이유
// 0 이하도 허용 — 음수 HP로 오버킬 데미지 계산
this._hp -= amount;
```

### 클래스 & 인터페이스

클래스와 인터페이스에는 한 줄 JSDoc을 작성한다.

```ts
/** 플레이어 데이터 구조 */
interface IPlayerData {
  /** 이동 속도 (units/sec) */
  speed: number;
  maxHp: number; // 자명한 것은 생략
}

/** 플레이어 이동, 공격, HP를 관리하는 컴포넌트 */
@ccclass('PlayerController')
export class PlayerController extends Component {
```

### 프로퍼티 & 필드

단위나 허용 범위가 중요한 숫자에만 주석을 단다.

```ts
/** 이동 속도 (units/sec) */
private _speed: number = 5;

/** 공격 쿨다운 (초) */
private _attackCooldown: number = 0.5;

private _isAlive: boolean = true; // 자명 → 주석 생략
```

### 메서드 JSDoc

라이프사이클 메서드(`onLoad`, `start`, `update`, `onDestroy` 등)를 제외한 모든 메서드에 JSDoc을 작성한다. private 메서드 포함.

```ts
/** 대상 방향으로 발사체를 생성하고 발사한다. */
private _shoot(target: Node): void { ... }

/**
 * 피해를 입히고 사망 여부를 반환한다.
 * @param amount 피해량 (0 이상, 음수 무시됨)
 * @returns true면 이 프레임에 사망
 */
takeDamage(amount: number): boolean { ... }
```

#### 라이프사이클 메서드 주석

라이프사이클 메서드는 시그니처 자체가 호출 시점을 말하므로, 기본적으로 **JSDoc(`@param`/`@returns` 등 형식 주석)은 생략**한다. 다만 본문에 로직이 누적되면 다음 두 가지를 적용한다.

1. **함수에 한 줄 설명:** 본문이 비어 있거나 자명한 단일 wiring이면 주석을 생략한다. 여러 로직이 쌓여 "이 메서드가 매 프레임/초기화 시 무엇을 하는가"가 한눈에 안 들어오면, 메서드 위에 한 줄 설명 주석을 단다.
2. **내부 코드 인라인 주석:** 본문 내부는 일반 [복잡 로직 인라인 주석](#복잡-로직-인라인-주석) 기준(WHY 위주)을 그대로 따른다.

```ts
onLoad() {}            // 비어 있음 → 주석 생략
start() {
  this._hp = this.maxHp; // 단순 초기화 → 주석 생략
}

// 적 탐색 → 쿨다운 소진 시 발사 → 무적시간 갱신 (매 프레임)
update(dt: number) {
  const target = this._findNearestEnemy();

  this._cooldown -= dt;
  if (target && this._cooldown <= 0) {
    this._shoot(target);
    this._cooldown = this._attackCooldown;
  }

  // 피격 직후 깜빡임 동안만 입력 무시 — 연타 사망 방지
  if (this._invincible > 0) this._invincible -= dt;
}
```

### 복잡 로직 인라인 주석

"다음 사람이 이걸 보고 왜?라고 물을 것인가"가 기준.
라인 수가 아니라 비직관성이 기준이다.

```ts
// ✅ 3줄이지만 WHY가 필요
// 대각선 이동 시 속도가 √2배 되는 것 방지
if (input.length() > 1) {
  input.normalize();
}

// ✅ 비직관적 수식 → 출처 링크
// Easing: https://easings.net/#easeOutQuart
return 1 - Math.pow(1 - t, 4);

// ❌ 자명한 것 — 주석 불필요
const dx = targetX - this.node.position.x;
const dy = targetY - this.node.position.y;
const dist = Math.sqrt(dx * dx + dy * dy);
```

### 설명 주석은 인과를 복원할 수 있게 쓴다

설명하는 글의 원칙과 예시는 [`docs-writing-style.md` § 설명하는 글은 독자가 인과를 복원할 수 있게 쓴다](docs-writing-style.md#설명하는-글은-독자가-인과를-복원할-수-있게-쓴다)에 있고, 설명 주석에도 그대로 적용한다.

---

## 타입 정의

```ts
// 객체 구조 → interface
interface IEnemyData {
  hp: number;
  speed: number;
}

// 유니온/별칭 → type
type ItemCategory = 'weapon' | 'armor' | 'food';

// 상수 집합 → enum
enum GameState { Playing, Paused, GameOver }
```

---

## 컴포넌트 통신

| 방법 | 사용 시점 |
|------|-----------|
| 싱글톤 매니저 | 전역 상태, 씬 간 접근 |
| `node.emit / node.on` | 부모↔자식 이벤트 |
| `@property` 직접 참조 | 씬에서 고정 연결된 관계 |

### 싱글톤 선언

```ts
export class GameManager extends Component {
  /** 씬 리로드 시 onDestroy가 null로 되돌리므로 정직하게 nullable이다 (싱글톤 컨벤션 참고). */
  static instance: GameManager | null = null;

  onLoad() {
    GameManager.instance = this;
  }

  onDestroy() {
    if (GameManager.instance === this) {
      GameManager.instance = null;
    }
  }
}
```

**타입은 사실을 말한다.** `onDestroy`가 실제로 null을 넣으므로 `instance`는 런타임에 null일 수 있고(씬 리로드 시 매니저가 다른 컴포넌트보다 먼저 파괴되면 역참조 크래시가 난다), 타입도 그렇게 적는다. `null as unknown as T`나 `static instance!: T`(정의 할당 단언 — static 멤버엔 `TS1255`라 애초에 불가)로 null을 지우지 않는다.

### 싱글톤 소비 — 진입부에서 한 번 받고, 실패는 시끄럽게

**어디서 받든 규칙은 하나다 — 함수 진입부에서 1회 받고, 그 뒤로는 그 지역 변수만 쓴다.** 참조할 때마다 `X.instance`를 다시 쓰지 않는다. 받는 방식은 컴포넌트 성격에 따라 두 가지다.

| 형태 | 쓰는 곳 | 이유 |
|------|---------|------|
| **캐시 + loud-fail** — `start()`/`onEnable()`에서 필드에 잡아 두고, 없으면 `console.error` + `this.enabled = false` | 씬에 고정된 컴포넌트(`GameManager`·`SpellCaster`·`PlayerController`) | 매니저 부재 = **씬 배선 실수**이므로 크게 드러나야 한다. 끄면 조용한 no-op이 반복되지 않는다 |
| **정적 참조를 진입부에서 호이스트** — `const gm = GameManager.instance; if (!gm) return;` | 풀링 노드(`Projectile`·`EnemyProjectile`·`EnemyController`)와 항상 돌아야 하는 컴포넌트(`EnemySpawner`·`HudController`·`PauseController`) | 풀에서 되살아나는 노드는 `enabled = false`가 다음 생까지 따라붙어 영영 죽는다. 이쪽은 끄지 않고 그 프레임만 건너뛴다 |

캐시 형태의 예시는 이렇다(Cocos가 모든 `onLoad` 뒤에 `start`를 부르므로 이 시점엔 `instance`가 세팅돼 있다).

```ts
// SpellCaster처럼 씬에 고정된 컴포넌트 — 매니저 부재는 배선 실수이므로 끄면서 알린다.
private _gm: GameManager | null = null;

start() {
  const gm = GameManager.instance;
  if (!gm) {
    console.error('[SpellCaster] GameManager 없음 — 비활성화합니다. 씬 배선을 확인하세요.');
    this.enabled = false;
    return;
  }
  this._gm = gm;
}

update(dt: number) {
  const gm = this._gm;
  if (!gm) return;            // 함수 진입부 1회 — 아래 모든 참조가 이 하나로 좁혀진다
  if (gm.state !== GameState.Playing) return;
  …
}
```

풀링 노드(`Projectile` 등)는 **이 형태를 쓰지 않는다.** `enabled = false`가 풀에 반환된 뒤 다음 생까지 따라붙어 그 노드가 영영 돌지 않는다. 대신 진입부에서 정적 참조를 호이스트하고 그 프레임만 건너뛴다.

```ts
update(dt: number) {
  const gm = GameManager.instance;
  if (!gm) return;            // 끄지 않는다 — 이번 프레임만 건너뛴다
  if (gm.state !== GameState.Playing) return;
  …
}
```

경로별 규칙은 이렇다.

| 경로 | 규칙 |
|------|------|
| 핫패스(`update`와 거기서 불리는 헬퍼) | 함수 진입부에서 1회 호이스트 + 조기 return. 헬퍼에는 **인자로 넘긴다**(헬퍼마다 다시 가드하면 "폭발 없는 파이어볼" 같은 조용한 폴백이 생긴다) |
| 값을 돌려받는 호출 | **`?.` + `?? 폴백` 금지.** `effectiveCooldown ?? 0`은 매 프레임 발사, `damageFactor ?? 0`은 전 마법 피해 0, `pickupRadius ?? 0`은 경험치 영구 미획득이다 — 전부 에러 없이 게임을 망가뜨린다 |
| 반환값을 버리는 void 호출 | `?.` 허용 (`GameManager.instance?.damagePlayer(x)`) |
| 장식적 값(결과 화면 통계 등) | `?? 폴백` 허용 — 틀린 통계는 깨진 게임보다 낫다 |
| **상태 전이**(`_state` 대입, 씬 이동, 부팅 래치) | **가드는 "읽기"에만 걸고 전이는 항상 실행한다.** 전이 앞에서 조기 return하면 HP 0인데 게임오버가 안 되거나, 카드 패널이 열린 채 게임이 영구 정지한다 |
| teardown(`onDisable`/`onDestroy`) | **캐시 필드를 쓰지 않는다.** 정적 참조 + `?.` — 캐시는 이미 파괴된 매니저를 가리킬 수 있다 |
| 클로저(`onReady(() => …)`·`.map(cb)`) | 내로잉이 살아남지 않으므로 클로저 **안에서 다시** 호이스트한다. 비동기 콜백이면 `this.isValid`도 함께 확인한다(씬을 넘어 살아남아 죽은 컴포넌트에 쓰는 것을 막는다) |

> **캐시가 안전한 전제:** `addPersistRootNode`를 쓰지 않아 모든 컴포넌트의 수명이 자기 씬의 수명 안에 있다. **persist root node를 도입하면 이 전제가 깨지므로 캐시 패턴을 재검토해야 한다.**

### 런타임 순환 import 금지 — 콜백으로 방향을 한쪽으로 고정한다

`game/assets/scripts/` 전체에서 런타임(값) 정적 `import`와 `export ... from`은 순환 고리를 만들지 않는다. 모듈 초기화 순서가 꼬이면 Rollup 번들 빌드 경고가 누적되고, 클래스가 정의되기 전에 참조해 런타임 오류가 날 수 있다. 타입만 필요하면 `import type`으로 지우고, 런타임 호출이 서로 얽히면 아래 두 패턴으로 한쪽 방향을 끊는다.

- **하향 주입:** 상위 오케스트레이터(`GameManager`)가 하위 매니저·컴포넌트의 시작·초기화 메서드(`startWave(isPlaying)`, `setIsPlaying(isPlaying)`, `init(..., isPlaying)`)로 콜백을 내려 준다. 하위 계층은 상위 싱글톤을 import하지 않으며, 중간 매니저(`SpDropManager`)는 1회 바인딩 래퍼 필드로 재할당 없이 전달한다.
- **상향 등록 + 해제 함수 반환:** 상위 오케스트레이터가 하위 컴포넌트의 값을 가끔 읽어야 하면 하위 컴포넌트(`SpellCaster`)가 `start()`에서 공급자 콜백을 등록하고(`registerOwnedSpellsProvider`), 반환된 해제 함수를 `onDestroy()`에서 호출한다. 해제 함수는 현재 등록된 공급자와 일치할 때만 비워 뒤늦은 해제가 새 등록을 지우지 않게 한다.

이 규칙은 `ScriptsStructureGuard.test.ts`의 전역 AST 가드가 예외 없이 검사한다.

---

## null 처리

`@property` 필드는 Cocos 직렬화 요구로 `| null` 타입이 강제된다. 배열 속성의 `@property`/`@type` 타입 인자에는 JS 원시 생성자(`String`·`Number`·`Boolean`) 대신 Cocos 내장 타입(`CCString`·`CCFloat`·`CCInteger`·`CCBoolean`)을 쓴다. JS 생성자를 넘기면 Cocos Creator 3.8이 내부적으로 내장 타입으로 바꾸며 매번 경고를 출력하므로, 이 역시 `ScriptsStructureGuard.test.ts`의 전역 AST 가드로 차단한다.

### onLoad 검증

모든 필드를 한 번에 검증하고, 실패 시 `this.enabled = false`로 `update()` 호출을 차단한다.

```ts
onLoad() {
  if (!this.bulletPrefab || !this.bulletParent) {
    console.error('[ClassName] required properties not assigned');
    this.enabled = false;
    return;
  }
  // 초기화 로직
}
```

### 메서드 내 null 체크

각 메서드가 자신이 필요한 필드만 직접 체크한다. `if (!this.x) return` 이후 동일 스코프 내에서 TypeScript narrowing이 유지되므로 `!` 없이 사용 가능하다.

```ts
private _shoot(): void {
  if (!this.bulletPrefab || !this.bulletParent) return;
  const bullet = instantiate(this.bulletPrefab); // ! 불필요
  this.bulletParent.addChild(bullet);
}
```

`!` (non-null assertion 연산자) 사용 금지 — Biome `noNonNullAssertion` 규칙.

---

## 폴더 구조

```
scripts/
  logic/        # cc import 없는 순수 TypeScript (Vitest 테스트 대상, 도메인별 1단계 하위 폴더)
    spell/      # 마법 발사 패턴·로드아웃·스케줄·폭발·오브·강화·분류색
    enemy/      # 적 이동·공격·연출·스폰 디렉터·스폰 기하
    combat/     # 마법·적 공용 탄막 기하·충돌 판정·공간 분할·상태이상·SP 결정
    player/     # 플레이어 피격·무적·방어력·층별 스프라이트 애니메이션
    ui/         # HUD·일시정지·결과 화면 포매팅과 상태 전이
    shared/     # 다국어·객체 풀·실험실 포트(LabPort) 등 도메인 비종속 공용 기반
    lab/        # 이펙트·폰트 실험실 순수 로직·런타임 상태(LabRuntime)·비-cc 제네릭 팩토리 풀
  components/   # Node에 붙는 컴포넌트 및 cc 의존 노드·렌더러 헬퍼 (도메인별 1단계 하위 폴더)
    spell/      # 마법 시전·플레이어 발사체
    enemy/      # 적 개체·적 투사체
    combat/     # 전투 중 드랍·오브젝트 컴포넌트 (logic/combat/과 대칭)
    player/     # 플레이어 앵커·층별 스프라이트 동기화
    shared/     # 전 도메인 공용 카메라·프리팹 풀
    lab/        # 이펙트·폰트 실험실 전용 컴포넌트·엔진 팩토리·로더
  systems/      # 글로벌 매니저 (GameManager, EnemySpawner 등)
  data/         # 타입/인터페이스 정의
  ui/           # UI 컴포넌트
```

게임 규칙 로직은 `logic/`에 구현하고, `components/`는 `cc`에 의존하는 라이프사이클 + wiring 컴포넌트와 노드·렌더러 헬퍼를 담당한다. 이렇게 가르는 이유는 `logic/`이 `cc`를 import하지 않아야 Vitest와 `tsconfig.tests.json`이 엔진 없이 그 규칙을 검증할 수 있기 때문이다 — Component에 규칙이 섞이면 그 부분은 자동 테스트에서 빠진다.

**하위 도메인 폴더 운영 기준:** `logic/`과 `components/` 루트 직계에는 `.ts` 파일을 두지 않는다. 새 도메인 폴더가 필요할 때는 소문자 영숫자와 하이픈(`/^[a-z][a-z0-9-]*$/`) 이름을 사용하고 깊이 1단계를 유지하며, 양 계층에 대응하는 도메인이 있을 때는 같은 폴더 이름을 써서 1:1 대칭을 맞춘다. `data/`·`systems/`·`ui/`는 파일 수가 늘기 전까지 평면 구조를 유지한다.

**실험실 경계 규칙:** 게임 본편 코드는 실험실 모듈(`logic/lab/`·`components/lab/`)을 직접 참조하지 않고 외부 의존성이 없는 순수 포트 `logic/shared/LabPort.ts`를 통해서만 연동한다. 실험실 런타임 상태와 브리지 구현(`LabRuntime.ts`)은 `logic/lab/`에 두고, `components/lab/LabBootstrap.ts`가 모듈 로드 시 Cocos 컴포넌트 부착 어댑터를 주입한 브리지를 포트에 등록한다. 실험실 두 폴더를 빌드에서 제외하면 본편 전체가 기본 no-op 구현체(`NOOP_LAB_BRIDGE`)로 동작하며, 이 경계는 AST 가드 테스트가 예외 없이 검사한다.

| `logic/`에 넣는 것 | `components/`에 남기는 것 |
|---|---|
| 게임 규칙 계산 (데미지·카드 효과·웨이브·판정) | `onLoad` · `update` · `onDestroy` 등 라이프사이클 |
| 데이터 파싱 · 변환 | `@property` 인스펙터 연결 |
| 순수 상태 전이 · 계산 로직 | 싱글톤 등록 · 해제 및 `director` · `node` · `instantiate` 등 `cc` API 호출 |

---

## 테스트 전략

Cocos Creator 컴포넌트는 엔진 런타임 없이 실행할 수 없고, `cc` 모듈을 모의 객체(mock)로 대체하면 설정이 복잡해지며 엔진 API 변경 시 유지보수 부담이 크다. 그래서 테스트 경계를 아래와 같이 나눈다.

| Vitest 자동 테스트 (`tests/`, Node 환경 `vitest.config.ts`) | 수동 인게임 테스트 (Cocos 에디터 · 빌드) |
|---|---|
| `logic/` 순수 모듈 및 게임 규칙 계산 (`tests/game/<도메인>/`) | Component 라이프사이클 (`onLoad` · `update` 등) |
| 데이터 파싱 · 변환 및 스키마 정합 (`tests/game/<도메인>/`) | 엔진 연동 (스폰 · 씬 전환 · 렌더링 · 입력) |
| 워크플로 (`tests/workflow/`) · 문서 (`tests/docs/`) · 제작 도구 (`tests/tools/`) 순수 로직 | `@property` 직렬화 및 씬 · 프리팹 에디터 배선 |

- **`tests/` 4영역 및 도메인 폴더 운영 기준:** `tests/` 최상위는 `game/`·`docs/`·`tools/`·`workflow/` 네 영역으로 나누고 루트 직계에 `.ts` 파일을 두지 않는다. `tests/game/`은 `logic/` 도메인 폴더(`/^[a-z][a-z0-9-]*$/`, 깊이 1단계)와 1:1 대칭을 맞추며, `tests/game/` 테스트는 타 영역(`docs/`·`tools/`·`workflow/`)에 의존하지 않는다. 프로세스를 띄우거나 영역 전용 판정을 담는 테스트 도우미는 각 영역 아래 `helpers/`(예: `tests/game/helpers/`·`tests/docs/helpers/`·`tests/tools/helpers/`·`tests/workflow/helpers/`)에만 둔다.
- **`cc` 모듈 모의 객체(mock)를 쓰지 않는다.** 순수 규칙은 `logic/`으로 뽑아 Vitest로 검증한다.
- **TDD 흐름:** 자동 검증 대상인 순수 로직을 다루는 새 기능은 실패하는 테스트(RED) → 구현(GREEN) → 리팩터 → Component 껍데기 작성 순으로 진행하고, 버그 수정은 재현 테스트를 먼저 세운 뒤 고쳐 통과를 확인한다. 순수 로직 없이 엔진에만 의존하는 변경은 [`../workflow/qa-setup.md`](../workflow/qa-setup.md)의 테스트 생략 조건(`pnpm wf skip-test`)과 수동 인게임 테스트 절차를 따른다.
- **에디터 검증 주의점:** 수동 테스트 전 QA 문서와 에디터 조립 절차는 [`../workflow/qa-setup.md`](../workflow/qa-setup.md)를 따른다. 기존 `@property` 필드명을 바꾸면 씬 파일의 이전 참조가 끊어지므로 인스펙터에서 다시 연결해야 하며, `director.loadScene()`으로 여는 씬을 새로 추가할 때는 Build Settings의 Scenes 목록 포함 여부와 씬 파일명 일치를 함께 확인한다.

### 테스트 소유권과 가치 규율

- **모듈·도메인 소유권 원칙:** 테스트 파일명은 슬라이스 ID나 작업 이력이 아니라 검증 대상 프로덕션 모듈·도메인 이름(`SaveData.test.ts`, `EditGate.test.ts` 등)을 쓴다. 기존 모듈의 기능 확장·버그 수정은 새 테스트 파일을 만들지 않고 기존 소유 파일의 표(`it.each`)나 `describe` 블록에 누적한 뒤 `pnpm wf ready-impl <테스트파일경로>`로 RED를 검증한다. 프로덕션에 새 모듈·도메인이 실제로 생길 때만 새 테스트 파일을 만든다.
- **단위 테스트와 프로세스 E2E의 경계:** 10~50건 규모의 입력 조합·파싱·경계·정책 분기 매트릭스는 순수 함수 단위 테스트(자식 프로세스 기동 0회)로 검증하고, 실제 프로세스 E2E(`runWf`·훅 프로세스)는 CLI·훅 배선과 통과/차단 대표 경로 스모크 2~4건만 유지한다. 같은 분기를 단위 테스트와 E2E 양쪽에 중복 구현하지 않는다.
- **저가치·과잉 테스트 금지 카탈로그 (신규·수정 테스트부터 적용):** (1) 문서 본문 산문 키워드 검색(grep) 단언 금지 — 문서 자동 테스트는 깨진 링크·앵커, 크기 예산(단일 진실 1곳), 파서·도구가 읽는 필수 헤더·표 구조 불변식(코드 상수와 문서 표의 1:1 대조 포함) 셋으로 제한한다. (2) 과거 리팩터링에서 삭제한 구 파일 부재나 특정 날짜의 절 이전 결과 같은 일회성 마이그레이션 단언 금지. (3) 타 소유 테스트 파일이 이미 단언하는 불변식의 복제 금지.
- **속도·규모 경고선과 마일스톤 감사:** 전체 `vitest` 실행 시간 15초 이내, 단일 테스트 파일 3초 이내를 경고선으로 두고, 초과 시 프로세스 기동 횟수·불필요한 `git` 저장소 생성·중복 E2E를 우선 점검한다. 주요 마일스톤(MVP 완료 등)마다 `/gstack-test-audit`으로 중복·저가치 테스트와 테스트 전용 코드를 점검한다.

---

## 다국어(i18n)

자체 경량 `t()` 방식이고 카탈로그는 `resources/i18n/<lang>.json`이다. 방식과 절차의 정본은 [`code-i18n.md`](code-i18n.md)이고, 여기에는 코드를 쓸 때 지킬 규칙만 둔다.

### 핵심 규칙

- **`logic/` 순수 로직엔 사용자 표시 문자열을 두지 않는다.** logic은 **키/구조화 데이터**만 산출하고, 표시 해석(`t()`)은 UI(`ui/`)·Component에서 한다.

  ```ts
  // ❌ logic에서 한글 결합 — 언어 종속
  description: `${SPELL_LABEL[spell]} ${OPTION_LABEL[opt]} +1레벨`;

  // ✅ logic은 키/params만 산출, UI가 t()로 결합
  descKey: 'card.spell_upgrade.desc',
  descParams: { spell: `spell.${spell.id}.name`, option: `upgrade.${opt}` },
  ```

- **조합형 문자열은 단순 연결 대신 파라미터 메시지 템플릿(`{param}`)** 으로 — 언어별 어순/조사 차이를 흡수한다. (`HP: {cur} / {max}`)

- **파라미터 값이 자체 카탈로그 키인 경우(중첩 키), UI가 먼저 `t()`로 해석한 뒤 바깥 템플릿에 치환한다.** 예: 마법 강화 설명 `card.spell_upgrade.desc`의 `{spell}`·`{option}`은 `spell.fireball.name`·`upgrade.damage` 같은 키 → `t('card.spell_upgrade.desc', { spell: t('spell.fireball.name'), option: t('upgrade.damage') })`. `t()`는 1단계 치환만 하므로 마법명·옵션명 같은 현지화 토큰은 호출부가 사전 해석한다. logic은 키만 산출하고 결합 해석은 UI 책임.

- **카탈로그 키는 안정적 식별자.** 네임스페이스 점 표기(`result.victory`, `hud.hp`, `spell.<id>.name`, `category.<cat>`). 콘텐츠 추가 = 카탈로그 한 줄 + (필요 시) 데이터 한 줄.

- **데이터(JSON)는 언어 중립.** `spells.json`은 `id`+수치/분류만 두고 표시명은 **id 파생 키**(`spell.<id>.name`)로 카탈로그 참조. 데이터 파일·인터페이스에 표시 문자열 필드를 두지 않는다.

- **카탈로그 스키마와 폴백 런타임 계약은 [`code-i18n.md`](code-i18n.md) §0을 따른다.**

### 소스 카탈로그(ko) 작성

- **신규 표시 문구 추가 시 `ko.json` 엔트리에 `desc`(번역 맥락 노트)를 함께 단다** — 대상 언어 번역(특히 AI 번역)의 오역 방지용 단일 참조다.

### 정적 라벨 vs 동적 라벨

씬의 `LocalizedLabel`과 코드의 `t()` 중 무엇을 고르는지는 [`code-i18n.md`](code-i18n.md) §8에 적혀 있다. 같은 규칙을 두 곳에 두면 한쪽만 고쳐져 서로 어긋나므로 여기 옮겨 적지 않는다.

- **i18n 라벨은 TTF 폰트를 사용한다**(비트맵 `.fnt` 금지). 비트맵 폰트는 미리 구운 글자만 그려 다국어 글리프에 부적합. 폰트 글리프 커버리지는 언어 추가 단계에서 확인.
- 언어 변경 갱신은 `I18n` 싱글톤의 **명시적 레지스트리**로 처리하며(이벤트 버스 · 매 프레임 폴링 금지), 등록 · 해제(`onEnable` / `onDisable`)와 `I18n._refreshAll()` 순회 라이프사이클은 [`code-i18n.md`](code-i18n.md) §1~§3을 따른다.

## 기각된 대안

- **`cc` 모듈 모의 객체(mock) 기반 컴포넌트 유닛 테스트** (2026-05-23) — 설정 복잡도와 엔진 API 변경 시 유지보수 부담
- **최상위 기능별(Feature-first) 전면 전환** (2026-12-20) — `tsconfig.tests.json`의 `logic/`·`data/` 비-Cocos 경계가 해체되고 예외 관리와 `/cso` 점검 범위가 커져, 5계층을 유지한 채 `logic/`·`components/` 하위 도메인 세분화를 채택
- **`tests/` 3영역(아트·3D 도구 테스트 2종을 `tests/game/`에 흡수)** (2026-12-21) — `Blender3dGate`·`SpriteMetrics`와 도우미 3종은 `tools/` 제작 파이프라인 명세이므로 게임 로직과 경계를 가르려고 4영역(`game/`·`docs/`·`tools/`·`workflow/`)을 채택
- **슬라이스별 `<PascalFeature>.test.ts` 단독 강제** (2026-12-23 반전) — 후속 변경마다 슬라이스명 테스트 파일이 증식하고 계약이 분산돼, 기존 모듈 소유 테스트 파일의 명시적 RED 지정을 병행
- **파일 크기 800줄/40,960 B 초과 시 자동 빌드·테스트 차단 강제** (2026-12-24) — 응집된 데이터 테이블·파서의 억지 분할과 무관 슬라이스의 연쇄 수정 부담을 유발하므로 기획·리뷰·마일스톤 감사의 분할 경고선으로 운영
