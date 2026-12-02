# engine2d — 작은 2D 게임 엔진 (웹, 의존성 없음)

브라우저 캔버스 위에서 돌아가는 2D 엔진입니다. 외부 라이브러리 없이 순수 JavaScript(ES 모듈)로 만들었고, 게임 로직 모듈은 DOM 없이 Node 에서 테스트됩니다.

```
npm install
npm run dev      # 데모 실행 (별 모으기)
npm test         # 엔진 단위 테스트 (Node)
npm run build
```

## 한눈에 보기

| 모듈 | 역할 |
|---|---|
| `loop.js` | 고정 시간 간격 루프. 갱신은 항상 1/60초, 느려지면 따라잡기 상한으로 멈춤 방지, 일시정지·타임스케일 |
| `input.js` | 키 액션 바인딩(`bind('jump',['Space','KeyW'])`), `down/pressed/released/axis`, 포인터, 터치용 가상 버튼 |
| `camera.js` | 추적(프레임 독립 보간), 이동 범위 제한, 줌, 화면 흔들림, 월드↔화면 변환, 보이는 영역(컬링) |
| `renderer.js` | 가상 해상도 + 레터박스, 선·원·글자·그라데이션·스프라이트, 스프라이트 시트, 애니메이터, 시차 배경 |
| `collision.js` | AABB·원·원-사각형, 공간 해시, 플랫포머 이동+충돌(`moveAndCollide`, 한 방향 발판 지원) |
| `audio.js` | WebAudio 합성 효과음(톤·노이즈), 이름으로 등록/재생, 코드 진행 기반 음악, 음소거·볼륨 |
| `scene.js` | 씬 등록/전환, 페이드 전환 |
| `world.js` | 엔티티 목록, 태그 검색, 갱신 중 안전한 추가·삭제, z 순서 그리기 |
| `particles.js` | 중력·감속·크기 축소가 있는 파티클 |
| `tween.js` | 보간 + 이징 8종, 지연·완료 콜백 |
| `store.js` | localStorage JSON 저장(버전·기본값 병합·오류 무시) |
| `rng.js` | 시드 난수(같은 시드 → 같은 결과) |
| `index.js` | 위 모듈을 묶은 `Engine` 클래스 |

## 최소 예제

```js
import { Engine, Scene } from './engine/index.js'

const game = new Engine({ canvas: document.getElementById('game'), width: 800, height: 450 })
game.input.bind('jump', ['Space', 'ArrowUp'])

class Play extends Scene {
  enter() { this.x = 100 }
  update(dt) { this.x += 100 * dt; if (game.input.pressed('jump')) game.audio.tone(600, 0.1) }
  render(r) { r.rect(0, 0, 800, 450, '#223'); r.circle(this.x, 200, 20, '#fd0') }
}
game.scenes.register('play', Play).change('play')
game.start()
```

## 설계 원칙

- **로직과 그리기를 분리**: `update(dt)` 는 고정 간격으로, `render()` 는 화면 주사율대로 호출됩니다.
- **한 프레임 입력**: `pressed` 는 갱신 한 번에서만 true 이고, 엔진이 갱신 끝에 `endFrame()` 으로 지웁니다.
- **지연 삭제**: 월드에서 엔티티를 `remove` 해도 같은 프레임 갱신이 끝난 뒤 정리돼 반복 중 오류가 없습니다.
- **소리는 첫 입력 뒤에**: 브라우저 정책상 오디오는 클릭/키 입력 뒤에 켜집니다(엔진이 자동 처리).

## 아직 없는 것 (로드맵)

- 타일맵 로더, 이미지/오디오 파일 로더(현재는 코드로 그린 그래픽과 합성음)
- 물리 엔진(회전·질량), 길 찾기, UI 위젯
- 에디터(씬 배치 도구), 3D
- 게임패드 입력, 저장 슬롯, 로컬라이제이션
