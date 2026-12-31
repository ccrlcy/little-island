# LITTLE ISLAND — 프로젝트 기획 및 개발 인수인계 문서

> 이 문서는 다른 AI 코딩 도구 또는 개발자가 프로젝트를 이어받을 수 있도록 기획, 기술 구조, 현재 구현 상태, 미완료 항목 및 작업 원칙을 정리한 기준 문서다.
>
> 최종 갱신: 2026-12-30 (Phase E + 수익화 계획 초안 반영)
>
> **라이브 URL: https://little-island.ccrlcy.workers.dev** (Cloudflare Workers Free · worker `little-island` · 브랜치 `little-island-prototype` · `main` 병합 없음)

## 1. 프로젝트 개요

**프로젝트명:** LITTLE ISLAND

작은 휴양섬을 배경으로 이용자들이 만나고, 탐험하고, 낚시와 채집을 하고, 아이템을 모으고, 자신의 캐릭터와 공간을 꾸미는 Cozy Social 3D Virtual World 게임이다.

목표는 거대한 메타버스를 처음부터 만드는 것이 아니다. 작고 완성도 높은 섬 하나에서 시작해 핵심 플레이 경험을 검증하고, 실제 이용자 반응에 따라 콘텐츠를 확장한다.

### 확정된 제품 방향

| 항목 | 결정 |
|---|---|
| 핵심 경험 | Social |
| 장르/분위기 | Cozy Social Virtual World |
| 그래픽 | 3D |
| 카메라 | 3인칭 자유 시점, 회전 가능 |
| 플랫폼 | 웹 우선, 모바일 대응 |
| 타깃 | Global |
| 수익 모델 | Hybrid: 광고 + 인앱 결제 |
| 개발 비용 | 가능한 한 0원에 가깝게 시작 |
| 초기 배포 방향 | 브라우저에서 바로 실행되는 웹 게임 |

## 2. 핵심 게임 경험과 플레이 루프

핵심 루프:

1. 섬에 접속한다.
2. 섬을 돌아다니며 다른 이용자를 만난다.
3. 낚시, 채집, 탐험 등의 활동을 한다.
4. 물고기와 자원, 아이템을 획득한다.
5. 캐릭터와 개인 공간을 꾸민다.
6. 다른 이용자에게 자신의 수집품과 공간을 보여준다.
7. 새로운 활동과 꾸미기 목표를 위해 다시 접속한다.

### 초기 섬 구성

- 중앙 광장
- 해변과 바다
- 숲과 채집 구역
- 카페 또는 오두막
- 부두와 낚시 지점
- 개인 공간 또는 작은 집

초기에는 작은 섬 하나를 완성도 있게 만든다. 맵을 무리하게 넓히지 않는다.

### 초기 핵심 활동

- 캐릭터 이동 및 탐험
- 다른 이용자와 만남 및 소셜 상호작용
- 낚시 및 물고기 수집
- 채집
- 사진 촬영
- 캐릭터 꾸미기
- 개인 공간 꾸미기

## 3. 수익 모델과 운영 원칙

수익 모델은 광고와 인앱 결제를 결합하는 Hybrid 방식이다.

우선 고려할 유료 상품:
- 캐릭터 의상 및 액세서리
- 가구와 장식품
- 개인 공간 테마
- 감정표현 및 소셜 표현 아이템
- 편의성을 해치지 않는 선택형 상품

운영 원칙:
- Pay-to-win 구조를 지양한다.
- 과도한 과금 압박을 만들지 않는다.
- 초기부터 확률형 뽑기에 의존하지 않는다.
- 무료 이용자도 핵심 콘텐츠를 충분히 즐길 수 있어야 한다.
- 광고는 게임 경험을 과도하게 방해하지 않도록 설계한다.

**비용 관련 현실 조건:** 개발을 무료 도구 중심으로 진행할 수는 있지만, 실제 멀티플레이 서버, 트래픽, 데이터베이스, 도메인, 결제 처리에는 비용이 발생할 수 있다. 무료 티어의 한도와 정책은 바뀔 수 있으므로 영구 무료 운영을 보장하지 않는다. 유료 서비스 가입이나 결제는 별도 승인 없이 진행하지 않는다.

## 4. 저장소와 개발 구조

- GitHub 저장소: https://github.com/ccrlcy/little-island (이전 문서의 ccrlcy/game 은 현재 저장소에 존재하지 않음)
- 개발 브랜치: `little-island-prototype`
- 기본 브랜치: `main`
- 작업 폴더: 저장소 루트
- 기술: Three.js 기반 브라우저 3D
- Three.js 버전: 0.180.0
- 로딩: jsDelivr CDN import map
- 실행 구조: HTML + JavaScript ES module 정적 웹 프로젝트

현재 주요 파일:
- `little-island/index.html` — 화면 UI, CSS, 시작 화면 및 모바일 컨트롤
- `little-island/src/main.js` — Three.js 씬, 섬 오브젝트, 캐릭터, 카메라, 입력과 게임 업데이트
- `little-island/README.md` — 실행 안내
- `little-island/PROJECT_HANDOFF.md` — 본 기획 및 인수인계 문서

로컬 실행 안내:
```bash
cd little-island
python -m http.server 8080
```
그 다음 브라우저에서 `http://localhost:8080` 접속한다.

Three.js를 CDN에서 불러오므로 인터넷 연결이 필요하다.

## 5. 지금까지 구현한 내용

### 1차 프로토타입

- 바다와 섬 지형
- 모래 및 잔디 지형 표현
- 나무, 바위, 꽃, 구름
- 오두막과 부두
- 기본 도형 기반 3D 캐릭터
- 3인칭 카메라
- WASD 및 방향키 이동
- 마우스 드래그 카메라 회전
- 모바일 가상 조이스틱
- 모바일 터치 드래그 카메라
- 시작 화면과 기본 HUD

### 2차 프로토타입 — GitHub 반영 완료

- 캐릭터 팔·다리의 간단한 걷기 애니메이션
- 이동 시 캐릭터 방향 전환 및 몸체 바운스
- 나무와 오두막 주변의 원형 충돌 처리
- 섬 이동 범위 제한 유지
- 상호작용 지점 감지
- 오두막 근처 휴식 메시지
- 부두 근처 낚시 상호작용
- 정원 근처 채집 메시지
- PC의 E 키 상호작용
- 모바일 터치 상호작용 버튼
- 물고기 수집 카운터 HUD

상호작용 지점은 현재 코드에 지정된 좌표와 반경으로 감지한다. 낚시는 실제 미니게임이 아니라 상호작용 시 물고기 카운터가 증가하는 임시 구현이다. 채집도 실제 자원 인벤토리와 연결되어 있지 않다.

## 6. GitHub 작업 및 변경 이력

- 기존 저장소에 다른 게임 프로젝트가 있었기 때문에 기존 파일을 덮어쓰지 않도록 별도 브랜치와 `little-island/` 하위 폴더에서 작업했다.
- 개발 브랜치: `little-island-prototype`
- Draft PR: https://github.com/ccrlcy/game/pull/1
- PR 제목: Add LITTLE ISLAND 3D browser prototype
- PR 대상: `master`
- PR 상태: Open / Draft / Not merged
- 마지막 확인 시 브랜치는 `master`보다 6개 커밋 앞서 있었다.
- 변경 파일은 `little-island/README.md`, `little-island/index.html`, `little-island/src/main.js`였다. 본 문서가 추가되면 변경 파일은 하나 더 늘어난다.

기존 프로젝트 파일은 보존한다. 검증 전에는 PR을 병합하거나 `master`에 직접 반영하지 않는다.

## 7. 현재 구현 수준과 미검증 사항

현재 결과물은 **초기 3D 브라우저 프로토타입**이다. 완성된 게임 또는 공개 서비스가 아니다.

아직 실제 브라우저 및 모바일 기기에서 플레이 테스트를 완료하지 않았다. GitHub에 코드가 저장된 사실은 공개 배포 또는 정상 작동 검증을 의미하지 않는다.

다음 항목을 우선 검증해야 한다:
- 브라우저에서 Three.js 모듈이 정상 로딩되는지
- 시작 버튼과 게임 진입이 정상 동작하는지
- 캐릭터 이동, 점프, 카메라 회전
- 모바일 조이스틱과 터치 입력
- 지형 충돌 및 섬 경계
- 오두막·부두·정원 상호작용 거리와 위치
- 화면 크기별 UI 겹침과 터치 영역
- 콘솔 오류 및 프레임 성능

충돌 처리는 현재 원형 근사 방식이다. 정밀한 메시 충돌이나 물리 엔진 기반 충돌은 아니다.

## 8. 개발 로드맵

### Phase 1 — 기본 조작과 섬 완성도
- [x] 3D 섬 기본 씬
- [x] 캐릭터 기본 이동
- [x] 카메라 회전
- [x] 모바일 조작
- [x] 간단한 걷기 애니메이션
- [x] 기본 오브젝트 충돌
- [x] 상호작용 지점과 UI
- [x] 실제 브라우저 테스트(데스크톱 1280x720, 모바일 뷰포트 390x844/360x640 에뮬레이션; 실제 모바일 기기 터치는 미검증)
- [ ] 캐릭터 모델 및 애니메이션 품질 개선
- [ ] 오브젝트 배치와 충돌 범위 정밀 조정
- [ ] 사운드 및 환경 효과

### Phase 2 — 핵심 싱글플레이 콘텐츠
- [x] 낚시 타이밍 미니게임
- [x] 물고기 종류와 희귀도(8종/4등급)
- [x] 인벤토리 UI
- [x] 채집 가능한 자원과 수집 로직(4종, 재생성)
- [x] 아이템 획득 피드백
- [x] 로컬 저장 및 재접속 데이터 유지(localStorage, 어댑터 구조)
- [ ] 캐릭터 외형 변경
- [ ] 개인 공간 꾸미기 기초

### Phase 3 — 소셜 및 멀티플레이
- [ ] 익명 또는 계정 기반 사용자 식별 설계
- [x] 실시간 멀티플레이 네트워크 구조 (Cloudflare Workers + SQLite-backed Durable Objects `IslandRoom` WebSocket Hibernation API)
- [x] 다른 플레이어 아바타 동기화 (닉네임·상의 색상·위치·회전·걷기/손흔들기 애니메이션)
- [x] 채팅 또는 안전한 이모트 소셜 (실시간 채팅, 5종 이모트, 3D 말풍선, 1초 쿨다운/비속어 마스킹)
- [ ] 플레이어 데이터 서버 저장
- [x] 신고/차단/안전 기능 (로컬 차단 목록 `blockedGuestIds` 필터링, DO SQLite 신고 로그 최근 100건 및 중복 방지)
- [ ] 서버 비용과 동시 접속 규모 검증

### Phase 4 — 배포 및 수익화
- [ ] 웹 배포
- [ ] 모바일 브라우저 최적화
- [ ] 필요 시 PWA 검토
- [ ] 분석 및 오류 모니터링
- [ ] 광고 SDK 검토 및 적용
- [ ] 인앱 결제 설계 및 플랫폼 정책 검토
- [ ] 상품 카탈로그와 상점
- [ ] 글로벌 언어 지원

## 9. 다음 작업의 우선순위

다음 개발자는 기능을 무작정 추가하기 전에 현재 코드를 읽고 실제 실행부터 검증해야 한다.

권장 순서:
1. `little-island/index.html`과 `little-island/src/main.js` 전체를 읽는다.
2. 현재 브랜치의 최신 코드를 기준으로 로컬 실행한다.
3. 브라우저 콘솔 오류를 확인하고 수정한다.
4. PC와 모바일 입력 및 충돌을 테스트한다.
5. 낚시를 실제 플레이 가능한 짧은 미니게임으로 구현한다.
6. 물고기 획득 결과를 인벤토리에 저장한다.
7. 새로고침 후에도 데이터가 유지되도록 저장 기능을 구현한다.

각 단계는 작게 변경하고 실행 검증 후 커밋한다.

## 10. 개발 작업 규칙

- 작업 전 항상 현재 브랜치와 최신 커밋을 확인한다.
- 기존 코드를 먼저 읽고 현재 구조를 파악한 뒤 수정한다.
- 기존 저장소의 다른 프로젝트 파일은 변경하지 않는다.
- 모든 작업은 기본적으로 `little-island-prototype` 브랜치에서 수행한다.
- `master`에 직접 커밋하거나 PR을 임의로 병합하지 않는다.
- 기능을 구현했다고 보고하기 전에 실제 실행으로 검증한다.
- 검증하지 않은 기능은 미검증이라고 명시한다.
- 임시 구현과 완성 구현을 구분한다.
- 외부 라이브러리와 에셋은 라이선스 및 비용을 확인한다.
- 유료 서비스, 서버, 도메인, 에셋 구매는 사전 승인 없이 진행하지 않는다.
- 코드 변경 후 수정 파일, 주요 동작, 테스트 결과, 남은 문제를 보고한다.

## 11. 프로젝트 성공 기준

초기 버전의 성공은 맵 크기나 기능 개수가 아니다.

이용자가 브라우저에서 쉽게 접속해 섬을 돌아다니고, 낚시와 수집을 즐기며, 자신의 캐릭터와 공간을 꾸미고, 다른 사람과 함께 시간을 보내고 싶어지는 경험을 만드는 것이 핵심이다.

## 12. 구현 현황 업데이트 (Stage 1~3)

- `src/world.js`: 지형 높이 함수, 타원 해안 경계, 부두 보행 영역, 채집 노드
- `src/catalog.js`: 물고기 8종·희귀도 4단계, 채집 아이템 4종
- `src/fishing.js`: 대기 → 입질 → 릴 타이밍 미니게임, 3D 낚싯대/찌/낚싯줄
- `src/storage.js`: 버전 관리 저장소(localStorage), `attachRemoteAdapter({pull, push})`로 서버 저장 확장 가능
- `src/main.js`: 입력, 카메라, 충돌, HUD, 가방/도감 UI

미해결/미검증: 실제 모바일 기기 테스트, 사운드는 WebAudio 합성(임시), 캐릭터는 기본 도형(임시), 충돌은 원형 근사, 멀티플레이/소셜/꾸미기/수익화 미구현.

## 13. 구현 현황 업데이트 (Stage 4-1: 실시간 소셜)

- `wrangler.jsonc`, `package.json`, `.assetsignore`: Cloudflare Workers + Static Assets + `new_sqlite_classes` Durable Object(`IslandRoom`) 설정 (무료 플랜 호환)
- `worker/index.js`: `/ws`, `/api/health`, `/api/island/status` 및 정적 에셋 라우팅
- `worker/island-room.js`: WebSocket Hibernation API 기반 방별 접속자 관리, `welcome`/`join`/`state`/`profile`/`leave` 브로드캐스트, 동일 `guestId` 재접속 시 기존 소켓 정리
- `src/avatar.js`: 로컬/원격 플레이어 공용 3D 아바타 및 닉네임 스프라이트 네임태그
- `src/multiplayer.js`: WebSocket 클라이언트, 지수 백오프 재접속, 스로틀링(~13Hz) 위치 동기화, 미연결/오프라인 시 싱글플레이(`⚪ SOLO`) 자동 폴백
- `src/storage.js`, `index.html`, `src/main.js`: 닉네임·상의 색상 로컬 저장 및 접속자 목록 모달(`#online-modal`)

## 14. 구현 현황 업데이트 (Stage 4-2: 실시간 채팅 · 이모트 · 안전 기능)

- `worker/island-room.js`: `chat`(120자·HTML/제어문자 제거·1초 도배 제한 `rate_limited`·한/영 비속어 `***` 마스킹·최근 20개 임시 기록), `emote`(5종 허용 목록), `report`(DO SQLite `reports` 테이블 최근 100건·5분 중복 방지·`report_ok`), `state` 50ms(20Hz) 도배 드롭, `island` 파라미터 정제
- `src/avatar.js`: 3D 캔버스 스프라이트 말풍선(5초 자동 페이드아웃·줄바꿈) 및 이모트 3D 반응 애니메이션
- `src/storage.js`: `blockedGuestIds` 로컬 저장 및 `blockGuest`/`unblockGuest`/`isBlocked`
- `src/multiplayer.js`: `chat`/`emote`/`report` 송수신, `state` 신규 원격 유저 생성 시 인원수 동기화(`notifyStatus`), 3회 실패 후 `visibilitychange` 및 30초 저빈도 재연결 시도, 차단 유저 필터링
- `index.html`, `src/main.js`: 접이식 채팅 서랍(`#chat-drawer`), 미확인 배지, 빠른 이모트 5종 버튼, `#online-modal` 및 채팅 내 차단/신고 모달(`#safety-modal`), 오프라인 연습 모드(`⚪ SOLO`) 지원

## 15. 구현 현황 업데이트 (Phase A~E — 2026-12-30)

### Phase A — 비주얼 폴리시
- `src/world.js`: 커스텀 셰이더 바다(얕은 청록→깊은 바다·윤슬·수평선), 해안 거품 링, 하늘 돔(지천공), 프로시저럴 모래·잔디·목재 텍스처, 야자수·활엽수 리모델, 판자 오두막(창·문·현관·벤치·우편함·배럴), 밧줄 감은 부두와 따뜻한 랜턴, 언덕 등대
- `src/avatar.js`: 2.5등신 아바타(밀짚모자·스카프·가방·눈깜빡임), 말풍선 스프라이트
- 갈매기 4마리, 나비 3마리, 섬 고양이(쓰다듬기 `PET · E` / 근접 인사), 구름
- `src/audio.js` + `#sound-btn`: Web Audio 파도·바람 소리 토글(광고/외부 에셋 없음)
- `THREE.PointLight`는 부두 랜턴·등대 2개만 사용(신규 소품은 emissive/basic 재질 원칙)

### Phase B — 개인 섬 · 공개 범위 3모드 · 배 이동
- 개인 섬 라우팅: 직접 접속 = 내 섬(`localStorage` `my_island_id`, `my_island_owner_token`), `?isle=<friendId>` = 친구 섬 방문
- 공개 범위 `solo / invite / public`: 주인 토큰 검증 후 변경(`set_visibility`, `POST /api/island/visibility`), `solo` 전환 시 비주인 `island_closed` + 소켓 종료(4003), 방문자는 `#island-closed-card`에서 내 섬으로 복귀
- `src/travel.js`: 부두→상대 부두 5.8초 나룻배 항해 컷신(스킵 가능), `body.traveling`으로 힌트 숨김
- `#visibility-btn` / `#home-island-btn` HUD, 초대 링크 복사

### Phase C — 자동대화(EN/KO/JA) · 약관
- `src/quickChat.js`: 프리셋 칩 6종(`hi`, `tea`, `fish`, `island`, `chill`, `bye`) × KO/EN/JA, `#chat-lang-btn` 언어 순환·`localStorage.little_island_lang` 저장
- 서버 `quick_chat` 브로드캐스트 + 1초 쿨다운 `rate_limited`
- `privacy.html` / `terms.html` (KO/EN/JA 토글, `/privacy`·`/terms`로 200 제공), 공개 범위 모달 하단 링크

### Phase D — 코지 활동 4종 추가 (`src/activities.js`)
- **🍵 차 마시기**: 오두막 벤치에 찻잔 트레이·찜기 스프라이트, `TEA · E` → 앉기 자세 + 타이머 카드(5분/10분/일어나기), `restCount` 증가
- **🌅 사색**: 등대 언덕 바다 전망 벤치, `REST · E` → `body.contemplating`(HUD·채팅·조이스틱 숨김) + 카메라 천천히 줌아웃 + 프로스티드 바 한 줄 기록(`localStorage.little_island_reflection_note_v1`) + Exit
- **🌱 농사**: 오두막 길목 3×2 목재 텃밭(6 plots). `FARM · E` → 패널에서 씨앗(딸기/허브/해바라기) 선택 → 심기 → 30초 성장(3D 새싹→성숙 식물) → 수확 시 가방에 작물 추가(`localStorage` `little_island_farm_v1`, `little_island_save_v1`). `src/catalog.js`에 CROP_CATALOG 3종, 가방에 🌱 CROPS 탭
- **🚣 뱃놀이**: 부두 옆 나룻배(`ROW · E`) → 아바타 탑승, 섬 둘레 타원(27.9×23.2)을 약 33초에 한 바퀴 자동 노젓기 + `STOP · E` 바(수동 정지) 또는 한 바퀴 완주 시 자동 부두 복귀
- 기존 기능(낚시·채집·고양이·소리·공개범위·이동 컷신·퀵채팅·약관·모바일 HUD) 회귀 검증 완료

### Phase E — 무료 고정 슬롯 꾸미기 (DO SQLite 동기화)
- `worker/island-room.js`: `decor_state(slot_id PK, item_id, updated_at)` 테이블, `ALLOWED_DECOR` 화이트리스트(6슬롯 × none + 무료 2종), 주인 전용 `set_decor` → `decor_updated` 브로드캐스트, `welcome`·`getStatus`에 `decor` 포함. `/api/health` phase = `"phase-e"`
- `src/decorations.js`: `DECOR_SLOTS` 메타 + 3D 소품 12종 생성/토글(`porch_lantern`, `path_flowers`, `pier_flag`, `cat_cushion`, `garden_sign`, `cottage_wreath`). 추가 PointLight 없음
- `src/multiplayer.js`: `sendDecor(slot, item)`, `welcome.decor`·`decor_updated` → `onDecorChange`
- HUD `🏡 꾸미기` 버튼(방문 중 숨김) → `#decor-modal`: 6슬롯 × [끄기/변형1/변형2], 변경 즉시 3D 반영. 오프라인은 localStorage 저장 후 재접속 시 서버 동기화. 방문자는 읽기 전용
- 수익화 계획 초안: `docs/monetization-plan.md` (결제 게이트웨이·실결제 없음)

## 16. 라이브 배포 & 검증 상태 (2026-12-30)
- 배포: `CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_TOKEN" npx wrangler deploy` → https://little-island.ccrlcy.workers.dev
- 검증 항목: `/api/health` phase `phase-e`, `/api/island/status?isle=` 응답에 `decor`, 정적 자산 SHA256 로컬=라이브 일치, `/privacy`·`/terms` 200
- 라이브 WSS 통합 테스트: 주인 `set_decor` → `decor_updated` → status 반영 → 방문자 welcome에 decor 포함 → 방문자 `set_decor`는 `forbidden` → 잘못된 슬롯/아이템 무시 → `quick_chat`/`rate_limited`/`set_visibility` 회귀 정상
- 라이브 Playwright(Chromium + SwiftShader) 캡처: `browser/little-island-d-live-farm.png`, `little-island-d-live-tea-or-reflect.png`, `little-island-d-live-row.png`, `little-island-e-live-decor.png`, `little-island-e-live-mobile.png` (보조: `little-island-d-live-tea.png`, `little-island-d-live-farm-panel.png`, `little-island-e-live-decor-3d.png`)
- 콘솔 error / warning / shader error / pageerror / failed request = 0 (검증 컨텍스트 전부)
- 한계: SwiftShader 소프트웨어 렌더만 검증(실기기 GPU·iOS/Android 실브라우저 미검증), 사운드는 합성 WebAudio, 결제·광고 미연동

## 17. @myisle.club 런치 체크리스트 (예정 — 도메인 미구매·미연결)

- [ ] **도메인 구매 승인**: `myisle.club` 구입(주용님 승인 후) → Cloudflare Registrar 또는 가비아
- [ ] Cloudflare Workers Custom Domain에 `myisle.club`, `www.myisle.club` 연결 → `https://myisle.club` 200 확인
- [ ] 기존 `little-island.ccrlcy.workers.dev` 유지(무료 플랜). 유료 플랜 전환 금지
- [ ] `index.html` OG/Twitter 메타 `og:url`을 `https://myisle.club/`로 교체, favicon·OG 이미지 점검
- [ ] `/privacy`·`/terms`·초대 링크 문구의 도메인 표기 확인(초대 링크는 `window.location` 기반이라 자동 반영)
- [ ] 초대 링크 `https://myisle.club/?isle=<id>` 동작 확인(배 이동 컷신 포함)
- [ ] 브랜드명 통일: `LITTLE ISLAND` ↔ `MyIsle Club` (인트로·타이틀·약관·OG)
- [ ] 모바일 실기기(iOS Safari, Android Chrome)에서 360×640·390×844 HUD·모달·조이스틱 비겹침 확인
- [ ] 접속 지표(Cloudflare Web Analytics 또는 Workers Analytics) 활성화 검토 — 무료 범위에서
- [ ] 출시 전 스모크: `/api/health`, 방문자 초대 링크, 공개 범위 3모드, 신고/차단, 낚시·채집·농사·차·사색·뱃놀이, 꾸미기 슬롯 6종
- [ ] `main` 브랜치 병합은 별도 승인 후에만 (현재까지 `little-island-prototype`만 사용)


## 18. 비주얼 전면 리빌드 (2026-12-31) — CC0 GLB + 오션 셰이더 + 아바타

- **에셋**: Quaternius **CC0-1.0** `.glb` 22종(총 ≈1.6 MB)을 `assets/models/`에 추가(나무 5종·야자 3종·덤불/베리·바위 3종·풀 2종·야생화·고사리·수련·`House_1` 오두막·`Dock_Long` 부두·`Boat` 나룻배). 출처·라이선스·바이트 표는 `CREDITS.md`. `src/assets.js`가 `three/addons/loaders/GLTFLoader.js`로 병렬 로드(실패 시 키별 절차적 폴백). `index.html` import map에 `three/addons/` 추가.
- **바다**: 커스텀 GLSL 셰이더 — 해안을 따라 에메랄드-터콰이즈 얕은 물 글로우 → 세룰리언 → 코발트 심해, 다방향 유기적 물결 노멀, 얕은 물 카우스틱스, 프레넬 하늘 반사, 태양 스파클, 애니메이션 흰 거품. `scene.fog`·`uFogColor` 일치.
- **조명/분위기**: ACES Filmic(노출 1.12), 2048² PCFSoft 그림자, 헤미스피어+뒤/앞 필 디렉셔널, 그라디언트 하늘돔, 인스턴스 구름 13클러스터(기둥형 적운). `THREE.PointLight`는 부두·등대 2개 유지.
- **지형/식생**: 버텍스 컬러 잔디·모래 돔 + 개선 텍스처, `InstancedMesh` 풀 400개+긴 풀 70개, 야생화 ~110송이(10클러스터), 활엽수 10·야자 7, 덤불 28·고사리 12, 해안 테라코타 바위 19개, 수련, 돌 디딤길+오두막 현관 어닝·등불·화분, 등대 바위 절벽·난간 링·장식 꼭지, 새 부두(GLB `Dock_Long`)+랜턴 포스트/PointLight, 새 나룻배(GLB `Boat`)+노·좌석·랜턴.
- **아바타(`src/avatar.js`)**: 매끄러운 보브 헤어+원피스 프린지, 큰 광택 눈·더블 캐치라이트·볼터치·작은 미소, 머리카락에 밀착된 밀짚모자(갭 0, 롤 브림·리본), 니트 스카프·신발·양말 디테일. 기존 리그 API·걷기/손흔들기/앉기/눈깜빡임 유지.
- **좌표**: 오두막 앵커 `(-6.0, -3.6)`·스케일 1.9·전면 `frontZ=2.52`로 변경(`WORLD_ANCHORS.cottage`), 현관 등불·화환은 `src/decorations.js`에서 새 전면/문 위치에 맞춤. 나머지 상호작용 좌표·부두 `deckY=0.74`·6플롯 텃밭·반짝 벤치·뱃놀이 경로는 유지.
- **QA**: `?qaCam=wide|face|hero|cottage` 읽기 전용 카메라 프리셋과 `window.__littleIsland.stats()`(draw calls/triangles/pointLights) 추가. 기본 신규 플레이어 시점은 `yaw=Math.PI`(오두막 마당을 바라보는 구도).
